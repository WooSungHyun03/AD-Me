import type { PublicTopic } from "@/lib/public-youtube-topics";

/** Public facts about a creator's channel that the matching uses. Nothing private is read. */
export type MatchChannel = {
  title: string;
  description?: string | null;
  subscribers: number | null;
  topics: readonly PublicTopic[];
};

export type MatchCampaign = {
  id: string;
  title: string;
  product: string;
  category: string;
  format: string;
  budget: number;
  goal: string;
  audience: string;
  brand: string;
  deadline: string | null;
};

export type CampaignMatch = {
  id: string;
  /** 0-100, rounded. */
  score: number;
  reasons: string[];
  parts: { category: number; keywords: number; budget: number; timing: number };
};

/** How strongly each public channel topic points to a campaign category (1 = same field). */
const affinity: Record<PublicTopic, Record<string, number>> = {
  음식: { 푸드: 1, 라이프스타일: 0.35, 리빙: 0.25 },
  "뷰티·패션": { 뷰티: 1, 패션: 1, 라이프스타일: 0.3 },
  "테크·게임": { "IT·테크": 1, 게임: 1, 교육: 0.25, 리빙: 0.2 },
  "건강·운동": { 운동: 1, 푸드: 0.3, 패션: 0.3, 라이프스타일: 0.25 },
  라이프스타일: { 라이프스타일: 1, 리빙: 0.9, 여행: 0.85, 푸드: 0.35, 교육: 0.3, 패션: 0.3 },
  엔터테인먼트: { 게임: 0.5, 라이프스타일: 0.4, 여행: 0.3, "IT·테크": 0.2 },
};

const stop = new Set(["영상", "제품", "시청자", "소개", "사용", "콘텐츠", "채널", "크리에이터", "브랜드", "만드는", "보여주고", "함께", "위한", "있는", "대한", "통해", "담아", "정확하게", "솔직하게", "안내합니다", "소개합니다", "기록합니다", "시리즈", "관심"]);

const words = (text: string) =>
  [...new Set((text.toLowerCase().match(/[가-힣a-z0-9]{2,}/g) ?? []).filter((w) => !stop.has(w)))];

/** Budget a channel of this size can reasonably expect for one sponsored video, in KRW. */
function budgetRange(subscribers: number | null): [number, number] | null {
  if (subscribers === null) return null;
  if (subscribers < 10_000) return [500_000, 1_200_000];
  if (subscribers < 100_000) return [800_000, 2_000_000];
  if (subscribers < 1_000_000) return [1_500_000, 3_500_000];
  return [2_500_000, 10_000_000];
}

const won = (n: number) => `${Math.round(n / 10_000).toLocaleString("ko-KR")}만 원`;

export function scoreCampaign(channel: MatchChannel, campaign: MatchCampaign, now = Date.now()): CampaignMatch {
  const reasons: string[] = [];
  // 1. Field: best topic-to-category affinity.
  let category = 0;
  let bestTopic: PublicTopic | null = null;
  for (const topic of channel.topics) {
    const value = affinity[topic]?.[campaign.category] ?? 0;
    if (value > category) {
      category = value;
      bestTopic = topic;
    }
  }
  if (bestTopic && category >= 0.8) reasons.push(`채널 분야(${bestTopic})가 캠페인 분야(${campaign.category})와 잘 맞아요`);
  else if (bestTopic && category >= 0.3) reasons.push(`채널 분야(${bestTopic})와 ${campaign.category} 캠페인이 이어져요`);
  // 2. Words shared between the channel's own text and the campaign.
  const channelText = `${channel.title} ${channel.description ?? ""}`.toLowerCase();
  const hits = words(`${campaign.title} ${campaign.product} ${campaign.goal} ${campaign.audience} ${campaign.category} ${campaign.brand}`).filter((w) => channelText.includes(w));
  const keywords = Math.min(hits.length, 4) / 4;
  if (hits.length) reasons.push(`채널 소개와 겹치는 키워드: ${hits.slice(0, 3).join(", ")}`);
  // 3. Budget against the channel size.
  const range = budgetRange(channel.subscribers);
  let budget = 0.5;
  if (range) {
    const [low, high] = range;
    if (campaign.budget >= low && campaign.budget <= high) {
      budget = 1;
      reasons.push(`광고 예산 ${won(campaign.budget)}이 채널 규모에 알맞은 수준이에요`);
    } else if (campaign.budget > high) budget = 0.8;
    else budget = Math.max(0.2, campaign.budget / low);
  }
  // 4. Time left to apply.
  let timing = 0.6;
  if (campaign.deadline) {
    const days = (Date.parse(campaign.deadline) - now) / 86_400_000;
    if (days > 0) {
      timing = days >= 3 ? 1 : 0.5;
      if (days <= 7) reasons.push(`지원 마감이 ${Math.max(1, Math.ceil(days))}일 남았어요`);
    } else timing = 0;
  }
  const score = Math.round(100 * (0.55 * category + 0.25 * keywords + 0.1 * budget + 0.1 * timing));
  return { id: campaign.id, score, reasons: reasons.length ? reasons : ["분야와 예산을 기준으로 후보에 포함됐어요"], parts: { category, keywords, budget, timing } };
}

