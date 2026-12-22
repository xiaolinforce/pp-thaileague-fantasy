"use client";

import Link from "next/link";
import { ChevronLeft, Eye, FileUp, Plus } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import { NewsArticleContent } from "@/components/news/news-article-content";
import { NewsImage } from "@/components/news/news-image";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  mediaImageInputTypes,
  mediaImageMaxBytes,
} from "@/lib/media/image-upload";
import { isManagedNewsCover } from "@/lib/media/news-image-path";
import {
  hasOtherNewsTeamConflict,
  isNewsUrl,
  newsLimits,
  type NewsArticle,
  type NewsInput,
  type NewsTag,
  type NewsVideo,
} from "@/lib/news";
import { AdminActionButton } from "../admin-action-button";
import { AdminHeading, AdminNotice } from "../components";
import admin from "../admin.module.css";
import {
  saveNewsArticle,
  uploadNewsArticleSmallVideo,
  uploadNewsArticleVideo,
} from "./actions";
import { adminNewsPath, newsEditorCopy } from "./copy";
import { newsMotionCopy } from "./motion-copy";
import { NewsMotionEditor, type MotionSelection } from "./motion-editor";
import styles from "./news-admin.module.css";

type Source = NewsArticle["sources"][number];
type EditorCopy = (typeof newsEditorCopy)[keyof typeof newsEditorCopy];
type SaveError =
  Awaited<ReturnType<typeof saveNewsArticle>>["error"] | "videoRequired";
type PreviewArticle = React.ComponentProps<
  typeof NewsArticleContent
>["article"];
const languages = ["th", "en"] as const;
const blankSource = { nameTh: "", nameEn: "", url: "" };

function imageFileError(file: File) {
  if (file.size > mediaImageMaxBytes) return "imageTooLarge";
  if (
    !file.size ||
    (file.type && !mediaImageInputTypes.some((type) => type === file.type))
  ) {
    return "imageInvalid";
  }
  return null;
}

