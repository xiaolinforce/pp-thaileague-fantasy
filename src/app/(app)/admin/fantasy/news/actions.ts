"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { NewsWriteError, saveNews } from "@/data/news-admin";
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
  let id: string;
  try {
    if (image !== undefined) {
      if (!(image instanceof FormData) || !isNewsId(input.id)) {
        throw new NewsWriteError("invalid");
      }
      const file = image.get("imageFile");
      if (!(file instanceof File)) throw new MediaImageError("imageInvalid");
      uploadedUrl = await uploadMediaImage("news", input.id, file);
    }
    id = await saveNews(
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
  revalidatePath(adminNewsPath);
  revalidatePath(`${adminNewsPath}/${id}`);
  revalidatePath("/news");
  revalidatePath(`/news/${input.slug}`);
  const savedRevision = (input.revision ?? 0) + 1;
  redirect(
    `${adminNewsPath}/${id}?saved=${savedRevision}`,
    RedirectType.replace,
  );
}
