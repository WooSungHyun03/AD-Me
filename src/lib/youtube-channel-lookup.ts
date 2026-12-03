import { publicTopicOptions, publishedTopicMatch, type PublicTopic } from "@/domains/intelligence/youtube-topics";

const API = "https://www.googleapis.com/youtube/v3/channels";
const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
// YouTube handles can contain Unicode letters and numbers, including Korean.
const HANDLE = /^@[\p{L}\p{M}\p{N}._-]{1,30}$/u;

export type ChannelRef = { kind: "id"; value: string } | { kind: "handle"; value: string };

/** Accepts a channel URL (/channel/UC…, /@handle), a bare @handle or a channel ID. Anything else is rejected. */
export function parseChannelRef(input: string): ChannelRef | null {
  const text = input.trim();
  if (CHANNEL_ID.test(text)) return { kind: "id", value: text };
  if (HANDLE.test(text)) return { kind: "handle", value: text };
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) return null;
    const path = decodeURIComponent(url.pathname).replace(/\/+$/, "");
    const id = /^\/channel\/(UC[A-Za-z0-9_-]{22})$/.exec(path);
    if (id) return { kind: "id", value: id[1] };
    const handle = /^\/([^/]+)(?:\/(?:videos|shorts|streams|playlists|community|about))?$/.exec(path);
    if (handle && HANDLE.test(handle[1])) return { kind: "handle", value: handle[1] };
  } catch {
    /* fall through */
  }
  return null;
}

const keywordTopics: Array<[PublicTopic, RegExp]> = [
  ["음식", /먹방|요리|레시피|맛집|쿠킹|푸드|디저트|베이킹|cook|recipe|food/i],
  ["뷰티·패션", /뷰티|메이크업|화장|스킨케어|패션|코디|옷|헤어|beauty|makeup|fashion/i],
  ["테크·게임", /게임|리뷰|테크|IT|스마트폰|컴퓨터|코딩|개발|game|tech|gadget/i],
  ["건강·운동", /운동|헬스|다이어트|요가|필라테스|러닝|건강|fitness|workout|yoga/i],
  ["라이프스타일", /브이로그|일상|여행|살림|인테리어|육아|캠핑|vlog|travel|lifestyle/i],
  ["엔터테인먼트", /예능|영화|드라마|음악|노래|커버|리액션|웃긴|entertain|music|movie/i],
];

/** Public topic labels from YouTube's topic categories, topped up by title/description keywords. */
export function channelTopics(topicCategories: readonly string[], text: string): PublicTopic[] {
  const found = new Set<PublicTopic>();
  for (const topic of Object.keys(publicTopicOptions) as PublicTopic[])
    if (publishedTopicMatch(topicCategories, topic)) found.add(topic);
  for (const [topic, pattern] of keywordTopics) if (pattern.test(text)) found.add(topic);
  return [...found].slice(0, 4);
}

export type ChannelProfile = {
  channelId: string;
  title: string;
  avatar: string | null;
  subscribers: number | null;
  topics: PublicTopic[];
  url: string;
  /** Start of the public channel description, used by the campaign matching only. */
  description?: string | null;
};

export class LookupError extends Error {
  constructor(
    public kind: "not_found" | "unavailable" | "quota",
    message: string,
  ) {
    super(message);
  }
}

export async function lookupChannel(ref: ChannelRef, key = process.env.YOUTUBE_API_KEY, f: typeof fetch = fetch): Promise<ChannelProfile> {
  if (!key) throw new LookupError("unavailable", "채널 분석을 지금은 사용할 수 없어요");
  const url = new URL(API);
  url.searchParams.set("part", "snippet,statistics,topicDetails");
  url.searchParams.set(ref.kind === "id" ? "id" : "forHandle", ref.value);
  url.searchParams.set("key", key);
  let res: Response;
  try {
    res = await f(url, { signal: AbortSignal.timeout(8000), cache: "no-store", redirect: "error" });
  } catch {
    throw new LookupError("unavailable", "YouTube에 연결하지 못했어요. 잠시 후 다시 시도해주세요");
  }
  if (res.status === 403 || res.status === 429) throw new LookupError("quota", "오늘 채널 분석 한도에 도달했어요. 잠시 후 다시 시도해주세요");
  if (!res.ok) throw new LookupError("unavailable", "YouTube에서 채널 정보를 가져오지 못했어요");
  const body = (await res.json().catch(() => null)) as {
    items?: Array<{
      id?: string;
      snippet?: { title?: string; description?: string; thumbnails?: Record<string, { url?: string }> };
      statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean };
      topicDetails?: { topicCategories?: string[] };
    }>;
  } | null;
  const item = body?.items?.[0];
  if (!item?.id || !CHANNEL_ID.test(item.id) || !item.snippet?.title) throw new LookupError("not_found", "채널을 찾을 수 없어요. 주소를 다시 확인해주세요");
  const subscribers = item.statistics?.hiddenSubscriberCount ? null : Number(item.statistics?.subscriberCount ?? NaN);
  const thumb = item.snippet.thumbnails?.default?.url ?? item.snippet.thumbnails?.medium?.url ?? null;
  return {
    channelId: item.id,
    title: item.snippet.title.slice(0, 120),
    avatar: thumb && /^https:\/\/[a-z0-9.-]*(ggpht|googleusercontent)\.com\//.test(thumb) ? thumb : null,
    subscribers: subscribers !== null && Number.isFinite(subscribers) ? subscribers : null,
    topics: channelTopics(item.topicDetails?.topicCategories ?? [], `${item.snippet.title} ${item.snippet.description ?? ""}`),
    url: `https://www.youtube.com/channel/${item.id}`,
    description: item.snippet.description ? item.snippet.description.slice(0, 600) : null,
  };
}
