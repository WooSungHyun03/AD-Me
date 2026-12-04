"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveAiPicks } from "@/lib/ai-picks-store";
import { BadgeCheck, RotateCw } from "lucide-react";
import Link from "next/link";
import { StartChatButton } from "@/components/start-chat-button";
import { PickBox } from "@/components/outreach-selection";
import {
  scoreCreatorAffinity,
  type AffinityProfile,
} from "@/lib/creator-affinity";
import {
  aiPhaseCopy,
  creatorReviewPhase,
  NON_AI_LIST_LABEL,
  splitCreatorList,
  validateCreatorAffinityOutput,
  type CreatorReview,
} from "@/lib/ai-review";

export type AffinityCandidate = AffinityProfile & {
  id: string;
  name: string;
  registered: boolean;
  verified?: boolean;
  sourceLabel?: string;
  href: string;
};

function CandidateCard({
  candidate,
  fit,
  review,
  onReview,
}: {
  candidate: AffinityCandidate;
  fit: ReturnType<typeof scoreCreatorAffinity>;
  review?: CreatorReview;
  /** Absent when the viewer cannot request AI reviews (signed out or not a creator). */
  onReview?: (retry: boolean) => void;
}) {
  const reviewed = review?.state === "done";
  const busy = review?.state === "pending";
  return (
    <article className="affinity-card" key={candidate.id}>
      <p className="affinity-score">
        {reviewed ? "AI 검토 완료 · " : "AI 미검토 · "}
        프로필 겹침 {fit.score}점(참고) · 정보 범위 {fit.coverage}%
      </p>
      <h2>
        <Link href={candidate.href}>{candidate.name}</Link>
        {candidate.verified && (
          <span className="verified-mark" title="AD Me가 확인한 크리에이터">
            <BadgeCheck size={18} aria-hidden="true" />
            <span className="sr-only">인증</span>
          </span>
        )}
      </h2>
      <div className="affinity-tags">
        <span>
          {candidate.sourceLabel ??
            (candidate.registered ? "AD Me 등록" : "공개 채널 · 미등록")}
        </span>
        {[...candidate.categories, ...candidate.vibes, ...candidate.formats]
          .slice(0, 8)
          .map((tag, index) => (
            <span key={`${tag}-${index}`}>{tag}</span>
          ))}
      </div>
      {typeof candidate.followers === "number" && <p className="affinity-subs">구독자 {subscribers(candidate.followers)}</p>}
      <p className="affinity-note">참고 근거: {fit.reasons.join(" · ")}</p>
      {review?.state === "done" && (
        <section aria-label="AI 추천 이유와 협업 제안">
          <h3>AI 추천 이유 · 협업 제안</h3>
          <p>{review.idea}</p>
        </section>
      )}
      {busy && (
        <p role="status" className="affinity-note">
          AI가 공개 태그를 바탕으로 이 후보를 검토하고 있어요
        </p>
      )}
      {review?.state === "waiting" && (
        <p role="status" className="affinity-note">
          {aiPhaseCopy.waiting.title} 요청은 대기열에 남아 있어요
        </p>
      )}
      {review?.state === "failed" && (
        <p role="status" className="affinity-note">
          {aiPhaseCopy.failed.title}
        </p>
      )}
      {review?.state === "needs_pass" && (
        <p role="status" className="affinity-note">
          AI 탐색권이 필요해요 ·{" "}
          <a href="/pricing#campaign_match">AI 맞춤 추천권 보기</a>
        </p>
      )}
      <div className="affinity-actions">
        {candidate.registered ? (
          <StartChatButton context="creator" target={candidate.id} />
        ) : (
          <span className="affinity-note">
            AD Me 미등록 공개 채널 · 채팅을 시작할 수 없어요
          </span>
        )}
        {onReview && !reviewed && review?.state !== "needs_pass" && (
          <button
            type="button"
            className="button outline"
            disabled={busy}
            onClick={() => onReview(review?.state === "failed" || review?.state === "waiting")}
          >
            {busy
              ? "AI 검토 중"
              : review?.state === "waiting"
                ? "다시 확인하기"
                : review?.state === "failed"
                  ? "AI 검토 다시 시도"
                  : "AI 검토 받기"}
          </button>
        )}
      </div>
    </article>
  );
}

