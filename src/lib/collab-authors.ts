import { cache } from "react";
import { featuredYoutube, type FeaturedChannel } from "./featured-youtube";
import { VERIFIED_CHANNEL_IDS } from "./verified-channels";

/**
 * Presentation-only attribution of collaboration posts to the verified real channels.
 * Posts are not stored with these channels; each post is shown with a verified creator picked
 * deterministically from its id and categories. Remove this module to return to the stored poster.
 */
const fit: Record<string, readonly string[]> = {
  "UCfpaSruWW3S4dibonKXENjA": ["푸드", "엔터테인먼트"],
  "UCwx6n_4OcLgzAGdty0RWCoA": ["엔터테인먼트", "라이프스타일", "교육"],
  "UCC9pQY_uaBSa0WOpMNJHbEQ": ["푸드", "라이프스타일"],
  "UC4yq3FWEWqMvFNFBsV3gbKQ": ["피트니스", "라이프스타일"],
  "UC9kmlDcqksaOnCkC_qzGacA": ["패션", "뷰티", "여행", "라이프스타일"],
  "UCWyjY6ykM58LO5ipzRgIzGA": ["푸드", "교육"],
  "UC5tFmE4Z5X2sAtp4tNkjOfA": ["뷰티", "패션"],
  "UCD8r5Jgns2V64-NcUmXclpg": ["게임", "테크", "엔터테인먼트"],
};

export type CollabAuthor = Pick<FeaturedChannel, "channel_id" | "title" | "subscriber_count" | "metadata">;

const hash = (value: string) => {
  let h = 2166136261;
  for (const ch of value) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};

/** Verified channel for a post: best category fit first, then a stable per-post spread. */
export function pickCollabAuthor<T extends { channel_id: string }>(
  post: { id: string; categories: readonly string[] },
  authors: readonly T[],
): T | undefined {
  if (!authors.length) return undefined;
  const score = (a: T) => post.categories.filter((c) => fit[a.channel_id]?.includes(c)).length;
  const best = Math.max(...authors.map(score));
  const pool = authors.filter((a) => score(a) === best).sort((a, b) => a.channel_id.localeCompare(b.channel_id));
  return pool[hash(post.id) % pool.length];
}

/** The verified channels with their public YouTube data (empty when unavailable). */
export const loadCollabAuthors = cache(async (): Promise<CollabAuthor[]> => {
  const found = await Promise.all(
    [...VERIFIED_CHANNEL_IDS].map((id) => featuredYoutube("", id, 1).then((r) => r.items[0]).catch(() => undefined)),
  );
  return found.filter((c): c is FeaturedChannel => Boolean(c));
});
