import {
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  Quality,
} from "mediabunny";
import {
  NewsSequenceEncodingError,
  newsSequenceDurationMs,
  newsSequenceHeight,
  newsSequenceMaxVideoBytes,
  newsSequenceWidth,
  type NewsSequenceWorkerMessage,
} from "./news-sequence-settings";

const maxFramePixels = 24_000_000;
const width = newsSequenceWidth;
const height = newsSequenceHeight;
const quality = new Quality({ bitrate: 1_800_000 });

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<File[]>) => void) | null;
  postMessage: (
    message: NewsSequenceWorkerMessage,
    transfer?: Transferable[],
  ) => void;
};

async function paintFrame(
  file: File,
  index: number,
  context: OffscreenCanvasRenderingContext2D,
) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new NewsSequenceEncodingError("invalidFile", index);
  }

  try {
    if (bitmap.width * bitmap.height > maxFramePixels) {
      throw new NewsSequenceEncodingError("invalidDimensions", index);
    }
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    context.drawImage(
      bitmap,
      (bitmap.width - cropWidth) / 2,
      (bitmap.height - cropHeight) / 2,
      cropWidth,
      cropHeight,
      0,
      0,
      width,
      height,
    );
  } finally {
    bitmap.close();
  }
}

async function encode(files: File[]) {
  if (
    typeof OffscreenCanvas !== "function" ||
    typeof createImageBitmap !== "function" ||
    !(await canEncodeVideo("avc", { width, height, quality }))
  ) {
    throw new NewsSequenceEncodingError("unsupported");
  }
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new NewsSequenceEncodingError("unsupported");
  const target = new BufferTarget();
  const output = new Output({
    target,
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
  });
  const frames = new CanvasSource(canvas, {
    codec: "avc",
    quality,
    keyFrameInterval: newsSequenceDurationMs / 1000,
  });
  output.addVideoTrack(frames);
  await output.start();
  try {
    const frameDuration = newsSequenceDurationMs / 1000 / files.length;
    for (const [index, file] of files.entries()) {
      await paintFrame(file, index, context);
      await frames.add(index * frameDuration, frameDuration);
      scope.postMessage({ kind: "progress", processed: index + 1 });
    }
    frames.close();
    await output.finalize();
    const buffer = target.buffer;
    if (!buffer?.byteLength) {
      throw new NewsSequenceEncodingError("encodeFailed");
    }
    if (buffer.byteLength > newsSequenceMaxVideoBytes) {
      throw new NewsSequenceEncodingError("tooLarge");
    }
    scope.postMessage({ kind: "complete", buffer }, [buffer]);
  } finally {
    if (output.state !== "finalized") await output.cancel();
  }
}

scope.onmessage = async ({ data }) => {
  try {
    await encode(data);
  } catch (error) {
    const { code, frameIndex } =
      error instanceof NewsSequenceEncodingError
        ? error
        : new NewsSequenceEncodingError("encodeFailed");
    scope.postMessage({ kind: "error", code, frameIndex });
  }
};
