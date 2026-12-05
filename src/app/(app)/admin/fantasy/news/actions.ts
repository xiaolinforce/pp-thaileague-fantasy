"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { NewsWriteError, saveNews } from "@/data/news-admin";
import { deleteUnreferencedNewsMedia } from "@/data/news-media";
import { requireAdmin } from "@/lib/auth/context";
import {
  discardNewMediaImage,
  MediaImageError,
  uploadMediaImage,
} from "@/lib/media/image-storage";
import { isNewsId, type NewsInput } from "@/lib/news";
import { adminNewsPath } from "./copy";

export async function saveNewsArticle(input: NewsInput, image?: FormData) {
  const { auditActor } = await requireAdmin();
  let uploadedUrl: string | undefined;
  let saved: Awaited<ReturnType<typeof saveNews>>;
  try {
    if (image !== undefined) {
      if (!(image instanceof FormData) || !isNewsId(input.id)) {
        throw new NewsWriteError("invalid");
      }
      const file = image.get("imageFile");
      if (!(file instanceof File)) throw new MediaImageError("imageInvalid");
      uploadedUrl = await uploadMediaImage("news", input.id, file);
    }
    saved = await saveNews(
      uploadedUrl ? { ...input, imageUrl: uploadedUrl } : input,
      auditActor,
    );
  } catch (error) {
    if (error instanceof MediaImageError) return { error: error.code };
    if (error instanceof NewsWriteError) {
      if (uploadedUrl) await discardNewMediaImage(uploadedUrl);
      return { error: error.code };
    }
    throw error;
  }
  const { id, storeId, replacedMediaPaths } = saved;
  revalidatePath(adminNewsPath);
  revalidatePath(`${adminNewsPath}/${id}`);
  revalidatePath("/news");
  revalidatePath(`/news/${input.slug}`);
  if (storeId && replacedMediaPaths.length) {
    try {
      await deleteUnreferencedNewsMedia(storeId, replacedMediaPaths);
    } catch {
      console.warn(
        "Could not remove replaced news media. The scheduled sweep will retry.",
      );
    }
  }
  const savedRevision = (input.revision ?? 0) + 1;
  redirect(
    `${adminNewsPath}/${id}?saved=${savedRevision}`,
    RedirectType.replace,
  );
}
