"use client";

import { useMemo, useState } from "react";
import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import { StartChatButton } from "@/components/start-chat-button";
import {
  scoreCreatorAffinity,
  type AffinityProfile,
} from "@/lib/creator-affinity";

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
}: {
  candidate: AffinityCandidate;
  fit: ReturnType<typeof scoreCreatorAffinity>;
}) {
  const [pending, setPending] = useState(false);
  const [output, setOutput] = useState("");
  const [fallback, setFallback] = useState(false);
  const [needsPass, setNeedsPass] = useState(false);
  async function requestIdea() {
    setPending(true);
    setFallback(false);
    try {
      const queued = await fetch("/api/intelligence/creator-affinity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidate: candidate.id }),
      });
      if (queued.status === 402) {
        setNeedsPass(true);
        return;
      }
      if (!queued.ok) throw new Error("unavailable");
      const { id } = (await queued.json()) as { id: string };
      for (let attempt = 0; attempt < 30; attempt++) {
        const response = await fetch(
          `/api/intelligence/creator-affinity?id=${encodeURIComponent(id)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("unavailable");
        const status = (await response.json()) as {
          status: string;
          output: { idea: string } | null;
        };
        if (status.status === "done" && status.output) {
          setOutput(status.output.idea);
          return;
        }
        if (status.status === "failed") throw new Error("unavailable");
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      throw new Error("timeout");
    } catch {
      setFallback(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <article className="affinity-card" key={candidate.id}>
      <p className="affinity-score">
        적합도 {fit.score}점 · 정보 범위 {fit.coverage}%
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
      <p>{fit.reasons.join(" · ")}</p>
      <h3>협업 아이디어</h3>
      <p>{fit.idea}</p>
      <div className="affinity-actions">
        {candidate.registered ? (
          <StartChatButton context="creator" target={candidate.id} />
        ) : (
          <span className="affinity-note">
            AD Me 미등록 공개 채널 · 채팅을 시작할 수 없어요
          </span>
        )}
        <button
          type="button"
          className="button outline"
          disabled={pending || Boolean(output)}
          onClick={() => void requestIdea()}
        >
          {pending ? "아이디어 만드는 중" : "AI 아이디어 받기"}
        </button>
      </div>
      {pending && (
        <p role="status" className="affinity-note">
          로컬 AI가 공개 태그를 바탕으로 아이디어를 작성하고 있어요
        </p>
      )}
      {output && (
        <section aria-label="AI 생성 제안">
          <h3>AI 생성 제안</h3>
          <p>{output}</p>
        </section>
      )}
      {needsPass && (
        <p role="status" className="affinity-note">
          무료 체험 3회를 모두 사용했어요 ·{" "}
          <a href="/pricing#creator_ai">AI 파트너 탐색권 보기</a>
        </p>
      )}
      {fallback && (
        <p role="status" className="affinity-note">
          AI 아이디어를 받을 수 없어 규칙 기반 제안을 표시하고 있어요
        </p>
      )}
    </article>
  );
}

// A high score built on little information must not outrank a well-supported match: weight by coverage, then favour verified channels.
const rank = ({ fit, candidate }: { fit: { score: number; coverage: number }; candidate: AffinityCandidate }) =>
  fit.score * (0.4 + (0.6 * fit.coverage) / 100) + (candidate.verified ? 6 : 0);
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
  signedIn,
  embedded = false,
}: {
  candidates: AffinityCandidate[];
  initial: AffinityProfile;
  isCreator: boolean;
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
      <p className="affinity-note">
        점수와 기본 아이디어는 규칙 기반으로 바로 표시돼요. AI 제안은 저장된 내
        프로필 태그와 공개 후보 태그만 사용하며, 결과가 오지 않으면 기본
        아이디어를 이용할 수 있어요
      </p>
      {searched && (
        <section aria-label="추천 크리에이터" className="affinity-results">
          {results.length ? (
            results.map(({ candidate, fit }) => (
              <CandidateCard
                candidate={candidate}
                fit={fit}
                key={candidate.id}
              />
            ))
          ) : (
            <p className="affinity-note">
              {low !== null || high !== null ? "구독자 수 조건에 맞는 후보가 없어요. 범위를 넓혀보세요" : "조건을 입력하면 공개 후보를 찾을 수 있어요"}
            </p>
          )}
        </section>
      )}
    </section>
  );
}
