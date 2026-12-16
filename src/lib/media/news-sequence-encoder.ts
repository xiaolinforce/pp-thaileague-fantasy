import { mediaImageInputTypes } from "./image-upload";
import {
  NewsSequenceEncodingError,
  newsSequenceMaxFrames,
  newsSequenceMinFrames,
  type NewsSequenceWorkerMessage,
} from "./news-sequence-settings";

export {
  NewsSequenceEncodingError,
  newsSequenceDurationMs,
  newsSequenceMaxFrames,
  newsSequenceMinFrames,
} from "./news-sequence-settings";

type EncodeOptions = {
  signal?: AbortSignal;
  onProgress?: (processedFrames: number) => void;
};

export function isNewsSequenceFrameFile(file: File) {
  return (
    file.size > 0 &&
    (file.type
      ? mediaImageInputTypes.includes(file.type)
      : /\.(avif|jpe?g|png|webp)$/i.test(file.name))
  );
}

export async function encodeNewsImageSequence(
  files: readonly File[],
  { signal, onProgress }: EncodeOptions = {},
): Promise<File> {
  signal?.throwIfAborted();
  if (
    files.length < newsSequenceMinFrames ||
    files.length > newsSequenceMaxFrames
  ) {
    throw new NewsSequenceEncodingError("invalidCount");
  }
  const invalidIndex = files.findIndex(
    (file) => !isNewsSequenceFrameFile(file),
  );
  if (invalidIndex !== -1) {
    throw new NewsSequenceEncodingError("invalidFile", invalidIndex);
  }
  if (typeof Worker !== "function") {
    throw new NewsSequenceEncodingError("unsupported");
  }

  return new Promise<File>((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(
        new URL("./news-sequence.worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
    } catch {
      reject(new NewsSequenceEncodingError("unsupported"));
      return;
    }

    function cleanup() {
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    }

    function abort() {
      cleanup();
      reject(new DOMException("Video creation canceled.", "AbortError"));
    }

    function fail() {
      cleanup();
      reject(new NewsSequenceEncodingError("encodeFailed"));
    }

    worker.onmessage = ({ data }: MessageEvent<NewsSequenceWorkerMessage>) => {
      if (data.kind === "progress") {
        onProgress?.(data.processed);
        return;
      }
      cleanup();
      if (data.kind === "error") {
        reject(new NewsSequenceEncodingError(data.code, data.frameIndex));
      } else {
        resolve(
          new File([data.buffer], "news-motion.mp4", { type: "video/mp4" }),
        );
      }
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    signal?.addEventListener("abort", abort, { once: true });
    try {
      worker.postMessage(files);
    } catch {
      fail();
    }
  });
}
