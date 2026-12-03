import { clean } from "@/lib/campaign-match";

export type DraftWho = "creator" | "brand";
export type DraftFacts = { who: DraftWho; name: string; about: string; topics: readonly string[]; subs: number | null; goal: string; extra: string };

/** The bounded, text-only source the local model receives for one outreach draft (no links, e-mails or markup). */
export function draftSource(facts: DraftFacts) {
  return {
    who: facts.who,
    name: clean(facts.name, 120) || (facts.who === "creator" ? "채널" : "상품"),
    about: clean(facts.about, 400),
    topics: facts.topics.slice(0, 6).map((t) => clean(t, 40)).filter(Boolean),
    subs: facts.subs === null ? null : Math.max(0, Math.round(facts.subs)),
    goal: clean(facts.goal, 60) || "상대",
    extra: clean(facts.extra, 160),
  };
}

/** Plain template used only when the model cannot be reached; it is labelled as a basic draft in the UI. */
export function templateDraft(facts: DraftFacts): string {
  const name = clean(facts.name, 60) || (facts.who === "creator" ? "저희 채널" : "저희 상품");
  const topic = facts.topics[0] ? `${facts.topics[0]} 분야의 ` : "";
  if (facts.who === "creator")
    return `안녕하세요 {이름}님, ${topic}${name} 채널을 운영하고 있습니다. 채널의 시청자와 잘 맞는 협업이라고 생각해 먼저 연락드립니다. 솔직한 사용 경험을 중심으로 영상을 만들고, 광고 표시와 제작 가이드를 지키겠습니다. 편하게 의견 주세요`;
  return `안녕하세요 {이름}님, ${name}${facts.extra ? `(${clean(facts.extra, 40)})` : ""}을(를) 함께 소개해 주실 크리에이터를 찾고 있습니다. 채널의 분위기와 잘 맞을 것 같아 먼저 연락드립니다. 광고 의사가 있으시면 편하게 답장 주세요`;
}
