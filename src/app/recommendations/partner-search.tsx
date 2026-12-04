"use client";

import Link from "next/link";
import { useCallback, useId, useMemo, useState } from "react";
import { categories } from "@/lib/catalog";
import { noConditions, type MatchConditions } from "@/lib/match-conditions";
import { CreatorMatchList } from "./creator-match-list";
import { CampaignMatcher } from "./campaign-matcher";
import { OutreachComposer, MAX_RECIPIENTS, type Recipient } from "@/components/outreach-composer";
import { OutreachSelectionContext } from "@/components/outreach-selection";
import "./campaign-matcher.css";

const formats = ["숏폼", "제품 리뷰", "브이로그", "언박싱", "튜토리얼", "PPL", "화보", "라이브 방송"];
const budgets = [
  [0, "제한 없음"],
  [500_000, "50만 원 이상"],
  [1_000_000, "100만 원 이상"],
  [3_000_000, "300만 원 이상"],
  [5_000_000, "500만 원 이상"],
  [10_000_000, "1,000만 원 이상"],
] as const;

/**
 * One form for a whole recommendation page: the channel, the conditions every result has to satisfy, and a single
 * button that starts every section. The sections filter their lists by the conditions first; the model only
 * ranks what is left.
 */
export function PartnerSearch({
  mode,
  signedIn,
  isCreator,
  children,
}: {
  mode: "ad" | "creator";
  signedIn: boolean;
  isCreator: boolean;
  children?: React.ReactNode;
}) {
  const id = useId();
  const [url, setUrl] = useState(() => {
    try {
      return sessionStorage.getItem("adme:channel") ?? "";
    } catch {
      return "";
    }
  });
  const [conditions, setConditions] = useState<MatchConditions>(noConditions);
  const [runKey, setRunKey] = useState(0);
  const [picked, setPicked] = useState<Map<string, Recipient>>(new Map());
  const selection = useMemo(() => ({
    has: (key: string) => picked.has(key),
    toggle: (r: Recipient) => setPicked((cur) => { const n = new Map(cur); if (n.has(r.key)) n.delete(r.key); else if (n.size < MAX_RECIPIENTS) n.set(r.key, r); return n; }),
  }), [picked]);
  const remove = useCallback((key: string) => setPicked((cur) => { const n = new Map(cur); n.delete(key); return n; }), []);
  const set = <K extends keyof MatchConditions>(key: K, value: MatchConditions[K]) => setConditions((c) => ({ ...c, [key]: value }));

  if (!signedIn)
    return (
      <section className="cm-shell">
        <h2 className="cm-sub">로그인하고 내 채널에 맞는 추천 받기</h2>
        <p>내 YouTube 채널을 분석해 알맞은 곳을 추천해드려요</p>
        <Link className="button primary" href="/login?next=/recommendations/ad-partners">로그인하고 시작하기</Link>
      </section>
    );
  if (!isCreator)
    return (
      <section className="cm-shell">
        <p>이 기능은 일반 계정으로 로그인하면 사용할 수 있어요</p>
      </section>
    );

  return (
    <OutreachSelectionContext.Provider value={selection}>
      <form
        className="cm-shell cm-form"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            sessionStorage.setItem("adme:channel", url);
          } catch {
            /* optional */
          }
          setRunKey((k) => k + 1);
        }}
      >
        <label htmlFor={`${id}-url`}>YouTube 채널 주소 <small>(내 채널 또는 기준이 될 채널)</small></label>
        <input id={`${id}-url`} className="cm-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/@내채널" required minLength={3} maxLength={240} autoComplete="off" />
        <fieldset className="cm-conditions">
          <legend>추천 조건 <small>선택한 조건에 맞는 목록 안에서만 AI가 추천해요</small></legend>
          <label>분야
            <select value={conditions.category} onChange={(e) => set("category", e.target.value)}>
              <option value="">전체 분야</option>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>콘텐츠 형식
            <select value={conditions.format} onChange={(e) => set("format", e.target.value)}>
              <option value="">전체 형식</option>
              {formats.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          {mode === "ad" && (
            <label>최소 광고 예산
              <select value={conditions.minBudget} onChange={(e) => set("minBudget", Number(e.target.value))}>
                {budgets.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          )}
        </fieldset>
        <div className="cm-actions">
          <small>AI 맞춤 추천 무료 3회, 이후에는 <Link href="/pricing#campaign_match">AI 맞춤 추천권</Link>이 필요해요. 공개된 채널 정보만 사용하고 저장하지 않아요</small>
          <button className="button primary" type="submit">AI 추천 받기</button>
        </div>
      </form>
      {mode === "ad" ? (
        <>
          <CreatorMatchList kind="brands" url={url} conditions={conditions} runKey={runKey} />
          <CampaignMatcher url={url} conditions={conditions} runKey={runKey} />
        </>
      ) : (
        <>
          <CreatorMatchList kind="collabs" url={url} conditions={conditions} runKey={runKey} />
          {children}
        </>
      )}
      {picked.size > 0 && <OutreachComposer recipients={[...picked.values()]} defaultChannelUrl={url} autoDraft onRemove={remove} />}
      <p className="cm-bulk-link"><Link className="button outline" href="/dashboard/bulk-message">저장·후보로 일괄 발송하러 가기</Link></p>
    </OutreachSelectionContext.Provider>
  );
}
