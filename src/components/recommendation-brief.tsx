"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BadgeCheck, RotateCw, Search, Sparkles } from "lucide-react";
import "../app/recommend.css";
import { recommendCreators } from "@/app/recommend-creators";
import { publicTopicOptions } from "@/lib/public-youtube-topics";
import { YoutubeImage } from "./youtube-image";
import { formats } from "@/lib/catalog";
import { validateRecommendationAiResult, type RecommendationAiResult } from "@/lib/brand-recommendation-ai";
import { saveAiPicks } from "@/lib/ai-picks-store";
import { PickBox } from "./outreach-selection";
import { aiPhaseCopy, aiRankedList, aiReviewPhase, NON_AI_LIST_LABEL, type AiPollOutcome } from "@/lib/ai-review";
import type { RecommendationState } from "@/app/recommend-creators";
import type { FeaturedChannel } from "@/lib/featured-youtube";

type Registered = NonNullable<RecommendationState["registered"]>[number];
type Entry =
  | { id: string; kind: "registered"; r: Registered }
  | { id: string; kind: "channel"; channel: FeaturedChannel };

const steps = ["조건을 정리하고 있어요", "후보 크리에이터를 모으고 있어요", "상품과 맞는 정도를 계산하고 있어요", "추천 순서를 정리하고 있어요"];