// A high score built on little information must not outrank a well-supported match: weight by coverage, then favour verified channels.
const rank = ({ fit, candidate }: { fit: { score: number; coverage: number }; candidate: AffinityCandidate }) =>
  fit.score * (0.4 + (0.6 * fit.coverage) / 100) + (candidate.verified ? 6 : 0);
/** How many top prefiltered candidates the AI reviews automatically per search. */
const AUTO_REVIEW_COUNT = 3;
const presets = [
  ["전체", "", ""],
  ["1만 미만", "", "9999"],
  ["1만~10만", "10000", "100000"],
  ["10만~100만", "100000", "1000000"],
  ["100만 이상", "1000000", ""],
] as const;
const subscribers = (n: number) =>
  n >= 10000 ? `${(n / 10000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만 명` : `${n.toLocaleString("ko-KR")}명`;
const bound = (value: string) => (/^[0-9]{1,11}$/.test(value.trim()) ? Number(value.trim()) : null);

function parse(value: string) {
  return value
    .split(/[,·\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 8);
}

type OwnChannel = { channelId: string; title: string; avatar: string | null; subscribers: number | null; topics: string[]; url: string };

export function AffinityExplorer({
  candidates,
  initial,
  isCreator,
  canReview,
  signedIn,
  embedded = false,
}: {
  candidates: AffinityCandidate[];
  initial: AffinityProfile;
  isCreator: boolean;
  canReview: boolean;
  signedIn: boolean;
  embedded?: boolean;
}) {
  const [categories, setCategories] = useState(initial.categories.join(", "));
  const [vibes, setVibes] = useState(initial.vibes.join(", "));
  const [formats, setFormats] = useState(initial.formats.join(", "));
  const [minSubs, setMinSubs] = useState(""),
    [maxSubs, setMaxSubs] = useState("");
  const [ytUrl, setYtUrl] = useState("");
  const [own, setOwn] = useState<OwnChannel | null>(null);
  const [lookup, setLookup] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });
  async function analyse() {
    setLookup({ busy: true, error: "" });
    try {
      const response = await fetch("/api/youtube/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: ytUrl }),
      });
      const payload = (await response.json().catch(() => null)) as { channel?: OwnChannel; error?: { message?: string } } | null;
      if (!response.ok || !payload?.channel) {
        setLookup({ busy: false, error: payload?.error?.message ?? "채널을 분석하지 못했어요" });
        return;
      }
      setOwn(payload.channel);
      if (payload.channel.topics.length) setCategories(payload.channel.topics.join(", "));
      setSearched(true);
      setSearchNonce((value) => value + 1);
      setLookup({ busy: false, error: "" });
    } catch {
      setLookup({ busy: false, error: "네트워크 연결을 확인하고 다시 시도해주세요" });
    }
  }
  const [searched, setSearched] = useState(
    Boolean(
      initial.categories.length ||
      initial.vibes.length ||
      initial.formats.length,
    ),
  );
  const low = bound(minSubs),
    high = bound(maxSubs),
    rangeInvalid = low !== null && high !== null && low > high;
  const results = useMemo(
    () =>
      candidates
        .filter((candidate) => candidate.id !== own?.channelId)
        // With a subscriber bound set, channels whose count is unknown are left out.
        .filter((candidate) => {
          if (low === null && high === null) return true;
          if (rangeInvalid || typeof candidate.followers !== "number") return false;
          return (low === null || candidate.followers >= low) && (high === null || candidate.followers <= high);
        })
        .map((candidate) => ({
          candidate,
          fit: scoreCreatorAffinity(
            {
              categories: parse(categories),
              vibes: parse(vibes),
              formats: parse(formats),
              followers: own?.subscribers ?? initial.followers ?? null,
            },
            candidate,
          ),
        }))
        .sort((a, b) => rank(b) - rank(a))
        .slice(0, 12),
    [candidates, categories, vibes, formats, low, high, rangeInvalid, own, initial.followers],
  );
  // AI review: every search sends the top prefiltered candidates to the local AI worker.
  // The rules above only prefilter (subscriber range, candidate pool) and supply evidence.
  const [reviews, setReviews] = useState<Record<string, CreatorReview>>({});
  const reviewsRef = useRef(reviews);
  const resultsRef = useRef(results);
  const alive = useRef(true);
  const [searchNonce, setSearchNonce] = useState(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    resultsRef.current = results;
  }, [results]);
  const setReview = useCallback((id: string, review: CreatorReview) => {
    reviewsRef.current = { ...reviewsRef.current, [id]: review };
    if (alive.current) setReviews(reviewsRef.current);
  }, [setReviews]);
  const runReview = useCallback(
    async (id: string, resumeJobId?: string) => {
      setReview(id, { state: "pending", jobId: resumeJobId });
      try {
        let jobId = resumeJobId;
        if (!jobId) {
          const queued = await fetch("/api/intelligence/creator-affinity", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ candidate: id, requester: { categories: parse(categories), vibes: parse(vibes), formats: parse(formats) } }),
          });
          if (queued.status === 402) return setReview(id, { state: "needs_pass" });
          if (!queued.ok) return setReview(id, { state: "failed" });
          jobId = ((await queued.json()) as { id: string }).id;
          setReview(id, { state: "pending", jobId });
        }
        // The status endpoint allows 60 polls/minute per account, shared by all candidates.
        for (let attempt = 0; attempt < 60 && alive.current; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 2000 : 4000));
          const response = await fetch(`/api/intelligence/creator-affinity?id=${encodeURIComponent(jobId)}`, { cache: "no-store" });
          if (!response.ok) return setReview(id, { state: "failed" });
          const status = (await response.json()) as { status: string; output: unknown };
          if (status.status === "failed") return setReview(id, { state: "failed" });
          if (status.status === "done") {
            const output = validateCreatorAffinityOutput(status.output);
            return setReview(id, output ? { state: "done", jobId, idea: output.idea } : { state: "failed" });
          }
        }
        // Still queued/running after the wait budget: the job stays queued; the user can check again.
        if (alive.current) setReview(id, { state: "waiting", jobId });
      } catch {
        setReview(id, { state: "failed" });
      }
    },
    [setReview],
  );
  const reviewCandidate = useCallback(
    (id: string, retry: boolean) => {
      const current = reviewsRef.current[id];
      void runReview(id, retry && current?.state === "waiting" ? current.jobId : undefined);
    },
    [runReview],
  );
  const autoIds = useMemo(() => results.slice(0, AUTO_REVIEW_COUNT).map(({ candidate }) => candidate.id), [results]);
  useEffect(() => {
    // Runs on each search (submit, preset, channel analysis) and once for a prefilled profile.
    if (!searched || rangeInvalid || !canReview) return;
    for (const { candidate } of resultsRef.current.slice(0, AUTO_REVIEW_COUNT)) {
      const state = reviewsRef.current[candidate.id]?.state;
      if (state === "pending" || state === "done" || state === "needs_pass") continue;
      void runReview(candidate.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchNonce]);
  const split = useMemo(
    () => splitCreatorList(results.map(({ candidate }) => candidate), reviews),
    [results, reviews],
  );
  useEffect(() => {
    if (!split.recommended.length) return;
    saveAiPicks("influencers", split.recommended.map((c) => ({ id: c.id, name: c.name, note: c.registered ? "등록 크리에이터" : "YouTube 채널" })));
  }, [split.recommended]);
  const phase = creatorReviewPhase(autoIds, reviews);
  const fitOf = useMemo(() => new Map(results.map(({ candidate, fit }) => [candidate.id, fit])), [results]);
  function retryAll() {
    for (const id of autoIds) {
      const review = reviewsRef.current[id];
      if (review?.state === "waiting") void runReview(id, review.jobId);
      else if (review?.state === "failed") void runReview(id);
    }
  }
  if (!isCreator)
    return (
      <section className="affinity-shell">
        <section className="affinity-hero">
          <p className="figma-eyebrow">CREATOR TO CREATOR</p>
          <h1>나와 잘 맞는 크리에이터</h1>
          <p>
            {signedIn
              ? "이 탐색 기능은 크리에이터 계정에서 사용할 수 있어요. 공개된 크리에이터 프로필은 누구나 둘러볼 수 있어요"
              : "크리에이터 계정으로 로그인하면 공개된 등록 프로필과 공개 YouTube 채널을 살펴볼 수 있어요"}
          </p>
          <Link
            className="button primary"
            href={signedIn ? "/creators" : "/login"}
          >
            {signedIn ? "공개 크리에이터 둘러보기" : "크리에이터로 로그인하기"}
          </Link>
        </section>
      </section>
    );
  return (
    <section className="affinity-shell">
      <section className={embedded ? "affinity-hero affinity-hero--embedded" : "affinity-hero"}>
        {embedded ? <h2>나와 잘 맞는 크리에이터</h2> : <h1>나와 잘 맞는 크리에이터</h1>}
        <p>
          공개된 분야·분위기·형식 정보를 바탕으로 함께할 크리에이터를 찾고, 협업
          아이디어를 살펴보세요
        </p>
      </section>
      <form
        className="affinity-form"
        onSubmit={(event) => {
          event.preventDefault();
          setSearched(true);
          setSearchNonce((value) => value + 1);
        }}
      >
        <fieldset className="affinity-channel">
          <legend>내 YouTube 채널로 찾기</legend>
          <p className="affinity-note">채널 주소를 입력하면 분야와 구독자 규모를 읽어 잘 맞는 크리에이터를 찾아드려요</p>
          <div className="affinity-channel-row">
            <input
              type="text"
              inputMode="url"
              aria-label="내 YouTube 채널 주소"
              value={ytUrl}
              maxLength={240}
              onChange={(event) => setYtUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (ytUrl.trim() && !lookup.busy) void analyse();
                }
              }}
              placeholder="https://www.youtube.com/@내채널"
            />
            <button type="button" className="button primary" disabled={lookup.busy || !ytUrl.trim()} onClick={() => void analyse()}>
              {lookup.busy ? "분석하는 중" : "채널 분석하기"}
            </button>
          </div>
          {lookup.error && <p role="alert" className="affinity-note affinity-error">{lookup.error}</p>}
          {own && (
            <p role="status" className="affinity-own">
              <strong>{own.title}</strong>
              <span>{typeof own.subscribers === "number" ? `구독자 ${subscribers(own.subscribers)}` : "구독자 수 비공개"}</span>
              <span>{own.topics.length ? `분야 ${own.topics.join("·")}` : "분야를 확인하지 못해 아래에서 직접 입력해주세요"}</span>
            </p>
          )}
        </fieldset>
        <label>
          분야
          <input
            value={categories}
            onChange={(event) => setCategories(event.target.value)}
            placeholder="뷰티, 라이프스타일"
          />
        </label>
        <label>
          분위기
          <input
            value={vibes}
            onChange={(event) => setVibes(event.target.value)}
            placeholder="차분한, 유쾌한"
          />
        </label>
        <label>
          콘텐츠 형식
          <input
            value={formats}
            onChange={(event) => setFormats(event.target.value)}
            placeholder="브이로그, 숏폼"
          />
        </label>
        <fieldset className="affinity-range">
          <legend>구독자 수</legend>
          <div className="affinity-presets">
            {presets.map(([label, min, max]) => (
              <button
                type="button"
                key={label}
                aria-pressed={minSubs === min && maxSubs === max}
                onClick={() => {
                  setMinSubs(min);
                  setMaxSubs(max);
                  setSearched(true);
                  setSearchNonce((value) => value + 1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="affinity-range-inputs">
            <label>
              최소 구독자
              <input inputMode="numeric" value={minSubs} onChange={(event) => setMinSubs(event.target.value.replace(/[^0-9]/g, ""))} placeholder="예: 10000" />
            </label>
            <label>
              최대 구독자
              <input inputMode="numeric" value={maxSubs} onChange={(event) => setMaxSubs(event.target.value.replace(/[^0-9]/g, ""))} placeholder="예: 100000" />
            </label>
          </div>
          {rangeInvalid && <p role="alert" className="affinity-note">최소 구독자가 최대보다 클 수 없어요</p>}
          {(low !== null || high !== null) && !rangeInvalid && (
            <p className="affinity-note">구독자 수가 공개되지 않은 크리에이터는 이 조건에서 제외돼요</p>
          )}
        </fieldset>
        <button className="button primary" type="submit">
          잘 맞는 크리에이터 찾기
        </button>
      </form>
      {canReview ? (
        <p className="affinity-note">
          검색하면 AI가 입력하거나 저장된 내 분야·분위기·형식 태그와 공개 후보 태그를 바탕으로 후보를 검토해요.
          검토가 끝난 후보만 &lsquo;AI 추천&rsquo;으로 표시되고, 구독자 범위 같은 조건은 후보를 거르는 데만 쓰여요.
          겹침 점수는 AI에 전달되는 참고 근거일 뿐 순위를 정하지 않아요
        </p>
      ) : (
        <p className="affinity-note">
          공개 정보로 겹치는 후보를 보여드려요. AI 검토는{" "}
          <>
            <Link href={`/login?next=${encodeURIComponent("/recommendations/ad-partners")}`}>로그인</Link>
            하면 받을 수 있어요
          </>
        </p>
      )}
      {searched && (
        <section aria-label="추천 크리에이터" className="affinity-results">
          {!results.length ? (
            <p className="affinity-note">
              {low !== null || high !== null ? "구독자 수 조건에 맞는 후보가 없어요. 범위를 넓혀보세요" : "조건을 입력하면 공개 후보를 찾을 수 있어요"}
            </p>
          ) : (
            <>
              {phase === "pending" && (
                <p role="status" className="affinity-note">
                  {aiPhaseCopy.pending.title}. {aiPhaseCopy.pending.detail}
                </p>
              )}
              {(phase === "waiting" || phase === "failed") && (
                <div role="status" className="affinity-note affinity-ai-state">
                  <span>
                    <strong>{aiPhaseCopy[phase].title}</strong> · {aiPhaseCopy[phase].detail}
                  </span>
                  <button type="button" className="button outline" onClick={retryAll}>
                    <RotateCw size={14} aria-hidden="true" /> {phase === "waiting" ? "다시 확인하기" : "다시 시도"}
                  </button>
                </div>
              )}
              {phase === "needs_pass" && (
                <p role="status" className="affinity-note">
                  <strong>{aiPhaseCopy.needs_pass.title}</strong> · <a href="/pricing#campaign_match">AI 맞춤 추천권 보기</a>
                </p>
              )}
              {!!split.recommended.length && (
                <>
                  <h2 className="affinity-section">AI가 검토한 추천 후보</h2>
                  {split.recommended.map((candidate) => (
                    <div key={candidate.id}>
                      <PickBox recipient={{ key: `creator:${candidate.id}`, kind: "creator", id: candidate.id, name: candidate.name, blocked: candidate.registered ? undefined : "등록 전 채널이라 메시지를 보낼 수 없어요" }} />
                      <CandidateCard
                        candidate={candidate}
                        fit={fitOf.get(candidate.id)!}
                        review={reviews[candidate.id]}
                        onReview={canReview ? (retry) => reviewCandidate(candidate.id, retry) : undefined}
                      />
                    </div>
                  ))}
                </>
              )}
              {!!split.others.length && (
                <>
                  <h2 className="affinity-section">{NON_AI_LIST_LABEL}</h2>
                  <p className="affinity-note">{canReview ? "아직 AI가 검토하지 않은 후보예요. 순서는 추천이 아니며, 후보마다 AI 검토를 받을 수 있어요" : "프로필 겹침 기준의 후보예요. 순서는 추천이 아니에요"}</p>
                  {split.others.map((candidate) => (
                    <CandidateCard
                      candidate={candidate}
                      fit={fitOf.get(candidate.id)!}
                      review={reviews[candidate.id]}
                      onReview={canReview ? (retry) => reviewCandidate(candidate.id, retry) : undefined}
                      key={candidate.id}
                    />
                  ))}
                </>
              )}
            </>
          )}
        </section>
      )}
    </section>
  );
}
