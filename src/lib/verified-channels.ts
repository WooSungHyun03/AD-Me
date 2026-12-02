import type { FeaturedChannel } from "./featured-youtube";

/**
 * Real public channels AD Me has checked against YouTube's official data and promotes to the top of the directory.
 * This is an editorial check of public data, not a claim that the channel owner has registered.
 */
export const VERIFIED_CHANNEL_IDS: ReadonlySet<string> = new Set([
  "UCfpaSruWW3S4dibonKXENjA", // 쯔양
  "UCwx6n_4OcLgzAGdty0RWCoA", // 워크맨
  "UCC9pQY_uaBSa0WOpMNJHbEQ", // 자취요리신
  "UC4yq3FWEWqMvFNFBsV3gbKQ", // 힙으뜸
  "UC9kmlDcqksaOnCkC_qzGacA", // RISABAE
  "UCWyjY6ykM58LO5ipzRgIzGA", // 정호영의 오늘도 요리
  "UC5tFmE4Z5X2sAtp4tNkjOfA", // 뷰티포인트 [ASMR]
  "UCD8r5Jgns2V64-NcUmXclpg", // 전쓰트의 게임 채널
]);

export const VERIFIED_BADGE_LABEL = "AD Me가 YouTube 공개 데이터로 확인한 채널";

export function isVerifiedChannel(channel: Pick<FeaturedChannel, "channel_id" | "creator_id">) {
  return Boolean(channel.creator_id) || VERIFIED_CHANNEL_IDS.has(channel.channel_id);
}

/** Verified channels first; each group keeps the incoming (subscriber) order. */
export function verifiedFirst<T extends Pick<FeaturedChannel, "channel_id" | "creator_id">>(channels: readonly T[]): T[] {
  return [...channels.filter(isVerifiedChannel), ...channels.filter((c) => !isVerifiedChannel(c))];
}
