export {
  newsMotionDurationMs as newsSequenceDurationMs,
  newsMotionMaxFrames as newsSequenceMaxFrames,
  newsVideoMaxBytes as newsSequenceMaxVideoBytes,
} from "./news-video-limits";

export const newsSequenceMinFrames = 2;
export const newsSequenceWidth = 1280;
export const newsSequenceHeight = 720;

type NewsSequenceErrorCode =
  | "unsupported"
  | "invalidFile"
  | "invalidCount"
  | "invalidDimensions"
  | "tooLarge"
  | "encodeFailed";

export class NewsSequenceEncodingError extends Error {
  constructor(
    readonly code: NewsSequenceErrorCode,
    readonly frameIndex?: number,
  ) {
    super(code);
    this.name = "NewsSequenceEncodingError";
  }
}

export type NewsSequenceWorkerMessage =
  | { kind: "progress"; processed: number }
  | { kind: "complete"; buffer: ArrayBuffer }
  | { kind: "error"; code: NewsSequenceErrorCode; frameIndex?: number };
