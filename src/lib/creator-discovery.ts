import { z } from "zod";
import type { FeaturedChannel } from "./featured-youtube";
import { isVerifiedChannel } from "./verified-channels";
import {
  publicTopicOptions,
  publishedTopicMatch,
  type PublicTopic,
} from "./public-youtube-topics";

export const DIRECTORY_PAGE_SIZE = 20;
const DAY = 24 * 60 * 60 * 1000;

export const sortOptions = [
  { key: "subscribers", label: "구독자 많은순" },
  { key: "subscribers-asc", label: "구독자 적은순" },
  { key: "views", label: "평균 조회수순" },
  { key: "reach", label: "구독자 대비 조회율순" },
  { key: "uploaded", label: "최근 업로드순" },
  { key: "updated", label: "데이터 최근 갱신순" },
  { key: "name", label: "이름순" },
] as const;
export type DirectorySort = (typeof sortOptions)[number]["key"];
const sortKeys = sortOptions.map((option) => option.key) as [
  DirectorySort,
  ...DirectorySort[],
];

export const subscriberPresets = [
  { key: "under-10k", label: "1만 미만", min: null, max: 9_999 },
  { key: "10k-100k", label: "1만~10만", min: 10_000, max: 99_999 },
  { key: "100k-1m", label: "10만~100만", min: 100_000, max: 999_999 },
  { key: "over-1m", label: "100만+", min: 1_000_000, max: null },
] as const;
/** Pre-existing URL values (kept so shared links still work). */
const legacySubscribers: Record<string, { min: number | null; max: number | null }> = {
  "under-100k": { min: null, max: 99_999 },
  "100k-1m": { min: 100_000, max: 999_999 },
  "over-1m": { min: 1_000_000, max: null },
};
export const viewsPresets = [1_000, 5_000, 10_000, 50_000, 100_000] as const;
export const activeWindows = [7, 30] as const;

export type DirectoryFilters = {
  q: string;
  topics: PublicTopic[];
  subsMin: number | null;
  subsMax: number | null;
  viewsMin: number | null;
  active: 7 | 30 | null;
  verified: boolean;
  sort: DirectorySort;
  page: number;
};

const number = z
  .string()
  .regex(/^\d{1,10}$/)
  .transform(Number)
  .nullable()
  .catch(null);

const rawSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  topics: z
    .array(z.string())
    .transform((values) => [
      ...new Set(values.filter((value) => Object.hasOwn(publicTopicOptions, value))),
    ] as PublicTopic[])
    .catch([]),
  subsMin: number,
  subsMax: number,
  subscribers: z.string().max(20).catch(""),
  viewsMin: number,
  active: z
    .enum(["7", "30"])
    .transform(Number)
    .nullable()
    .catch(null) as z.ZodType<7 | 30 | null>,
  verified: z.enum(["1"]).nullable().catch(null),
  sort: z.enum(sortKeys).catch("subscribers"),
  page: z
    .string()
    .regex(/^\d{1,4}$/)
    .transform(Number)
    .catch(1),
});

/** Never throws; unknown keys are ignored and invalid values fall back to their defaults. */
export function parseDirectoryFilters(params: URLSearchParams): DirectoryFilters {
  const first = (key: string) => params.get(key) ?? undefined;
  const raw = rawSchema.parse({
    q: first("q"),
    topics: [...params.getAll("topic"), ...params.getAll("yt-topic")].slice(0, 12),
    subsMin: first("subs-min") ?? null,
    subsMax: first("subs-max") ?? null,
    subscribers: first("subscribers"),
    viewsMin: first("views-min") ?? null,
    active: first("active") ?? null,
    verified: first("verified") ?? null,
    sort: first("sort") ?? first("yt-sort"),
    page: first("page"),
  });
  let { subsMin, subsMax } = raw;
  const legacy = legacySubscribers[raw.subscribers];
  if (legacy && subsMin == null && subsMax == null) {
    subsMin = legacy.min;
    subsMax = legacy.max;
  }
  if (subsMin != null && subsMax != null && subsMin > subsMax)
    [subsMin, subsMax] = [subsMax, subsMin];
  return {
    q: raw.q,
    topics: raw.topics,
    subsMin,
    subsMax,
    viewsMin: raw.viewsMin,
    active: raw.active,
    verified: raw.verified === "1",
    sort: raw.sort,
    page: Math.max(1, raw.page),
  };
}

export function lastUploadAt(channel: FeaturedChannel): number | null {
  let latest: number | null = null;
  for (const video of channel.videos) {
    const time = Date.parse(video.publishedAt);
    if (Number.isFinite(time) && (latest == null || time > latest)) latest = time;
  }
  return latest;
}

/** Average views divided by subscribers; only derivable when both real values exist. */
export function reachRatio(channel: FeaturedChannel): number | null {
  const subs = channel.subscriber_count;
  const views = channel.average_views;
  if (subs == null || subs <= 0 || views == null) return null;
  return views / subs;
}

export function channelTopics(channel: FeaturedChannel): PublicTopic[] {
  const topics = channel.metadata?.topics ?? [];
  return (Object.keys(publicTopicOptions) as PublicTopic[]).filter((topic) =>
    publishedTopicMatch(topics, topic),
  );
}

