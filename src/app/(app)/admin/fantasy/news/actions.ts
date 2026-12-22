"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { PUBLIC_NEWS_CACHE_TAG } from "@/data/news";
import { NewsWriteError, saveNews } from "@/data/news-admin";
import { deleteUnreferencedNewsMedia } from "@/data/news-media";
import { requireAdmin } from "@/lib/auth/context";
import {
  discardNewMediaImage,
  MediaImageError,
  uploadMediaImage,
} from "@/lib/media/image-storage";
import {
  NewsVideoError,
  stageNewsSmallVideo,
  stageNewsVideo,
  verifyNewsVideoUpload,
} from "@/lib/media/news-video-storage";
import { isNewsId, type NewsInput, type NewsVideo } from "@/lib/news";
import { adminNewsPath } from "./copy";

export async function uploadNewsArticleVideo(
  id: string,
  source: NewsVideo["source"],
  frameCount: number | null,
  data: FormData,
) {
  const { user } = await requireAdmin();
  const file = data instanceof FormData && data.get("videoFile");
  if (!isNewsId(id) || !(file instanceof File)) {
    return { error: "videoInvalid" } as const;
  }
  try {
    return await stageNewsVideo(id, user.id, source, frameCount, file);
  } catch (error) {
    if (error instanceof NewsVideoError) return { error: error.code };
    throw error;
  }
}

export async function uploadNewsArticleSmallVideo(
  id: string,
  uploadToken: string,
  data: FormData,
) {
  const { user } = await requireAdmin();
  const file = data instanceof FormData && data.get("videoFile");
  if (!isNewsId(id) || !(file instanceof File)) {
    return { error: "videoInvalid" } as const;
  }
  try {
    return await stageNewsSmallVideo(id, user.id, uploadToken, file);
  } catch (error) {
    if (error instanceof NewsVideoError) return { error: error.code };
    throw error;
  }
}

export async function saveNewsArticle(input: NewsInput, image?: FormData) {
  const { auditActor, user } = await requireAdmin();
  let uploadedUrl: string | undefined;
  let saved: Awaited<ReturnType<typeof saveNews>>;
  try {
    let video: NewsVideo | null | undefined;
    if (input.intent !== "unpublish" && input.video !== undefined) {
      if (input.video === "remove") video = null;
      else if (typeof input.video === "object" && input.video) {
        video = verifyNewsVideoUpload(
          input.video.uploadToken,
          input.id,
          user.id,
        );
      } else if (input.video !== "keep") {
        throw new NewsVideoError("videoInvalid");
      }
    }
    if (input.intent !== "unpublish" && image !== undefined) {
      if (!(image instanceof FormData) || !isNewsId(input.id)) {
        throw new NewsWriteError("invalid");
      }
      const file = image.get("imageFile");
      if (!(file instanceof File)) throw new MediaImageError("imageInvalid");
      uploadedUrl = await uploadMediaImage("news", input.id, file);
    }
    saved = await saveNews(input, auditActor, { imageUrl: uploadedUrl, video });
  } catch (error) {
    if (error instanceof MediaImageError) return { error: error.code };
    if (error instanceof NewsWriteError || error instanceof NewsVideoError) {
      if (uploadedUrl) await discardNewMediaImage(uploadedUrl);
      return { error: error.code };
    }
    throw error;
  }
  const { id, slug, revision, storeId, replacedMediaPaths } = saved;
  updateTag(PUBLIC_NEWS_CACHE_TAG);
  revalidatePath(adminNewsPath);
  revalidatePath(`${adminNewsPath}/${id}`);
  revalidatePath("/news");
  revalidatePath(`/news/${slug}`);
  revalidatePath("/");
  if (storeId && replacedMediaPaths.length) {
    try {
      await deleteUnreferencedNewsMedia(storeId, replacedMediaPaths);
    } catch {
      console.warn(
        "Could not remove replaced news media. The scheduled sweep will retry.",
      );
    }
  }
  redirect(`${adminNewsPath}/${id}?saved=${revision}`, RedirectType.replace);
}