export function RecommendationBrief({
  initial,
  condition,
}: {
  initial?: Partial<{
    product: string;
    audience: string;
    category: string;
    preference: string;
    format: string;
  }>;
  condition?: { id: string; revision: number; sourceVersion: string };
} = {}) {
  const [result, action, pending] = useActionState(recommendCreators, {});
  const [brief, setBrief] = useState({
    product: initial?.product ?? "",
    audience: initial?.audience ?? "",
    category: initial?.category ?? "",
    preference: initial?.preference ?? "",
    format: initial?.format ?? "",
  });
  const [confirmed, setConfirmed] = useState(condition);
  const [step, setStep] = useState(0);
  const [slow, setSlow] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [pollNonce, setPollNonce] = useState(0);
  const [basicFor, setBasicFor] = useState<RecommendationState | null>(null);
  const showBasic = basicFor === result;
  const [aiOutcome, setAiOutcome] = useState<{
    jobId: string;
    nonce: number;
    outcome: AiPollOutcome;
    result: RecommendationAiResult | null;
  } | null>(null);
  const activeJobId = result.aiJobId ?? "";
  const current = aiOutcome?.jobId === activeJobId && aiOutcome.nonce === pollNonce ? aiOutcome : null;
  const eligibleRegistered = useMemo(
    () => (result.registered ?? []).filter((candidate) => candidate.status === "eligible"),
    [result.registered],
  );
  const heldRegistered = useMemo(
    () => (result.registered ?? []).filter((candidate) => candidate.status !== "eligible"),
    [result.registered],
  );
  const shownChannels = useMemo(() => result.channels ?? [], [result.channels]);
  const candidateIds = useMemo(() => [
    ...eligibleRegistered.map((candidate) => candidate.id),
    ...shownChannels.map((channel) => channel.channel_id),
  ], [eligibleRegistered, shownChannels]);
  const entries = useMemo<Entry[]>(() => [
    ...eligibleRegistered.map((r) => ({ id: r.id, kind: "registered" as const, r })),
    ...shownChannels.map((channel) => ({ id: channel.channel_id, kind: "channel" as const, channel })),
  ], [eligibleRegistered, shownChannels]);
  // The shown list is built only from the validated AI result.
  const aiRanked = useMemo(() => aiRankedList(entries, (entry) => entry.id, current?.result ?? null), [entries, current]);
  const basePhase = aiReviewPhase({
    candidateCount: candidateIds.length,
    signedOut: result.signedOut,
    wrongRole: result.wrongRole,
    needsPass: result.needsPass,
    unavailable: result.aiUnavailable,
    jobId: activeJobId,
    outcome: current?.outcome ?? null,
  });
  const phase = basePhase === "ready" && !aiRanked ? "failed" : basePhase;
  useEffect(() => {
    if (!aiRanked?.length) return;
    saveAiPicks("influencers", aiRanked.map(({ item }) => ({ id: item.id, name: item.kind === "registered" ? item.r.name : item.channel.title, note: item.kind === "registered" ? "등록 크리에이터" : "YouTube 채널" })));
  }, [aiRanked]);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setStep((value) => Math.min(value + 1, steps.length - 1)), 1500);
    return () => { window.clearInterval(timer); setStep(0); };
  }, [pending]);
  useEffect(() => {
    const jobId = result.aiJobId;
    if (!jobId) return;
    const slowTimer = window.setTimeout(() => setSlow(true), 20000);
    let stopped = false;
    const finish = (outcome: AiPollOutcome, value: RecommendationAiResult | null) => {
      if (!stopped) setAiOutcome({ jobId, nonce: pollNonce, outcome, result: value });
    };
    void (async () => {
      try {
        for (let attempt = 0; attempt < 110 && !stopped; attempt++) {
          const response = await fetch(`/api/intelligence/recommendation?id=${encodeURIComponent(jobId)}`, { cache: "no-store" });
          if (!response.ok) return finish("failed", null);
          const value = await response.json() as { status: string; output: unknown };
          if (value.status === "done") {
            const valid = validateRecommendationAiResult(value.output, candidateIds);
            return valid ? finish("done", valid) : finish("invalid", null);
          }
          if (value.status === "failed") return finish("failed", null);
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        // Still queued: keep the job, let the user check again instead of failing it.
        if (!stopped) finish("timeout", null);
      } catch {
        finish("failed", null);
      }
    })();
    return () => { stopped = true; window.clearTimeout(slowTimer); setSlow(false); };
  }, [result.aiJobId, pollNonce, candidateIds]);
  useEffect(() => {
    // The streamed home content can arrive after the browser's initial fragment
    // scroll. Honor only the two explicit recommendation destinations on mount.
    if (["#recommendation", "#recommend"].includes(window.location.hash))
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start", behavior: "auto" });
  }, []);
  function update(event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = event.currentTarget;
    setBrief((current) => ({ ...current, [name]: value }));
    setConfirmed(undefined);
  }
  function retry() {
    if (phase === "waiting") setPollNonce((value) => value + 1);
    else formRef.current?.requestSubmit();
  }
  return (
    <div className="brief-workbench">
      <form
        ref={formRef}
        action={action}
        // Preserve confirmed inputs when the Server Action requests a form reset.
        onReset={(event) => event.preventDefault()}
        className="brief-form"
        aria-label="유튜버 추천 조건"
      >
        {confirmed && (
          <>
            <input type="hidden" name="conditionRequestId" value={confirmed.id} />
            <input type="hidden" name="conditionRevision" value={confirmed.revision} />
            <input type="hidden" name="conditionSourceVersion" value={confirmed.sourceVersion} />
            <p className="notice brief-wide">
              직접 확인한 상품 조건입니다. 아래 추천 실행 전까지 검색·공개·이용권 차감은 발생하지 않습니다
            </p>
          </>
        )}
        <label className="field brief-wide">
          상품명·설명
          <input name="product" value={brief.product} onChange={update} required minLength={2} maxLength={120} placeholder="예: 저당 단백질 스낵, 퇴근 후 간단히 먹는 건강 간식" />
        </label>
        <label className="field">
          타깃 고객
          <input name="audience" value={brief.audience} onChange={update} required minLength={2} maxLength={160} placeholder="예: 운동을 즐기는 20~30대" />
        </label>
        <label className="field">
          광고 분야
          <select name="category" value={brief.category} onChange={update} required>
            <option value="" disabled>분야 선택</option>
            {Object.keys(publicTopicOptions).map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="field">
          선호 태그 (선택)
          <input name="preference" value={brief.preference} onChange={update} maxLength={120} placeholder="예: 자연스러움, 전문적" />
        </label>
        <label className="field">
          콘텐츠 형식 (선택)
          <select name="format" value={brief.format} onChange={update}>
            <option value="">형식 지정 안 함</option>
            {formats.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <button type="submit" className="button primary brief-wide" disabled={pending}>
          <Search size={18} aria-hidden="true" /> {pending ? "후보 확인 중…" : "조건에 맞는 유튜버 찾기"}
        </button>
      </form>
      {pending && (
        <div className="rec-loading" role="status" aria-live="polite">
          <div className="rec-orbit" aria-hidden="true"><i /><i /><i /></div>
          <ol>
            {steps.map((label, index) => (
              <li key={label} data-state={index < step ? "done" : index === step ? "active" : "wait"}>{label}</li>
            ))}
          </ol>
        </div>
      )}
      {result.error && <p className="notice" role="alert">{result.error}</p>}
      {result.brief && !pending && (
        <div className="brief-results rec-results" aria-live="polite">
          <header className="rec-head">
            <div>
              <p className="figma-eyebrow">추천 결과</p>
              <h2>{result.brief.product} 협업 후보</h2>
              <ul className="rec-chips">
                <li>{result.brief.category}</li>
                {result.brief.format && <li>{result.brief.format}</li>}
                <li>타깃 {result.brief.audience}</li>
                {(result.brief.keywords ?? []).slice(0, 5).map((word) => <li key={word} className="kw">#{word}</li>)}
              </ul>
            </div>
            <span className={`rec-mode ${phase === "ready" ? "ai" : ""}`}>
              <Sparkles size={14} aria-hidden="true" /> {phase === "ready" ? "AI 분석 완료" : "AI 검토 전"}
            </span>
          </header>
          {result.brief.confirmedSource && (
            <p className="rec-note">
              사용자가 확인한 상품 조건 · {result.brief.confirmedSource.promptVersion} · 출처 버전 {result.brief.confirmedSource.sourceVersion.slice(0, 8)}
            </p>
          )}
          {result.incomplete && <p role="status" className="rec-note">일부 후보 자료를 불러오지 못했습니다</p>}
          {phase === "pending" && (
            <p role="status" className="rec-ai-wait"><span className="rec-dots" aria-hidden="true"><i /><i /><i /></span>{aiPhaseCopy.pending.title}. {aiPhaseCopy.pending.detail}{slow ? " · 모델을 준비하는 중이라 조금 더 걸릴 수 있어요" : ""}</p>
          )}
          {phase !== "ready" && phase !== "pending" && phase !== "empty" && (
            <div role="status" className="rec-ai-wait off rec-ai-state">
              <span>
                <strong>{aiPhaseCopy[phase].title}</strong> · {aiPhaseCopy[phase].detail}
                {phase === "signed_out" ? <> · <Link href="/login">로그인</Link></> : null}
                {phase === "needs_pass" ? <> · <Link href="/pricing#brand_ai">AI 탐색권 보기</Link></> : null}
              </span>
              {aiPhaseCopy[phase].retry && (
                <button type="button" className="button outline small" onClick={retry}>
                  <RotateCw size={14} aria-hidden="true" /> {phase === "waiting" ? "다시 확인하기" : "다시 시도"}
                </button>
              )}
            </div>
          )}
          {phase === "empty" && <p className="rec-note">조건에 맞는 협업 후보를 찾지 못했습니다</p>}
          {phase === "ready" && aiRanked && (
            <>
              <h3>AI가 고른 추천 순위</h3>
              <p className="rec-note">AI가 조건에 맞는 후보를 검토해 정한 순서입니다. 점수·키워드는 AI에 제공한 참고 근거이며 협업 성과의 예측이 아닙니다</p>
              <ul className="brief-registered rec-cards">
                {aiRanked.map(({ item, reason }, index) => (
                  <li key={item.id} className={`rec-card${item.kind === "registered" && item.r.verified ? " verified" : ""}`} style={{ animationDelay: `${index * 70}ms` }}>
                    <PickBox recipient={{ key: `creator:${item.id}`, kind: "creator", id: item.id, name: item.kind === "registered" ? item.r.name : item.channel.title, blocked: item.kind === "registered" ? undefined : "등록 전 채널이라 메시지를 보낼 수 없어요" }} />
                    {item.kind === "registered"
                      ? <RegisteredCard r={item.r} rank={index + 1} />
                      : <ChannelCard channel={item.channel} rank={index + 1} hits={result.channelHits?.[item.channel.channel_id] ?? []} />}
                    <p className="rec-ai"><Sparkles size={14} aria-hidden="true" /><span><strong>AI 추천 이유</strong> {reason}</span></p>
                  </li>
                ))}
              </ul>
            </>
          )}
          {phase !== "ready" && phase !== "pending" && phase !== "empty" && !!entries.length && (
            <p>
              <button type="button" className="button outline small" aria-expanded={showBasic} onClick={() => setBasicFor(showBasic ? null : result)}>
                {showBasic ? "기본 정렬 목록 닫기" : `${NON_AI_LIST_LABEL} 후보 보기`}
              </button>
            </p>
          )}
          {showBasic && phase !== "ready" && phase !== "pending" && (
            <>
              <h3>{NON_AI_LIST_LABEL}</h3>
              <p className="rec-note">AI가 검토하지 않은 목록입니다. 조건 일치 여부로만 나열했고 추천 순서가 아닙니다</p>
              <ul className="brief-registered rec-cards">
                {entries.map((entry, index) => (
                  <li key={entry.id} className="rec-card">
                    {entry.kind === "registered"
                      ? <RegisteredCard r={entry.r} />
                      : <ChannelCard channel={entry.channel} hits={result.channelHits?.[entry.channel.channel_id] ?? []} />}
                    <span className="sr-only">{index + 1}번째 후보, AI 미검토</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!!heldRegistered.length && (
            <details className="rec-more">
              <summary>필수 조건 확인이 필요한 등록 크리에이터 {heldRegistered.length}명 (AI 검토 대상 아님)</summary>
              <ul className="brief-registered rec-cards">
                {heldRegistered.map((r) => (
                  <li key={r.id} className="rec-card"><RegisteredCard r={r} /></li>
                ))}
              </ul>
            </details>
          )}
          <Link className="discovery-text-link" href="/creators">전체 크리에이터 탐색</Link>
        </div>
      )}
    </div>
  );
}

function RegisteredCard({ r, rank }: { r: Registered; rank?: number }) {
  return (
    <>
      <div className="rec-card-top">
        {rank != null && <span className="rec-rank">{rank}</span>}
        <Link href={`/creators/${encodeURIComponent(r.id)}`} className="rec-name">
          <strong>{r.name}</strong> <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        {r.score != null && <span className="rec-score" title="AI에 제공한 참고 근거인 프로필 적합도(예측이 아닙니다)">{r.score}<small>점</small></span>}
      </div>
      <div className="tags">
        {r.verified && <span className="posting-badge verified"><BadgeCheck size={13} aria-hidden="true" /> 채널 소유권 인증</span>}
        {r.example && <span className="posting-badge example">예시 프로필</span>}
        {!r.verified && !r.example && <span className="badge">AD Me 등록 프로필 · 채널 인증 미확인</span>}
        <span className="badge">{r.contactAvailable ? "AD Me 협업 연락 가능" : "연락 가능 여부 확인 필요"}</span>
      </div>
      {!!r.keywordHits?.length && (
        <p className="rec-hits">상품·타깃과 맞는 단어 {r.keywordHits.slice(0, 4).map((word) => <b key={word}>{word}</b>)}</p>
      )}
      <p className="rec-reason">
        {r.status === "hold" ? "필수 조건 확인 필요 · " : "입력 조건 통과 · "}
        {r.reasons.join(" · ")}
      </p>
      <details className="rec-more">
        <summary>데이터 충족률 {r.coverage}% · 확인할 항목</summary>
        <p>조건 점수는 협업 성과의 예측이 아닙니다. 확인할 항목: {r.missing.join(" · ")}</p>
      </details>
      {r.contactAvailable && r.status === "eligible" && (
        <Link className="button outline small" href={`/dashboard/bulk-message?creator=${encodeURIComponent(r.id)}`}>일괄 발송 대상에 추가</Link>
      )}
    </>
  );
}

function ChannelCard({ channel, rank, hits }: { channel: FeaturedChannel; rank?: number; hits: string[] }) {
  return (
    <>
      <div className="rec-card-top">
        {rank != null && <span className="rec-rank">{rank}</span>}
        <Link href={`/creators/youtube/${channel.channel_id}`} className="rec-channel">
          <YoutubeImage src={channel.metadata?.avatar} kind="avatar" />
          <span>
            <span className="badge">공개 채널 · AD Me 미등록</span>
            <br />
            <strong>{channel.title}</strong>
            <br />
            {channel.subscriber_count == null ? "구독자 정보 없음" : `구독자 ${channel.subscriber_count.toLocaleString("ko-KR")}명`}
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {!!hits.length && <p className="rec-hits">상품·타깃과 맞는 단어 {hits.slice(0, 4).map((word) => <b key={word}>{word}</b>)}</p>}
      <p className="rec-note">YouTube 주제 분류와 공개 영상 제목이 근거입니다. 오디언스, 견적, 협업 가능 여부는 미확인입니다</p>
    </>
  );
}
