import type { InterfaceLanguage } from "@/lib/auth/preferences";
import type { NewsFeedPage } from "@/lib/news";

type FeedSnapshot = {
  href: string;
  language: InterfaceLanguage;
  feed: NewsFeedPage;
  scrollY: number;
  focusArticleId: string | null;
};

// History entries carry only a key so long feeds stay out of history state.
const snapshots = new Map<string, FeedSnapshot>();
const snapshotLimit = 8;
let pendingArticle: { href: string; feedHref: string } | undefined;

function clearPendingArticle() {
  pendingArticle = undefined;
  window.removeEventListener("popstate", clearPendingArticle);
}

export function saveNewsFeed(snapshot: FeedSnapshot, articleHref: string) {
  const previousKey: string | undefined = window.history.state?.newsFeedKey;
  if (previousKey) snapshots.delete(previousKey);

  const key = window.crypto.randomUUID();
  window.history.replaceState(
    { ...window.history.state, newsFeedKey: key },
    "",
  );
  snapshots.set(key, snapshot);
  const oldest = snapshots.keys().next().value;
  if (oldest && snapshots.size > snapshotLimit) snapshots.delete(oldest);

  pendingArticle = { href: articleHref, feedHref: snapshot.href };
  window.addEventListener("popstate", clearPendingArticle, { once: true });
}

export function readNewsFeed(href: string, language: InterfaceLanguage) {
  if (typeof window === "undefined") return;
  const snapshot = snapshots.get(window.history.state?.newsFeedKey);
  if (snapshot?.href === href && snapshot.language === language)
    return snapshot;
}

export function markNewsArticle(feedHref: string) {
  const pending = pendingArticle;
  clearPendingArticle();
  const articleHref = window.location.pathname + window.location.search;
  if (pending?.href !== articleHref || pending.feedHref !== feedHref) return;

  window.history.replaceState(
    { ...window.history.state, newsArticleFeedHref: feedHref },
    "",
  );
}

export function hasNewsFeedOrigin(href: string) {
  return window.history.state?.newsArticleFeedHref === href;
}