function textField(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function SourceFields({
  row,
  index,
  copy,
  onRemove,
}: {
  row: { key: number; source: Source };
  index: number;
  copy: EditorCopy;
  onRemove: () => void;
}) {
  const prefix = `source-${row.key}`;
  return (
    <fieldset className={styles.source}>
      <legend>
        {copy.source} {index + 1}
      </legend>
      <div className={styles.columns}>
        <label>
          {copy.sourceNameTh}
          <Input
            name={`${prefix}-nameTh`}
            defaultValue={row.source.nameTh}
            maxLength={newsLimits.label}
            lang="th"
          />
        </label>
        <label>
          {copy.sourceNameEn}
          <Input
            name={`${prefix}-nameEn`}
            defaultValue={row.source.nameEn}
            maxLength={newsLimits.label}
            lang="en"
          />
        </label>
      </div>
      <label>
        {copy.sourceUrl}
        <Input
          type="url"
          name={`${prefix}-url`}
          defaultValue={row.source.url}
          maxLength={newsLimits.url}
        />
      </label>
      <Button type="button" variant="outline" onClick={onRemove}>
        {copy.removeSource}
      </Button>
    </fieldset>
  );
}

export function NewsEditor({
  id,
  article,
  tags,
  saved,
}: {
  id: string;
  article: NewsArticle | null;
  tags: NewsTag[];
  saved: boolean;
}) {
  const { language } = useLanguage();
  const copy = newsEditorCopy[language];
  const { requestNavigation, setNavigationBlocked } = useNavigationBlocker();
  const form = useRef<HTMLFormElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const errorRegion = useRef<HTMLDivElement>(null);
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [tagKeys, setTagKeys] = useState(() =>
    (article?.tags ?? []).map(({ key }) => key),
  );
  const [imageUpload, setImageUpload] = useState<{
    file: File;
    previewUrl: string | null;
  } | null>(null);
  const [motion, setMotion] = useState<MotionSelection>(() => ({
    mode: article?.video ? "keep" : "none",
  }));
  const [encoding, setEncoding] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sources, setSources] = useState(() =>
    (article?.sources.length ? article.sources : [blankSource]).map(
      (source, key) => ({ source, key }),
    ),
  );
  const nextSourceKey = useRef(sources.length);
  const [preview, setPreview] = useState<PreviewArticle | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<SaveError>();
  const [pending, startTransition] = useTransition();
  const published = !!article?.publishedAt;
  const localImageUrl = imageUpload?.previewUrl ?? null;
  const fileError = imageUpload ? imageFileError(imageUpload.file) : null;
  const hasUploadedCover = isManagedNewsCover(
    article?.imageUrl ?? null,
    id,
    process.env.NEWS_MEDIA_STORE_ID,
  );
  const coverUrl = imageUpload ? localImageUrl : (article?.imageUrl ?? null);
  const motionUrl =
    motion.mode === "keep"
      ? (article?.video?.url ?? null)
      : (motion.output?.url ?? null);
  const localMotionUrl = motion.output?.url;
  const busy = pending || encoding;

  useEffect(() => {
    setNavigationBlocked(dirty || busy);
    if (!dirty && !busy) return;
    const preventUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", preventUnload);
    return () => {
      setNavigationBlocked(false);
      window.removeEventListener("beforeunload", preventUnload);
    };
  }, [dirty, busy, setNavigationBlocked]);
  useEffect(() => {
    if (error) errorRegion.current?.focus();
  }, [error]);
  useEffect(() => {
    if (localImageUrl) return () => URL.revokeObjectURL(localImageUrl);
  }, [localImageUrl]);
  useEffect(() => {
    if (localMotionUrl) return () => URL.revokeObjectURL(localMotionUrl);
  }, [localMotionUrl]);

  function markDirty() {
    setDirty(true);
    setError(undefined);
  }

  function readEditor(element: HTMLFormElement) {
    const data = new FormData(element);
    return {
      titleTh: textField(data, "titleTh"),
      titleEn: textField(data, "titleEn"),
      bodyTh: textField(data, "bodyTh"),
      bodyEn: textField(data, "bodyEn"),
      imageUrl: article?.imageUrl ?? null,
      imageAltTh: textField(data, "imageAltTh"),
      imageAltEn: textField(data, "imageAltEn"),
      sources: sources
        .map(({ key }) => ({
          nameTh: textField(data, `source-${key}-nameTh`),
          nameEn: textField(data, `source-${key}-nameEn`),
          url: textField(data, `source-${key}-url`),
        }))
        .filter(({ nameTh, nameEn, url }) => nameTh || nameEn || url),
      tagKeys,
    };
  }

  async function stageVideo(
    source: NewsVideo["source"],
    { file, frameCount, small }: NonNullable<MotionSelection["output"]>,
  ) {
    const data = new FormData();
    data.set("videoFile", file);
    const staged = await uploadNewsArticleVideo(id, source, frameCount, data);
    if ("error" in staged || !(small instanceof File)) return staged;
    // The main video is enough to save, so its token survives any failure here.
    try {
      const smallData = new FormData();
      smallData.set("videoFile", small);
      const pair = await uploadNewsArticleSmallVideo(
        id,
        staged.uploadToken,
        smallData,
      );
      return "error" in pair ? staged : pair;
    } catch {
      return staged;
    }
  }

  function submit(intent: NewsInput["intent"]) {
    const element = form.current;
    const unpublish = intent === "unpublish";
    if (busy || !element || (!unpublish && !element.reportValidity())) return;
    setConfirmation(null);
    if (!unpublish) {
      if (fileError) {
        setError(fileError);
        return;
      }
      if (!imageUpload && !hasUploadedCover) {
        setError("imageRequired");
        return;
      }
      if (
        (motion.mode === "upload" || motion.mode === "frames") &&
        !motion.output
      ) {
        setError("videoRequired");
        return;
      }
    }
    const input: NewsInput = {
      ...readEditor(element),
      id,
      revision: article?.revision ?? null,
      slug,
      intent,
    };
    let image: FormData | undefined;
    if (!unpublish && imageUpload) {
      image = new FormData();
      image.set("imageFile", imageUpload.file);
    }
    const { mode, output } = motion;
    const upload =
      !unpublish && (mode === "upload" || mode === "frames") && output
        ? { mode, output }
        : null;
    setError(undefined);
    setUploading(!!upload);
    startTransition(async () => {
      if (upload) {
        try {
          const staged = await stageVideo(upload.mode, upload.output);
          if ("error" in staged) {
            setError(staged.error);
            return;
          }
          input.video = { uploadToken: staged.uploadToken };
        } finally {
          setUploading(false);
        }
      } else if (!unpublish && motion.mode === "none") {
        input.video = "remove";
      }
      const result = await saveNewsArticle(input, image);
      setError(result.error);
    });
  }

  function openPreview(open: boolean) {
    if (!open || !form.current) {
      setPreview(null);
      return;
    }
    const values = readEditor(form.current);
    setPreview({
      ...values,
      titleTh: values.titleTh || newsEditorCopy.th.noTitle,
      titleEn: values.titleEn || newsEditorCopy.en.noTitle,
      imageUrl: coverUrl,
      sources: values.sources.filter(
        ({ url, nameTh, nameEn }) => isNewsUrl(url) && nameTh && nameEn,
      ),
      tags: tags.filter(({ key }) => values.tagKeys.includes(key)),
      publishedAt: article?.publishedAt ?? null,
    });
  }

  function suggestSlug() {
    if (!form.current) return;
    const title = textField(new FormData(form.current), "titleEn");
    const suggestion = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-/, "")
      .slice(0, newsLimits.slug)
      .replace(/-$/, "");
    if (suggestion) {
      setSlug(suggestion);
      markDirty();
    }
  }

  function openConfirmation(open: boolean) {
    const element = form.current;
    if (!open) {
      setConfirmation(null);
    } else if (element && (published || element.reportValidity())) {
      setConfirmation(
        textField(
          new FormData(element),
          language === "th" ? "titleTh" : "titleEn",
        ) || copy.noTitle,
      );
    }
  }

  const statusAction = published ? copy.unpublish : copy.publish;
  const errorMessage = error
    ? {
        invalid: copy.invalid,
        stale: copy.stale,
        tags: copy.tagsError,
        slug: copy.slugError,
        otherTeamConflict: copy.otherTeamConflict,
        imageRequired: copy.imageRequired,
        imageTooLarge: copy.imageTooLarge,
        imageInvalid: copy.imageInvalid,
        imageUpload: copy.imageUploadError,
        videoRequired: newsMotionCopy[language].videoRequired,
        videoInvalid: newsMotionCopy[language].videoInvalid,
        videoTooLarge: newsMotionCopy[language].videoTooLarge,
        videoUpload: newsMotionCopy[language].videoUpload,
      }[error]
    : null;

  return (
    <>
      <Link
        className={admin.backLink}
        href={adminNewsPath}
        prefetch={false}
        onClick={(event) => requestNavigation(event, adminNewsPath)}
      >
        <ChevronLeft aria-hidden="true" width={16} height={16} />
        {copy.manage}
      </Link>
      <AdminHeading title={article ? copy.edit : copy.create} titleIsData>
        <Badge variant={published ? "default" : "outline"}>
          {published ? copy.published : copy.draft}
        </Badge>
        {published ? (
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <a
                href={`/news/${article.slug}`}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            {copy.publicArticle}
          </Button>
        ) : null}
      </AdminHeading>
      {saved && !dirty ? (
        <div className={styles.feedback} role="status">
          <AdminNotice tone="success" title={copy.saved}>
            {article?.video && !article.video.small
              ? newsMotionCopy[language].smallMissing
              : null}
          </AdminNotice>
        </div>
      ) : null}
      <form
        ref={form}
        onChange={markDirty}
        onSubmit={(event) => {
          event.preventDefault();
          submit("save");
        }}
      >
        <fieldset
          disabled={pending}
          className={styles.editor}
          aria-busy={pending}
        >
          <div className={styles.columns}>
            {languages.map((locale) => {
              const thai = locale === "th";
              return (
                <section className={admin.panel} key={locale}>
                  <h2 lang={locale}>{thai ? copy.thai : copy.english}</h2>
                  <label>
                    {copy.title}
                    <Input
                      name={thai ? "titleTh" : "titleEn"}
                      defaultValue={thai ? article?.titleTh : article?.titleEn}
                      maxLength={newsLimits.label}
                      lang={locale}
                    />
                  </label>
                  <label>
                    {copy.body}
                    <textarea
                      name={thai ? "bodyTh" : "bodyEn"}
                      defaultValue={thai ? article?.bodyTh : article?.bodyEn}
                      rows={12}
                      maxLength={newsLimits.body}
                      lang={locale}
                    />
                  </label>
                </section>
              );
            })}
          </div>
          <section className={admin.panel}>
            <label>
              {copy.slug}
              <Input
                name="slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                required
                readOnly={!!article}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                maxLength={newsLimits.slug}
                aria-describedby="news-slug-note"
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            <p className={styles.note} id="news-slug-note">
              {article ? `/news/${slug}` : copy.slugHelp}
            </p>
            {!article ? (
              <Button variant="outline" type="button" onClick={suggestSlug}>
                {copy.suggestSlug}
              </Button>
            ) : null}
            <fieldset
              className={styles.teams}
              aria-describedby="news-team-note"
            >
              <legend>{copy.tags}</legend>
              <p className={styles.note} id="news-team-note">
                {copy.tagsHelp}
              </p>
              <div className={styles.tags}>
                {tags.map(({ key, nameTh, nameEn }) => {
                  const checked = tagKeys.includes(key);
                  return (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={
                          !checked &&
                          hasOtherNewsTeamConflict([...tagKeys, key])
                        }
                        onChange={(event) => {
                          const selected = event.currentTarget.checked;
                          setTagKeys((keys) =>
                            selected
                              ? [...keys, key]
                              : keys.filter((value) => value !== key),
                          );
                        }}
                      />
                      <span>{language === "th" ? nameTh : nameEn}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </section>
          <section className={admin.panel}>
            <h2>{copy.image}</h2>
            <div className={styles.imageFilePicker}>
              <Input
                ref={fileInput}
                id="news-image-file"
                className={styles.imageFileInput}
                type="file"
                accept={mediaImageInputTypes.join(",")}
                aria-describedby="news-image-file-status news-image-file-note"
                aria-invalid={!!fileError}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) {
                    setImageUpload({
                      file,
                      previewUrl: imageFileError(file)
                        ? null
                        : URL.createObjectURL(file),
                    });
                  }
                }}
              />
              <label
                htmlFor="news-image-file"
                className={`secondary-button ${styles.imageFileButton}`}
              >
                <FileUp size={16} aria-hidden="true" />
                {copy.chooseImageFile}
              </label>
              <span
                id="news-image-file-status"
                className={styles.imageFileName}
                role="status"
                data-localize="off"
              >
                {imageUpload?.file.name ??
                  (hasUploadedCover ? copy.savedImage : copy.noImageFile)}
                {fileError ? <span> · {copy[fileError]}</span> : null}
              </span>
              {imageUpload ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setImageUpload(null);
                    markDirty();
                    fileInput.current?.focus();
                  }}
                >
                  {copy.clearImageFile}
                </Button>
              ) : null}
            </div>
            <p className={styles.imageFileNote} id="news-image-file-note">
              {copy.imageFileNote}
            </p>
            {article && !hasUploadedCover && !imageUpload ? (
              <p className={styles.note}>{copy.legacyImage}</p>
            ) : null}
            <NewsImage
              src={coverUrl}
              alt={copy.preview}
              className={styles.imagePreview}
              allowLocalPreview
            />
            <div className={styles.columns}>
              <label>
                {copy.imageAltTh}
                <Input
                  name="imageAltTh"
                  defaultValue={article?.imageAltTh}
                  maxLength={newsLimits.label}
                  lang="th"
                />
              </label>
              <label>
                {copy.imageAltEn}
                <Input
                  name="imageAltEn"
                  defaultValue={article?.imageAltEn}
                  maxLength={newsLimits.label}
                  lang="en"
                />
              </label>
            </div>
          </section>
          <NewsMotionEditor
            selection={motion}
            saved={article?.video ?? null}
            coverUrl={coverUrl}
            language={language}
            previewOpen={!!preview}
            disabled={pending}
            onEncoding={setEncoding}
            onSelection={(selection) => {
              setMotion(selection);
              markDirty();
            }}
          />
          <section className={admin.panel}>
            <h2>{copy.sources}</h2>
            {sources.map((row, index) => (
              <SourceFields
                key={row.key}
                row={row}
                index={index}
                copy={copy}
                onRemove={() => {
                  setSources((current) =>
                    current.filter(({ key }) => key !== row.key),
                  );
                  markDirty();
                }}
              />
            ))}
            <Button
              variant="outline"
              type="button"
              disabled={sources.length >= newsLimits.sources}
              onClick={() => {
                const key = nextSourceKey.current++;
                setSources((current) => [
                  ...current,
                  { key, source: blankSource },
                ]);
              }}
            >
              <Plus aria-hidden="true" />
              {copy.addSource}
            </Button>
          </section>
          <section className={admin.panel} aria-label={copy.save}>
            {!published ? (
              <p className={styles.note}>{copy.publishHint}</p>
            ) : null}
            <div className={styles.actions}>
              <Dialog open={!!preview} onOpenChange={openPreview}>
                <DialogTrigger
                  render={
                    <Button variant="outline" type="button" disabled={busy} />
                  }
                >
                  <Eye aria-hidden="true" />
                  {copy.preview}
                </DialogTrigger>
                <DialogContent
                  className={styles.preview}
                  closeLabel={copy.close}
                >
                  <DialogHeader>
                    <DialogTitle>{copy.preview}</DialogTitle>
                    <DialogDescription>{copy.previewHint}</DialogDescription>
                  </DialogHeader>
                  {preview ? (
                    <Tabs defaultValue={language}>
                      <TabsList aria-label={copy.previewLanguage}>
                        <TabsTrigger value="th" lang="th">
                          {copy.thai}
                        </TabsTrigger>
                        <TabsTrigger value="en" lang="en">
                          {copy.english}
                        </TabsTrigger>
                      </TabsList>
                      {languages.map((locale) => (
                        <TabsContent key={locale} value={locale} lang={locale}>
                          <NewsArticleContent
                            article={preview}
                            language={locale}
                            preview
                            videoUrl={motionUrl}
                          />
                        </TabsContent>
                      ))}
                    </Tabs>
                  ) : null}
                </DialogContent>
              </Dialog>
              <AlertDialog
                open={confirmation !== null}
                onOpenChange={openConfirmation}
              >
                <AlertDialogTrigger
                  render={
                    <Button
                      variant={published ? "destructive" : "outline"}
                      type="button"
                      disabled={busy}
                    />
                  }
                >
                  {statusAction}
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{statusAction}</AlertDialogTitle>
                    <AlertDialogDescription>
                      <strong className={styles.confirmHeadline}>
                        {confirmation}
                      </strong>
                      {published ? copy.confirmUnpublish : copy.confirmPublish}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{copy.cancel}</AlertDialogCancel>
                    <AlertDialogAction
                      variant={published ? "destructive" : "default"}
                      onClick={() =>
                        submit(published ? "unpublish" : "publish")
                      }
                    >
                      {statusAction}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <AdminActionButton
                disabled={encoding}
                pending={pending}
                pendingLabel={
                  uploading ? newsMotionCopy[language].uploading : copy.pending
                }
              >
                <>{published ? copy.save : copy.saveDraft}</>
              </AdminActionButton>
            </div>
            {errorMessage ? (
              <div className={styles.feedback} ref={errorRegion} tabIndex={-1}>
                <AdminNotice tone="danger" title={errorMessage} />
              </div>
            ) : null}
          </section>
        </fieldset>
      </form>
    </>
  );
}
