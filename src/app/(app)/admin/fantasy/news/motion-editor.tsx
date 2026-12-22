"use client";

import { ArrowDown, ArrowUp, FileUp, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { NewsMotionImage } from "@/components/news/news-motion-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { mediaImageInputTypes } from "@/lib/media/image-upload";
import {
  encodeNewsImageSequence,
  isNewsSequenceFrameFile,
  NewsSequenceEncodingError,
  newsSequenceDurationMs,
  newsSequenceMaxFrames,
  newsSequenceMinFrames,
} from "@/lib/media/news-sequence-encoder";
import { encodeNewsSmallVideo } from "@/lib/media/news-small-video-encoder";
import { newsVideoMaxBytes } from "@/lib/media/news-video-limits";
import type { NewsVideo } from "@/lib/news";
import admin from "../admin.module.css";
import { newsMotionCopy } from "./motion-copy";
import styles from "./news-admin.module.css";

type MotionMode = "keep" | "none" | NewsVideo["source"];
export type MotionSelection = {
  mode: MotionMode;
  output?: {
    file: File;
    url: string;
    frameCount: number | null;
    /** The card copy, or why the cards will use the main video. */
    small?: File | "notNeeded" | "failed";
    metadata?: {
      width: number;
      height: number;
      durationMs: number;
      fps: number;
    };
  };
};
type MotionOutput = NonNullable<MotionSelection["output"]>;
type Frame = { id: number; file: File; url: string };

function sortFrames(frames: Frame[]) {
  return frames.toSorted((a, b) =>
    a.file.name.localeCompare(b.file.name, "en", { numeric: true }),
  );
}

function fileSize(bytes: number, language: InterfaceLanguage) {
  return new Intl.NumberFormat(language, {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: 2,
  }).format(bytes / 1_000_000);
}

export function NewsMotionEditor({
  selection,
  saved,
  coverUrl,
  language,
  previewOpen,
  disabled,
  onSelection,
  onEncoding,
}: {
  selection: MotionSelection;
  saved: NewsVideo | null;
  coverUrl: string | null;
  language: InterfaceLanguage;
  previewOpen: boolean;
  disabled: boolean;
  onSelection: (selection: MotionSelection) => void;
  onEncoding: (encoding: boolean) => void;
}) {
  const copy = newsMotionCopy[language];
  const [frames, setFrames] = useState<Frame[]>([]);
  const [processed, setProcessed] = useState<number | null>(null);
  const [smallProgress, setSmallProgress] = useState<number | null>(null);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const nextFrame = useRef(0);
  const thumbnails = useRef(new Set<string>());
  const encoder = useRef<AbortController | null>(null);
  const smallEncoder = useRef<AbortController | null>(null);
  const dragged = useRef<number | null>(null);
  const { mode, output } = selection;
  const videoUrl = mode === "keep" ? saved?.url : output?.url;
  const encoding = processed !== null || smallProgress !== null;
  const count = frames.length;
  const targetSeconds = newsSequenceDurationMs / 1000;
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });

  const small = mode === "keep" ? (saved?.small ?? "missing") : output?.small;
  let smallNote: string | null = null;
  if (small === "failed") smallNote = copy.smallFailed;
  else if (small === "missing") smallNote = copy.smallMissing;
  else if (small === "notNeeded") smallNote = copy.smallNotNeeded;
  else if (small) {
    const bytes = "sizeBytes" in small ? small.sizeBytes : small.size;
    smallNote = `${copy.smallReady} · ${fileSize(bytes, language)}`;
  }

  useEffect(() => {
    const urls = thumbnails.current;
    return () => {
      const task = encoder.current;
      encoder.current = null;
      task?.abort();
      smallEncoder.current?.abort();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  function updateFrames(next: Frame[]) {
    setFrames(next);
    setError(null);
    setChanged(changed || !!output);
    onSelection({ mode: "frames" });
  }

  function addFrames(files: FileList) {
    if (encoding || disabled || !files.length) return;
    if (count + files.length > newsSequenceMaxFrames) {
      setError(copy.invalidCount);
      return;
    }
    const selected = Array.from(files);
    const invalid = selected.find((file) => !isNewsSequenceFrameFile(file));
    if (invalid) {
      setError(`${invalid.name} · ${copy.invalidFile}`);
      return;
    }
    const added = selected.map((file) => {
      const url = URL.createObjectURL(file);
      thumbnails.current.add(url);
      return { file, url, id: nextFrame.current++ };
    });
    updateFrames([...frames, ...sortFrames(added)]);
  }

  function removeFrame(frame: Frame) {
    URL.revokeObjectURL(frame.url);
    thumbnails.current.delete(frame.url);
    updateFrames(frames.filter(({ id }) => id !== frame.id));
  }

  function moveFrame(from: number, to: number) {
    if (from === to || to < 0 || to >= count || encoding || disabled) return;
    const next = [...frames];
    const [frame] = next.splice(from, 1);
    if (!frame) return;
    next.splice(to, 0, frame);
    updateFrames(next);
  }

  function dropFrames(event: DragEvent) {
    event.preventDefault();
    dragged.current = null;
    addFrames(event.dataTransfer.files);
  }

  /** Select the main video at once, then add its card copy when it is ready. */
  async function selectOutput(
    mode: NewsVideo["source"],
    output: MotionOutput,
    { signal }: AbortController,
  ) {
    onSelection({ mode, output });
    const controller = new AbortController();
    smallEncoder.current = controller;
    setSmallProgress(0);
    let small: MotionOutput["small"];
    try {
      small =
        (await encodeNewsSmallVideo(output.file, {
          signal: controller.signal,
          onProgress: setSmallProgress,
        })) ?? "notNeeded";
    } catch {
      small = "failed";
    }
    if (signal.aborted) return;
    setSmallProgress(null);
    onSelection({ mode, output: { ...output, small } });
  }

  async function chooseVideo(file: File) {
    onSelection({ mode: "upload" });
    setError(null);
    if (file.size > newsVideoMaxBytes) {
      setError(copy.videoTooLarge);
      return;
    }
    const controller = new AbortController();
    encoder.current = controller;
    setValidating(true);
    onEncoding(true);
    try {
      const { inspectNewsVideo } =
        await import("@/lib/media/news-video-validation");
      const metadata = await inspectNewsVideo(file, "upload", null);
      if (controller.signal.aborted) return;
      setValidating(false);
      await selectOutput(
        "upload",
        { file, url: URL.createObjectURL(file), frameCount: null, metadata },
        controller,
      );
    } catch {
      if (!controller.signal.aborted) setError(copy.videoInvalid);
    } finally {
      if (encoder.current === controller) {
        encoder.current = null;
        setValidating(false);
        onEncoding(false);
      }
    }
  }

  async function generate() {
    const controller = new AbortController();
    encoder.current = controller;
    setError(null);
    setProcessed(0);
    onEncoding(true);
    try {
      const file = await encodeNewsImageSequence(
        frames.map((frame) => frame.file),
        { signal: controller.signal, onProgress: setProcessed },
      );
      if (controller.signal.aborted) return;
      setChanged(false);
      setProcessed(null);
      await selectOutput(
        "frames",
        { file, url: URL.createObjectURL(file), frameCount: count },
        controller,
      );
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof NewsSequenceEncodingError) {
        const name = frames[failure.frameIndex ?? -1]?.file.name;
        setError(name ? `${name} · ${copy[failure.code]}` : copy[failure.code]);
      } else {
        setError(copy.encodeFailed);
      }
    } finally {
      if (encoder.current === controller) {
        encoder.current = null;
        setProcessed(null);
        onEncoding(false);
      }
    }
  }

  return (
    <section className={admin.panel} aria-labelledby="news-motion-heading">
      <h2 id="news-motion-heading">{copy.title}</h2>
      <RadioGroup
        value={mode}
        className={styles.motionModes}
        disabled={disabled || encoding || validating}
        aria-labelledby="news-motion-heading"
        onValueChange={(value) => {
          if (
            value !== "none" &&
            value !== "keep" &&
            value !== "upload" &&
            value !== "frames"
          )
            return;
          setError(null);
          setChanged(false);
          onSelection({ mode: value });
        }}
      >
        {saved ? (
          <label>
            <RadioGroupItem value="keep" />
            {copy.existing}
          </label>
        ) : null}
        <label>
          <RadioGroupItem value="none" />
          {copy.none}
        </label>
        <label>
          <RadioGroupItem value="upload" />
          {copy.upload}
        </label>
        <label>
          <RadioGroupItem value="frames" />
          {copy.frames}
        </label>
      </RadioGroup>
      {mode === "upload" ? (
        <div>
          <div className={styles.imageFilePicker}>
            <Input
              id="news-video-file"
              className={styles.imageFileInput}
              type="file"
              accept="video/mp4,.mp4"
              disabled={validating || encoding}
              aria-describedby="news-video-note"
              aria-invalid={!!error}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void chooseVideo(file);
              }}
            />
            <label
              htmlFor="news-video-file"
              className={`secondary-button ${styles.imageFileButton}`}
            >
              <FileUp size={16} aria-hidden="true" />
              {copy.chooseVideo}
            </label>
            {output ? (
              <span className={styles.imageFileName} data-localize="off">
                {output.file.name}
              </span>
            ) : null}
          </div>
          <p className={styles.imageFileNote} id="news-video-note">
            {copy.videoHint}
          </p>
          {validating ? (
            <p className={styles.note} role="status">
              {copy.checkingVideo}
            </p>
          ) : null}
        </div>
      ) : null}
      {mode === "frames" ? (
        <div className={styles.sequence}>
          <div
            className={styles.dropZone}
            onDragOver={(event) => event.preventDefault()}
            onDrop={dropFrames}
          >
            <div className={styles.imageFilePicker}>
              <Input
                id="news-frame-files"
                className={styles.imageFileInput}
                type="file"
                multiple
                disabled={encoding}
                accept={mediaImageInputTypes.join(",")}
                aria-describedby="news-frames-note"
                onChange={(event) => {
                  if (event.currentTarget.files)
                    addFrames(event.currentTarget.files);
                  event.currentTarget.value = "";
                }}
              />
              <label
                htmlFor="news-frame-files"
                className={`secondary-button ${styles.imageFileButton}`}
              >
                <FileUp size={16} aria-hidden="true" />
                {copy.chooseFrames}
              </label>
            </div>
            <p className={styles.note} id="news-frames-note">
              {copy.framesHint}
            </p>
          </div>
          {count ? (
            <>
              <p className={styles.note} role="status">
                {count}/{newsSequenceMaxFrames} {copy.framesStatus} ·{" "}
                {targetSeconds} {copy.seconds} ·{" "}
                {number.format(count / targetSeconds)} FPS
              </p>
              <ol className={styles.frames}>
                {frames.map((frame, index) => (
                  <li
                    key={frame.id}
                    draggable={!encoding && !disabled}
                    onDragStart={(event) => {
                      dragged.current = index;
                      event.dataTransfer.setData("text/plain", String(index));
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => {
                      dragged.current = null;
                    }}
                    onDragOver={(event) => {
                      if (dragged.current !== null) event.preventDefault();
                    }}
                    onDrop={(event) => {
                      if (dragged.current === null) return;
                      event.preventDefault();
                      moveFrame(dragged.current, index);
                      dragged.current = null;
                    }}
                  >
                    {/* Local thumbnail from the selected file. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={frame.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    <span data-localize="off">
                      {index + 1}. {frame.file.name}
                    </span>
                    <div className={styles.frameActions}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={encoding || index === 0}
                        aria-label={`${copy.earlier} ${frame.file.name}`}
                        onClick={() => moveFrame(index, index - 1)}
                      >
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={encoding || index === count - 1}
                        aria-label={`${copy.later} ${frame.file.name}`}
                        onClick={() => moveFrame(index, index + 1)}
                      >
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={encoding}
                        aria-label={`${copy.remove} ${frame.file.name}`}
                        onClick={() => removeFrame(frame)}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
              <div className={styles.motionActions}>
                <Button
                  type="button"
                  variant="outline"
                  disabled={encoding || count < 2}
                  onClick={() => updateFrames(sortFrames(frames))}
                >
                  {copy.sort}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={encoding || count < 2}
                  onClick={() => updateFrames(frames.toReversed())}
                >
                  {copy.reverse}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={encoding}
                  onClick={() => {
                    for (const url of thumbnails.current)
                      URL.revokeObjectURL(url);
                    thumbnails.current.clear();
                    updateFrames([]);
                  }}
                >
                  {copy.clear}
                </Button>
              </div>
            </>
          ) : null}
          {processed !== null ? (
            <div className={styles.motionActions}>
              <progress
                value={processed}
                max={count}
                aria-label={copy.encoding}
              />
              <span>
                {processed}/{count} {copy.framesStatus}
              </span>
              <Button
                type="button"
                variant="outline"
                onClick={() => encoder.current?.abort()}
              >
                {copy.cancel}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              className={styles.motionGenerate}
              disabled={encoding || count < newsSequenceMinFrames}
              onClick={generate}
            >
              {output ? copy.regenerate : copy.generate}
            </Button>
          )}
          {changed ? (
            <p className={styles.note} role="status">
              {copy.changed}
            </p>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className={styles.motionError} role="alert">
          {error}
        </p>
      ) : null}
      {videoUrl ? (
        <div className={styles.motionPreview}>
          <NewsMotionImage
            src={coverUrl}
            videoUrl={videoUrl}
            alt=""
            language={language}
            preview
            active={!previewOpen}
          />
          <p className={styles.note} role="status">
            {output ? copy.ready : copy.encoded} ·{" "}
            {fileSize(output?.file.size ?? saved?.sizeBytes ?? 0, language)}
            {mode === "keep" && saved
              ? ` · ${number.format(saved.durationMs / 1000)} ${copy.seconds}`
              : ""}
            {output?.metadata
              ? ` · ${output.metadata.width} × ${output.metadata.height} · ${number.format(output.metadata.durationMs / 1000)} ${copy.seconds} · ${number.format(output.metadata.fps)} FPS`
              : ""}
            {mode === "frames" && output
              ? ` · ${copy.sourceFrames} ${fileSize(
                  frames.reduce((total, frame) => total + frame.file.size, 0),
                  language,
                )}`
              : ""}
          </p>
          {smallProgress !== null ? (
            <div className={styles.motionActions}>
              <progress value={smallProgress} aria-label={copy.creatingSmall} />
              <span role="status">{copy.creatingSmall}</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => smallEncoder.current?.abort()}
              >
                {copy.skipSmall}
              </Button>
            </div>
          ) : smallNote ? (
            <p className={styles.note} role="status">
              {smallNote}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
