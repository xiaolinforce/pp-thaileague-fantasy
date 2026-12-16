import { BlobSource, EncodedPacketSink, Input, MP4 } from "mediabunny";
import type { NewsVideo } from "../news";
import {
  newsMotionDurationMs,
  newsMotionMaxFrames,
  newsVideoMaxBytes,
  newsVideoMaxDurationMs,
  newsVideoMaxFps,
} from "./news-video-limits";

const maxPackets = (newsVideoMaxDurationMs / 1000) * newsVideoMaxFps;

export class NewsVideoError extends Error {
  constructor(readonly code: "videoInvalid" | "videoTooLarge" | "videoUpload") {
    super(code);
  }
}

export async function inspectNewsVideo(
  file: File,
  source: NewsVideo["source"],
  frameCount: number | null,
) {
  if (file.size > newsVideoMaxBytes) throw new NewsVideoError("videoTooLarge");
  if (
    !file.size ||
    !(
      (source === "upload" && frameCount === null) ||
      (source === "frames" &&
        frameCount !== null &&
        Number.isInteger(frameCount) &&
        frameCount >= 2 &&
        frameCount <= newsMotionMaxFrames)
    )
  ) {
    throw new NewsVideoError("videoInvalid");
  }

  const input = new Input({ source: new BlobSource(file), formats: [MP4] });
  try {
    const tracks = await input.getTracks();
    const [track] = tracks;
    if (tracks.length !== 1 || !track?.isVideoTrack()) {
      throw new NewsVideoError("videoInvalid");
    }
    const [codec, width, height, end, start, declaredEnd] = await Promise.all([
      track.getCodec(),
      track.getDisplayWidth(),
      track.getDisplayHeight(),
      track.computeDuration(),
      track.getFirstTimestamp(),
      track.getDurationFromMetadata(),
    ]);
    const durationMs = Math.round(Math.max(end, declaredEnd ?? end) * 1000);
    if (
      codec !== "avc" ||
      width <= 0 ||
      height <= 0 ||
      width * 9 !== height * 16 ||
      !Number.isFinite(durationMs) ||
      durationMs <= 0 ||
      durationMs > newsVideoMaxDurationMs ||
      (source === "frames" && durationMs !== newsMotionDurationMs)
    ) {
      throw new NewsVideoError("videoInvalid");
    }

    const sink = new EncodedPacketSink(track);
    const key = await sink.getKeyPacket(Infinity, { verifyKeyPackets: true });
    let packets = 0;
    for await (const packet of sink.packets()) {
      packets++;
      if (!packet.data.byteLength || packets > maxPackets) {
        throw new NewsVideoError("videoInvalid");
      }
    }
    const fps = packets / (end - start);
    if (
      !key ||
      packets < 2 ||
      (source === "frames" && packets !== frameCount) ||
      !Number.isFinite(fps) ||
      fps > newsVideoMaxFps + 0.01
    ) {
      throw new NewsVideoError("videoInvalid");
    }
    return { durationMs, width, height, fps, sizeBytes: file.size };
  } catch {
    throw new NewsVideoError("videoInvalid");
  } finally {
    input.dispose();
  }
}
