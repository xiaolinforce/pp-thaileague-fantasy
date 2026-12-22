export type NewsSmallVideoWorkerMessage =
  | { kind: "progress"; progress: number }
  | { kind: "complete"; buffer: ArrayBuffer | null }
  | { kind: "error" };

// A stalled browser encoder must not keep the editor from saving.
const timeoutMs = 60_000;

/**
 * Create the card copy of a validated news video in a worker. Resolves to null
 * when a copy would not be smaller than the original.
 */
export function encodeNewsSmallVideo(
  file: File,
  {
    signal,
    onProgress,
  }: { signal: AbortSignal; onProgress: (progress: number) => void },
): Promise<File | null> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(
      new URL("./news-small-video.worker.ts", import.meta.url),
      { type: "module" },
    );
    const timer = setTimeout(fail, timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      signal.removeEventListener("abort", fail);
      worker.terminate();
    }

    function fail() {
      cleanup();
      reject(new Error("The small video was not created."));
    }

    worker.onmessage = ({
      data,
    }: MessageEvent<NewsSmallVideoWorkerMessage>) => {
      if (data.kind === "progress") {
        onProgress(data.progress);
      } else if (data.kind === "error") {
        fail();
      } else {
        cleanup();
        resolve(
          data.buffer &&
            new File([data.buffer], "news-motion-small.mp4", {
              type: "video/mp4",
            }),
        );
      }
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    signal.addEventListener("abort", fail, { once: true });
    worker.postMessage(file);
  });
}
