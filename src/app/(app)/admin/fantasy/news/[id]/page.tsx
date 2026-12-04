import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { getAdminNews, getNewsTagOptions } from "@/data/news";
import { requireAdmin } from "@/lib/auth/context";
import { isNewsId } from "@/lib/news";
import { NewsEditor } from "../editor";

export default async function NewsEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
}) {
  await requireAdmin();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const isNew = id === "new";
  if (!isNew && !isNewsId(id)) notFound();
  const [article, tags] = await Promise.all([
    isNew ? null : getAdminNews(id),
    getNewsTagOptions(),
  ]);
  if (!isNew && !article) notFound();

  return (
    <NewsEditor
      key={article ? `${article.id}:${article.revision}` : "new"}
      id={article?.id ?? randomUUID()}
      article={article}
      tags={tags}
      saved={!!article && saved === String(article.revision)}
    />
  );
}