/** Ranks open campaigns for one channel; weak matches are dropped. */
export function rankCampaigns(channel: MatchChannel, campaigns: readonly MatchCampaign[], limit = 12, now = Date.now()): CampaignMatch[] {
  return campaigns
    .map((campaign) => scoreCampaign(channel, campaign, now))
    .filter((match) => match.score >= 25 && match.parts.timing > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** A short pitch with the campaign's own details, used when the creator does not write one. */
export function draftPitch(channelTitle: string, campaign: Pick<MatchCampaign, "brand" | "title" | "product">): string {
  return `안녕하세요, ${channelTitle} 채널을 운영하고 있습니다. ${campaign.brand}의 '${campaign.title}' 캠페인이 제 채널의 방향과 잘 맞는다고 생각해 지원합니다. ${campaign.product}을(를) 제 시청자 분들께 솔직한 사용 경험 중심으로 소개하고, 광고 표시와 제작 가이드를 지키겠습니다. 편하게 연락 주세요`.slice(0, 1900);
}

/** Most campaigns sent to the model; the rest keep their rule-based ranking. */
export const AI_CANDIDATES = 8;

export const clean = (text: string, max: number) =>
  text
    .replace(/https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.-]+/gi, " ")
    .replace(/[<>\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/**
 * The bounded, text-only description of one channel and its best rule-ranked campaigns that the local model
 * receives. Numbers are rounded and every text is cut short; the model never sees anything private.
 */
export function aiSource(channel: MatchChannel, campaigns: readonly MatchCampaign[]) {
  const items = campaigns.slice(0, AI_CANDIDATES).map((campaign, index) => ({
    n: index + 1,
    t: clean(campaign.title, 40) || "캠페인",
    p: clean(campaign.product, 24) || "상품",
    c: clean(campaign.category, 8) || "기타",
    b: Math.min(999_999, Math.max(0, Math.round(campaign.budget / 10_000))),
    g: clean(campaign.goal, 40) || "목표",
  }));
  return {
    channel: {
      name: clean(channel.title, 40) || "채널",
      topics: channel.topics.slice(0, 6).map((topic) => clean(topic, 12)),
      subs: channel.subscribers,
      about: clean(channel.description ?? "", 120),
    },
    items,
  };
}

const topicFit = (channel: MatchChannel, field: string) => {
  let best = 0;
  let topic: PublicTopic | null = null;
  for (const t of channel.topics) {
    const v = affinity[t]?.[field] ?? 0;
    if (v > best) {
      best = v;
      topic = t;
    }
  }
  return { best, topic };
};
const overlap = (channel: MatchChannel, text: string) => {
  const own = `${channel.title} ${channel.description ?? ""}`.toLowerCase();
  return words(text).filter((w) => own.includes(w));
};

export type SimpleMatch = { id: string; score: number; reasons: string[] };

/** Ranks open collaboration calls (their `categories` use the same field names as campaigns). */
export function rankCollabs(
  channel: MatchChannel,
  collabs: readonly { id: string; title: string; description: string; categories: readonly string[] }[],
  limit = 8,
  loose = false,
): SimpleMatch[] {
  return collabs
    .map((c) => {
      let field = 0;
      let reason = "";
      for (const category of c.categories) {
        const { best, topic } = topicFit(channel, category);
        if (best > field) {
          field = best;
          reason = `채널 분야(${topic})와 ${category} 협업이 잘 맞아요`;
        }
      }
      const hits = overlap(channel, `${c.title} ${c.description} ${c.categories.join(" ")}`);
      const reasons = [reason, hits.length ? `채널 소개와 겹치는 키워드: ${hits.slice(0, 3).join(", ")}` : ""].filter(Boolean);
      return { id: c.id, score: Math.round(100 * (0.7 * field + 0.3 * Math.min(hits.length, 4) / 4)), reasons: reasons.length ? reasons : ["분야 기준 후보예요"] };
    })
    .filter((m) => loose || m.score >= 20)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** Ranks brands by industry fit, shared words with their products, and how many campaigns they run. */
export function rankBrands(
  channel: MatchChannel,
  brands: readonly { id: string; industry: string; introduction: string; products: readonly string[]; campaignCount: number }[],
  limit = 8,
  loose = false,
): SimpleMatch[] {
  return brands
    .map((b) => {
      const { best, topic } = topicFit(channel, b.industry);
      const hits = overlap(channel, `${b.introduction} ${b.products.join(" ")} ${b.industry}`);
      const active = Math.min(b.campaignCount, 3) / 3;
      const reasons = [
        best >= 0.3 ? `채널 분야(${topic})와 ${b.industry} 업종이 ${best >= 0.8 ? "잘 맞아요" : "이어져요"}` : "",
        hits.length ? `채널 소개와 겹치는 키워드: ${hits.slice(0, 3).join(", ")}` : "",
        b.campaignCount ? `모집 중인 캠페인 ${b.campaignCount}개` : "",
      ].filter(Boolean);
      return { id: b.id, score: Math.round(100 * (0.6 * best + 0.25 * Math.min(hits.length, 4) / 4 + 0.15 * active)), reasons: reasons.length ? reasons : ["업종 기준 후보예요"] };
    })
    .filter((m) => loose || m.score >= 20)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

export type GenericItem = { title: string; detail: string; field: string; number: number; note: string };
export type AiKind = "협업공고" | "광고주";

/** Same bounded model input for any kind of candidate; the kind travels as a prefix of the channel's `about`. */
export function aiSourceFor(kind: AiKind, channel: MatchChannel, items: readonly GenericItem[]) {
  return {
    channel: {
      name: clean(channel.title, 40) || "채널",
      topics: channel.topics.slice(0, 6).map((topic) => clean(topic, 12)),
      subs: channel.subscribers,
      about: `[종류:${kind}]${clean(channel.description ?? "", 110)}`,
    },
    items: items.slice(0, 8).map((item, index) => ({
      n: index + 1,
      t: clean(item.title, 40) || "후보",
      p: clean(item.detail, 40) || "정보 없음",
      c: clean(item.field, 20) || "기타",
      b: Math.min(999_999, Math.max(0, Math.round(item.number))),
      g: clean(item.note, 60) || "정보 없음",
    })),
  };
}
