import Link from "next/link";
import { BadgeCheck, UsersRound, Eye, Clapperboard, Clock } from "lucide-react";
import { z } from "zod";
import { StartChatButton } from "@/components/start-chat-button";
import "../app/posting.css";

export const exampleDetailsSchema = z.object({
  headline: z.string(),
  intro: z.array(z.string()),
  strengths: z.array(z.string()),
  contents: z.array(z.object({ title: z.string(), summary: z.string(), format: z.string() })),
  collaborations: z.array(z.object({ brand: z.string(), summary: z.string() })),
  rates: z.array(z.object({ label: z.string(), price: z.number() })),
  stats: z.object({ subscribers: z.number(), avgViews: z.number(), uploadsPerMonth: z.number(), joined: z.string() }),
  response: z.string(),
});
export type ExampleDetails = z.infer<typeof exampleDetailsSchema>;
const count = (n: number) => (n >= 10000 ? `${(n / 10000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만` : n.toLocaleString("ko-KR"));

// Full profile page for the labelled example creators, laid out like a real creator's profile.
export function ExampleCreatorProfile({
  creator,
  details,
  verified,
  signedIn,
}: {
  creator: { seed_id: string; name: string; handle: string; bio: string; categories: string[]; vibes: string[]; formats: string[]; platforms: string[]; is_available: boolean | null };
  details: ExampleDetails;
  verified: boolean;
  signedIn: boolean;
}) {
  return (
    <section className="figma-width posting-page creator-profile-page">
      <Link className="posting-back" href="/creators">← 크리에이터 탐색</Link>
      <header className="posting-head">
        <div className="profile-head">
          <span className="verified-avatar large" aria-hidden="true">{Array.from(creator.name)[0]}</span>
          <div>
            <div className="posting-head-top">
              {verified && <span className="posting-badge verified"><BadgeCheck size={13} aria-hidden="true" /> 인증</span>}
              <span className="posting-badge example">예시 프로필</span>
              <span className={`posting-status ${creator.is_available ? "open" : "closed"}`}>{creator.is_available ? "협업 가능" : "일정 확인 필요"}</span>
            </div>
            <h1>{creator.name}</h1>
            <p className="profile-handle">@{creator.handle} · {creator.platforms.join(" / ")}</p>
            <p className="profile-headline">{details.headline}</p>
          </div>
        </div>
        <ul className="posting-chips">{[...creator.categories, ...creator.vibes, ...creator.formats].map((chip) => <li key={chip}>{chip}</li>)}</ul>
        <ul className="profile-stats">
          <li><UsersRound size={16} aria-hidden="true" /><span>구독자</span><strong>{count(details.stats.subscribers)}명</strong></li>
          <li><Eye size={16} aria-hidden="true" /><span>평균 조회수</span><strong>{count(details.stats.avgViews)}회</strong></li>
          <li><Clapperboard size={16} aria-hidden="true" /><span>월 업로드</span><strong>{details.stats.uploadsPerMonth}편</strong></li>
          <li><Clock size={16} aria-hidden="true" /><span>채널 시작</span><strong>{details.stats.joined}년</strong></li>
        </ul>
      </header>
      <div className="posting-grid">
        <div className="posting-body">
          <section className="posting-section">
            <h2>소개</h2>
            {details.intro.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </section>
          <section className="posting-section">
            <h2>잘하는 것</h2>
            <ul>{details.strengths.map((row) => <li key={row}>{row}</li>)}</ul>
          </section>
          <section className="posting-section">
            <h2>대표 콘텐츠</h2>
            <ul className="profile-contents">
              {details.contents.map((item) => (
                <li key={item.title}><b>{item.format}</b><strong>{item.title}</strong><span>{item.summary}</span></li>
              ))}
            </ul>
          </section>
          {details.collaborations.length > 0 && (
            <section className="posting-section">
              <h2>협업 이력</h2>
              <ul className="profile-history">
                {details.collaborations.map((item) => <li key={item.brand}><strong>{item.brand}</strong><span>{item.summary}</span></li>)}
              </ul>
            </section>
          )}
          <p className="posting-note">예시 프로필입니다. 이름·채널·수치·협업 이력은 모두 가상이며 실제 크리에이터나 브랜드와 관련이 없습니다</p>
        </div>
        <aside className="posting-summary" aria-label="협업 안내">
          <h2>협업 안내</h2>
          <dl>
            {details.rates.map((rate) => (
              <div key={rate.label}><dt>{rate.label}</dt><dd>{rate.price.toLocaleString("ko-KR")}원~</dd></div>
            ))}
            <div><dt>답장 속도</dt><dd>{details.response}</dd></div>
          </dl>
          <div className="posting-action">
            <StartChatButton context="creator" target={creator.seed_id} signedIn={signedIn} />
            <Link className="button primary" href={`/campaigns/new?creator=${encodeURIComponent(creator.seed_id)}`}>협업 캠페인 만들기</Link>
          </div>
          <p className="posting-note">견적은 참고용 시작 금액이며 협업 범위에 따라 달라져요</p>
        </aside>
      </div>
    </section>
  );
}
