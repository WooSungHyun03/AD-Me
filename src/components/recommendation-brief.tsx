"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, BadgeCheck, Search, Sparkles } from "lucide-react";
import "../app/recommend.css";
import { recommendCreators } from "@/app/recommend-creators";
import { publicTopicOptions } from "@/lib/public-youtube-topics";
import { YoutubeImage } from "./youtube-image";
import { formats } from "@/lib/catalog";
import { validateRecommendationAiResult, type RecommendationAiResult } from "@/lib/brand-recommendation-ai";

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
  const [aiResultState, setAiResultState] = useState<{
    jobId: string;
    status: "pending" | "done" | "failed";
    result: RecommendationAiResult | null;
  } | null>(null);
  const activeJobId = result.aiJobId ?? "";
  const aiRanking = aiResultState?.jobId === activeJobId ? aiResultState.result : null;
  const aiState = aiResultState?.jobId === activeJobId
    ? aiResultState.status
    : activeJobId ? "pending" : result.aiUnavailable || result.signedOut ? "failed" : null;
  const candidateIds = useMemo(() => [
    ...(result.registered ?? []).filter((candidate) => candidate.status === "eligible").map((candidate) => candidate.id),
    ...(result.channels ?? []).map((channel) => channel.channel_id),
  ], [result.registered, result.channels]);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setStep((value) => Math.min(value + 1, steps.length - 1)), 1500);
    return () => { window.clearInterval(timer); setStep(0); };
  }, [pending]);
  useEffect(() => {
    if (!result.aiJobId) return;
    const slowTimer = window.setTimeout(() => setSlow(true), 20000);
    let stopped = false;
    void (async () => {
      try {
        for (let attempt = 0; attempt < 110 && !stopped; attempt++) {
          const response = await fetch(`/api/intelligence/recommendation?id=${encodeURIComponent(result.aiJobId!)}`, { cache: "no-store" });
          if (!response.ok) throw new Error("unavailable");
          const value = await response.json() as { status: string; output: unknown };
          if (value.status === "done") {
            const valid = validateRecommendationAiResult(value.output, candidateIds);
            if (!valid) throw new Error("invalid output");
            if (!stopped) setAiResultState({ jobId: result.aiJobId!, status: "done", result: valid });
            return;
          }
          if (value.status === "failed") throw new Error("failed");
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        if (!stopped) setAiResultState({ jobId: result.aiJobId!, status: "failed", result: null });
      } catch {
        if (!stopped) setAiResultState({ jobId: result.aiJobId!, status: "failed", result: null });
      }
    })();
    return () => { stopped = true; window.clearTimeout(slowTimer); setSlow(false); };
  }, [result.aiJobId, result.aiUnavailable, result.signedOut, candidateIds]);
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
  const shownRegistered = useMemo(() => {
    const eligible = (result.registered ?? []).filter((r) => r.status === "eligible");
    const held = (result.registered ?? []).filter((r) => r.status !== "eligible");
    // Order comes from the rules (verified first, then fit and keyword relevance); the AI only explains.
    return [...eligible, ...held];
  }, [result.registered]);
  const shownChannels = result.channels ?? [];
  const reasonOf = (id: string, existing?: string) => existing ?? aiRanking?.items.find((item) => item.id === id)?.reason;
  return (
    <div className="brief-workbench">
      <form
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
            <span className={`rec-mode ${aiState === "done" ? "ai" : ""}`}>
              <Sparkles size={14} aria-hidden="true" /> {aiState === "done" ? "AI 분석 완료" : "조건 일치 추천"}
            </span>
          </header>
          {aiState === "pending" && (
            <p role="status" className="rec-ai-wait"><span className="rec-dots" aria-hidden="true"><i /><i /><i /></span>규칙으로 확인한 후보를 먼저 보여드려요. AI가 후보마다 추천 이유를 쓰고 있어요{slow ? " · 모델을 준비하는 중이라 조금 더 걸릴 수 있어요" : ""}</p>
          )}
          {aiState === "failed" && (
            <p role="status" className="rec-ai-wait off">
              AI 분석을 사용할 수 없어 조건 일치 추천을 표시해요
              {result.signedOut ? <> · <Link href="/login">로그인하면 AI 추천을 받을 수 있어요</Link></> : null}
              {result.needsPass ? <> · <Link href="/pricing#brand_ai">AI 탐색권 보기</Link></> : null}
            </p>
          )}
          {result.brief.confirmedSource && (
            <p className="rec-note">
              사용자가 확인한 상품 조건 · {result.brief.confirmedSource.promptVersion} · 출처 버전 {result.brief.confirmedSource.sourceVersion.slice(0, 8)}
            </p>
          )}
          {result.incomplete && <p role="status" className="rec-note">일부 후보 자료를 불러오지 못했습니다</p>}
          <h3>등록 크리에이터</h3>
          {shownRegistered.length ? (
            <ul className="brief-registered rec-cards">
              {shownRegistered.map((r, index) => (
                <li key={r.id} className={`rec-card${r.verified ? " verified" : ""}`} style={{ animationDelay: `${index * 70}ms` }}>
                  <div className="rec-card-top">
                    <span className="rec-rank">{index + 1}</span>
                    <Link href={`/creators/${encodeURIComponent(r.id)}`} className="rec-name">
                      <strong>{r.name}</strong> <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                    {r.score != null && <span className="rec-score" title="프로필 적합도(예측이 아닙니다)">{r.score}<small>점</small></span>}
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
                  {reasonOf(r.id, r.aiReason) ? (
                    <p className="rec-ai"><Sparkles size={14} aria-hidden="true" /><span><strong>AI 추천 이유</strong> {reasonOf(r.id, r.aiReason)}</span></p>
                  ) : aiState === "pending" && r.status === "eligible" ? (
                    <p className="rec-ai shimmer" aria-hidden="true"><span /></p>
                  ) : null}
                  <details className="rec-more">
                    <summary>데이터 충족률 {r.coverage}% · 확인할 항목</summary>
                    <p>조건 점수는 협업 성과의 예측이 아닙니다. 확인할 항목: {r.missing.join(" · ")}</p>
                  </details>
                  {r.contactAvailable && r.status === "eligible" && (
                    <Link className="button outline small" href={`/dashboard/bulk-message?creator=${encodeURIComponent(r.id)}`}>일괄 발송 대상에 추가</Link>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rec-note">조건에 맞는 협업 가능 프로필을 찾지 못했습니다</p>
          )}
          {shownChannels.length ? (
            <>
              <h3>같은 주제의 공개 YouTube 채널</h3>
              <p className="rec-note">YouTube가 제공한 주제 분류와 공개 영상 제목을 기준으로 골랐어요. 공개 채널의 오디언스, 견적, 협업 가능 여부는 미확인입니다</p>
              <ul className="brief-registered rec-cards">
                {shownChannels.map((channel, index) => {
                  const reason = reasonOf(channel.channel_id);
                  const hits = result.channelHits?.[channel.channel_id] ?? [];
                  return (
                    <li key={channel.channel_id} className="rec-card" style={{ animationDelay: `${index * 70}ms` }}>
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
                      {!!hits.length && <p className="rec-hits">상품·타깃과 맞는 단어 {hits.slice(0, 4).map((word) => <b key={word}>{word}</b>)}</p>}
                      {reason ? (
                        <p className="rec-ai"><Sparkles size={14} aria-hidden="true" /><span><strong>AI 추천 이유</strong> {reason}</span></p>
                      ) : aiState === "pending" ? (
                        <p className="rec-ai shimmer" aria-hidden="true"><span /></p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="rec-note">같은 주제로 분류된 공개 채널이 없습니다</p>
          )}
          <Link className="discovery-text-link" href="/creators">전체 크리에이터 탐색</Link>
        </div>
      )}
    </div>
  );
}