export function filterChannels(
  channels: readonly FeaturedChannel[],
  filters: DirectoryFilters,
  now = Date.now(),
): FeaturedChannel[] {
  const needle = filters.q.toLocaleLowerCase("ko-KR");
  return channels.filter((channel) => {
    if (needle) {
      const haystack = [channel.title, channel.metadata?.handle, channel.metadata?.description]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("ko-KR");
      if (!haystack.includes(needle)) return false;
    }
    if (filters.topics.length) {
      const topics = channel.metadata?.topics ?? [];
      if (!filters.topics.some((topic) => publishedTopicMatch(topics, topic))) return false;
    }
    const subs = channel.subscriber_count;
    if (filters.subsMin != null && (subs == null || subs < filters.subsMin)) return false;
    if (filters.subsMax != null && (subs == null || subs > filters.subsMax)) return false;
    if (
      filters.viewsMin != null &&
      (channel.average_views == null || channel.average_views < filters.viewsMin)
    )
      return false;
    if (filters.active != null) {
      const last = lastUploadAt(channel);
      if (last == null || now - last > filters.active * DAY) return false;
    }
    if (filters.verified && !isVerifiedChannel(channel)) return false;
    return true;
  });
}

function compareNullable(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: 1 | -1,
) {
  // Missing values always sort last, regardless of direction.
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return (a - b) * direction;
}

export function sortChannels(
  channels: readonly FeaturedChannel[],
  sort: DirectorySort,
): FeaturedChannel[] {
  const byName = (a: FeaturedChannel, b: FeaturedChannel) =>
    a.title.localeCompare(b.title, "ko-KR");
  const primary: (a: FeaturedChannel, b: FeaturedChannel) => number = {
    subscribers: (a: FeaturedChannel, b: FeaturedChannel) =>
      compareNullable(a.subscriber_count, b.subscriber_count, -1),
    "subscribers-asc": (a: FeaturedChannel, b: FeaturedChannel) =>
      compareNullable(a.subscriber_count, b.subscriber_count, 1),
    views: (a: FeaturedChannel, b: FeaturedChannel) =>
      compareNullable(a.average_views, b.average_views, -1),
    reach: (a: FeaturedChannel, b: FeaturedChannel) =>
      compareNullable(reachRatio(a), reachRatio(b), -1),
    uploaded: (a: FeaturedChannel, b: FeaturedChannel) =>
      compareNullable(lastUploadAt(a), lastUploadAt(b), -1),
    updated: (a: FeaturedChannel, b: FeaturedChannel) =>
      compareNullable(Date.parse(a.fetched_at), Date.parse(b.fetched_at), -1),
    name: byName,
  }[sort];
  const sorted = [...channels].sort((a, b) => primary(a, b) || byName(a, b));
  // Verified channels lead only in the default ordering; an explicit sort is honoured exactly.
  if (sort !== "subscribers") return sorted;
  return [
    ...sorted.filter(isVerifiedChannel),
    ...sorted.filter((channel) => !isVerifiedChannel(channel)),
  ];
}

export function paginate<T>(items: readonly T[], page: number, size = DIRECTORY_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return {
    page: current,
    pages,
    total: items.length,
    items: items.slice((current - 1) * size, current * size),
  };
}

export function queryDirectory(
  channels: readonly FeaturedChannel[],
  filters: DirectoryFilters,
  now = Date.now(),
) {
  const matched = sortChannels(filterChannels(channels, filters, now), filters.sort);
  return paginate(matched, filters.page);
}

/** Canonical, shareable query string; defaults are omitted. */
export function directoryQuery(
  filters: DirectoryFilters,
  patch: Partial<DirectoryFilters> = {},
): string {
  const next = { ...filters, page: 1, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  for (const topic of next.topics) params.append("topic", topic);
  if (next.subsMin != null) params.set("subs-min", String(next.subsMin));
  if (next.subsMax != null) params.set("subs-max", String(next.subsMax));
  if (next.viewsMin != null) params.set("views-min", String(next.viewsMin));
  if (next.active != null) params.set("active", String(next.active));
  if (next.verified) params.set("verified", "1");
  if (next.sort !== "subscribers") params.set("sort", next.sort);
  if (next.page > 1) params.set("page", String(next.page));
  return params.toString();
}

export function directoryHref(filters: DirectoryFilters, patch: Partial<DirectoryFilters> = {}) {
  const query = directoryQuery(filters, patch);
  return query ? "/creators?" + query : "/creators";
}

const compact = new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 });

export type FilterChip = { key: string; label: string; patch: Partial<DirectoryFilters> };

export function activeFilterChips(filters: DirectoryFilters): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filters.q) chips.push({ key: "q", label: `검색: ${filters.q}`, patch: { q: "" } });
  for (const topic of filters.topics)
    chips.push({
      key: "topic-" + topic,
      label: topic,
      patch: { topics: filters.topics.filter((t) => t !== topic) },
    });
  if (filters.subsMin != null || filters.subsMax != null) {
    const min = filters.subsMin != null ? compact.format(filters.subsMin) : "";
    const max = filters.subsMax != null ? compact.format(filters.subsMax) : "";
    chips.push({
      key: "subs",
      label: `구독자 ${min || "0"} ~ ${max}`.trim(),
      patch: { subsMin: null, subsMax: null },
    });
  }
  if (filters.viewsMin != null)
    chips.push({
      key: "views",
      label: `평균 조회수 ${compact.format(filters.viewsMin)} 이상`,
      patch: { viewsMin: null },
    });
  if (filters.active != null)
    chips.push({
      key: "active",
      label: `최근 ${filters.active}일 내 업로드`,
      patch: { active: null },
    });
  if (filters.verified) chips.push({ key: "verified", label: "인증 채널만", patch: { verified: false } });
  return chips;
}

export function isPresetActive(
  filters: DirectoryFilters,
  preset: { min: number | null; max: number | null },
) {
  return filters.subsMin === preset.min && filters.subsMax === preset.max;
}

/** Page numbers to render: always first/last, plus a window around the current page. */
export function pageWindow(page: number, pages: number): (number | "gap")[] {
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  const numbers = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  numbers.forEach((n, index) => {
    if (index && n - numbers[index - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}
