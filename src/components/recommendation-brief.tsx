"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { recommendCreators } from "@/app/recommend-creators";
import { publicTopicOptions } from "@/lib/public-youtube-topics";
import { YoutubeImage } from "./youtube-image";
import { formats } from "@/lib/catalog";
import { applyRecommendationAiOrder, validateRecommendationAiResult, type RecommendationAiResult } from "@/lib/brand-recommendation-ai";

export function RecommendationBrief({
  initial,
  condition,
}: {
  initial?: Partial<{
    product: string;
    audience: string;
    category: string;
    budget: string;
    preference: string;
    format: string;
  }>;
  condition?: { id: string; revision: number; sourceVersion: string };
} = {}) {
  const [result, action, pending] = useActionState(recommendCreators, {});
  const [brief, setBrief] = useState({
    product: "",
    audience: "",
    category: "",
    budget: "",
    preference: "",
    format: "",
    ...initial,
  });
  const [confirmed, setConfirmed] = useState(condition);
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
    if (!result.aiJobId) return;
    let stopped = false;
    void (async () => {
      try {
        for (let attempt = 0; attempt < 35 && !stopped; attempt++) {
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
          await new Promise((resolve) => setTimeout(resolve, 1200));
        }
        if (!stopped) setAiResultState({ jobId: result.aiJobId!, status: "failed", result: null });
      } catch {
        if (!stopped) setAiResultState({ jobId: result.aiJobId!, status: "failed", result: null });
      }
    })();
    return () => { stopped = true; };
  }, [result.aiJobId, result.aiUnavailable, result.signedOut, candidateIds]);
  useEffect(() => {
    // The streamed home content can arrive after the browser's initial fragment
    // scroll. Honor only the two explicit recommendation destinations on mount.
    if (["#recommendation", "#recommend"].includes(window.location.hash))
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({
        block: "start",
        behavior: "auto",
      });
  }, []);
  function update(
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) {
    const { name, value } = event.currentTarget;
    setBrief((current) => ({ ...current, [name]: value }));
    if (name !== "budget") setConfirmed(undefined);
  }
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
            <input
              type="hidden"
              name="conditionRequestId"
              value={confirmed.id}
            />
            <input
              type="hidden"
              name="conditionRevision"
              value={confirmed.revision}
            />
            <input
              type="hidden"
              name="conditionSourceVersion"
              value={confirmed.sourceVersion}
            />
            <p className="notice brief-wide">
              직접 확인한 상품 조건입니다. 아래 추천 실행 전까지
              검색·공개·이용권 차감은 발생하지 않습니다
            </p>
          </>
        )}
        <label className="field">
          상품명·설명
          <input
            name="product"
            value={brief.product}
            onChange={update}
            required
            minLength={2}
            maxLength={120}
            placeholder="예: 저당 단백질 스낵"
          />
        </label>
        <label className="field">
          타깃 고객
          <input
            name="audience"
            value={brief.audience}
            onChange={update}
            required
            minLength={2}
            maxLength={160}
            placeholder="예: 운동을 즐기는 20~30대"
          />
        </label>
        <label className="field">
          광고 분야
          <select
            name="category"
            value={brief.category}
            onChange={update}
            required
          >
            <option value="" disabled>
              분야 선택
            </option>
            {Object.keys(publicTopicOptions).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="field">
          광고 예산 (원)
          <input
            name="budget"
            value={brief.budget}
            onChange={update}
            required
            type="number"
            min={10000}
            max={100000000}
            inputMode="numeric"
            placeholder="1000000"
          />
        </label>
        <label className="field brief-wide">
          선호 태그 (선택)
          <input
            name="preference"
            value={brief.preference}
            onChange={update}
            maxLength={120}
            placeholder="예: 자연스러움, 전문적"
          />
        </label>
        <label className="field brief-wide">
          콘텐츠 형식 (선택)
          <select name="format" value={brief.format} onChange={update}>
            <option value="">형식 지정 안 함</option>
            {formats.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="field">
          분야 조건
          <select name="categoryPolicy" defaultValue="hard">
            <option value="hard">일치 필수</option>
            <option value="soft">선호 조건</option>
          </select>
        </label>
        <label className="field">
          예산 조건
          <select name="budgetPolicy" defaultValue="hard">
            <option value="hard">예산 이내 필수</option>
            <option value="soft">선호 조건</option>
          </select>
        </label>
        <label className="field brief-wide">
          필수 조건 미확인 후보
          <select name="unknownPolicy" defaultValue="exclude">
            <option value="exclude">제외</option>
            <option value="hold">확인 필요로 표시</option>
          </select>
        </label>
        <button
          type="submit"
          className="button primary brief-wide"
          disabled={pending}
        >
          <Search size={18} aria-hidden="true" />{" "}
          {pending ? "후보 확인 중…" : "조건에 맞는 유튜버 찾기"}
        </button>
      </form>
      {result.error && (
        <p className="notice" role="alert">
          {result.error}
        </p>
      )}
      {result.brief && (
        <div className="brief-results" aria-live="polite">
          <h2>{result.brief.product} 협업 후보</h2>
          <p className="badge">{aiState === "done" ? "AI 추천" : "조건 일치 추천"}</p>
          {aiState === "pending" && <p role="status">규칙으로 확인된 후보를 먼저 보여드리며 AI가 순서를 정리하고 있어요</p>}
          {aiState === "failed" && <p role="status">AI 추천을 사용할 수 없어 조건 일치 추천을 표시해요{result.signedOut ? <> · <Link href="/login">로그인하면 AI 추천을 요청할 수 있어요</Link></> : result.needsPass ? <> · 무료 체험 3회를 모두 사용했어요 <Link href="/pricing#brand_ai">AI 크리에이터 탐색권 보기</Link></> : ""}</p>}
          <p>
            {result.brief.category} · 최대{" "}
            {result.brief.budget.toLocaleString("ko-KR")}원 · 타깃{" "}
            {result.brief.audience}
            {result.brief.format ? ` · ${result.brief.format}` : ""}
          </p>
          {result.brief.confirmedSource && (
            <p>
              사용자가 확인한 상품 조건 ·{" "}
              {result.brief.confirmedSource.promptVersion} · 출처 버전{" "}
              {result.brief.confirmedSource.sourceVersion.slice(0, 8)}
            </p>
          )}
          {result.incomplete && (
            <p role="status">일부 후보 자료를 불러오지 못했습니다</p>
          )}
          <h3>등록 크리에이터</h3>
          {result.registered?.length ? (
            <ul className="brief-registered">
              {[...(aiRanking ? applyRecommendationAiOrder(result.registered.filter((r) => r.status === "eligible"), aiRanking) : result.registered.filter((r) => r.status === "eligible")), ...result.registered.filter((r) => r.status !== "eligible")].map((r) => (
                <li key={r.id}>
                  <Link href={`/creators/${encodeURIComponent(r.id)}`}>
                    <strong>{r.name}</strong>{" "}
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                  <div className="tags">
                    <span className="badge">{r.verified ? "채널 소유권 인증" : "AD Me 등록 프로필 · 채널 인증 미확인"}</span>
                    <span className="badge">{r.contactAvailable ? "AD Me 협업 연락 가능" : "연락 가능 여부 확인 필요"}</span>
                  </div>
                  <p>
                    {r.status === "hold"
                      ? "필수 조건 확인 필요 · "
                      : "입력 조건 통과 · "}
                    {r.reasons.join(" · ")}
                    {r.score != null ? ` · 프로필 적합도 ${r.score}점` : ""}
                  </p>
                  {r.aiReason && <p><strong>AI 추천 이유 · 순위 {(aiRanking?.items.findIndex((item) => item.id === r.id) ?? -1) + 1}</strong> · {r.aiReason}</p>}
                  <p>
                    데이터 충족률 {r.coverage}% · 조건 점수는 협업 성과의 예측이
                    아닙니다
                  </p>
                  <p>확인할 항목 {r.missing.join(" · ")}</p>
                  {r.contactAvailable && r.status === "eligible" && <Link className="button outline small" href={`/dashboard/bulk-message?creator=${encodeURIComponent(r.id)}`}>일괄 발송 대상에 추가 ↗</Link>}
                </li>
              ))}
            </ul>
          ) : (
            <p>분야와 예산이 확인된 협업 가능 프로필을 찾지 못했습니다</p>
          )}
          {result.channels?.length ? (
            <>
              <h3>같은 주제의 공개 YouTube 채널</h3>
              <p>
                YouTube가 제공한 주제 분류 기준입니다. 공개 채널의 오디언스,
                견적, 협업 가능 여부는 미확인입니다
              </p>
              <ul className="brief-registered">
                {(aiRanking ? applyRecommendationAiOrder(result.channels, aiRanking) : result.channels).map((channel) => (
                  <li key={channel.channel_id}>
                    <Link href={`/creators/youtube/${channel.channel_id}`}>
                      <YoutubeImage
                        src={channel.metadata?.avatar}
                        kind="avatar"
                      />
                      <span>
                        <span className="badge">공개 채널 · AD Me 미등록</span>
                        <br />
                        <strong>{channel.title}</strong>
                        <br />
                        {channel.subscriber_count == null
                          ? "구독자 정보 없음"
                          : `구독자 ${channel.subscriber_count.toLocaleString("ko-KR")}명`}
                      </span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                    {aiRanking && <p><strong>AI 추천 이유 · 순위 {aiRanking.items.findIndex((item) => item.id === channel.channel_id) + 1}</strong> · {aiRanking.items.find((item) => item.id === channel.channel_id)?.reason}</p>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>같은 주제로 분류된 공개 채널이 없습니다</p>
          )}
          <Link className="discovery-text-link" href="/creators">
            전체 크리에이터 탐색
          </Link>
        </div>
      )}
    </div>
  );
}
