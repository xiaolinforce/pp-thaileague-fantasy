import {
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  Quality,
} from "mediabunny";
import type { NewsSmallVideoWorkerMessage } from "./news-small-video-encoder";
import {
  newsSmallVideoHeight,
  newsSmallVideoWidth,
  newsVideoMaxDurationMs,
} from "./news-video-limits";

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<File>) => void) | null;
  postMessage: (
    message: NewsSmallVideoWorkerMessage,
    transfer?: Transferable[],
  ) => void;
};

/** Resolve to null when the original is already as small as a card copy. */
async function encode(file: File) {
  const input = new Input({ source: new BlobSource(file), formats: [MP4] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("The video has no picture track.");
    if ((await track.getDisplayWidth()) <= newsSmallVideoWidth) return null;

    const target = new BufferTarget();
    const conversion = await Conversion.init({
      input,
      output: new Output({
        target,
        format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      }),
      video: {
        width: newsSmallVideoWidth,
        height: newsSmallVideoHeight,
        fit: "fill",
        codec: "avc",
        quality: new Quality({ bitrate: 500_000 }),
        keyFrameInterval: newsVideoMaxDurationMs / 1000,
        allowTransformationMetadata: false,
        forceTranscode: true,
      },
      trim: { start: 0 },
    });
    if (!conversion.isValid) throw new Error("The video cannot be converted.");
    conversion.onProgress = (progress) =>
      scope.postMessage({ kind: "progress", progress });
    await conversion.execute();
    const { buffer } = target;
    if (!buffer?.byteLength) throw new Error("The converted video is empty.");
    return buffer.byteLength < file.size ? buffer : null;
  } finally {
    input.dispose();
  }
}

scope.onmessage = async ({ data }) => {
  try {
    const buffer = await encode(data);
    scope.postMessage({ kind: "complete", buffer }, buffer ? [buffer] : []);
  } catch {
    scope.postMessage({ kind: "error" });
  }
};
