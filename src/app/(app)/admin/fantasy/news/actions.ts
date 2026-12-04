"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { NewsWriteError, saveNews } from "@/data/news-admin";
import { requireAdmin } from "@/lib/auth/context";
import type { NewsInput } from "@/lib/news";
import { adminNewsPath } from "./copy";

export async function saveNewsArticle(input: NewsInput) {
  const { auditActor } = await requireAdmin();
  let id: string;
  try {
    id = await saveNews(input, auditActor);
  } catch (error) {
    if (error instanceof NewsWriteError) return { error: error.code };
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
