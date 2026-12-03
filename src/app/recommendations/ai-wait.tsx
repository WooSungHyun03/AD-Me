"use client";

import { useEffect, useState } from "react";
import "./ai-wait.css";

export type AiPhase = "lookup" | "analyze";

const steps = ["채널 정보 확인", "후보 추리기", "AI가 후보별 적합도 평가", "추천 이유 정리"];

/** Waiting screen for the local-model run: live stepper, elapsed time, and skeleton rows where results will appear. */
export function AiWait({ phase, count, label }: { phase: AiPhase; count?: number; label: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  // The model call itself has no real progress, so the last step only completes when the result arrives.
  const active = phase === "lookup" ? 0 : seconds < 4 ? 1 : 2;
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return (
    <div className="aiw" role="status" aria-live="polite" aria-busy="true">
      <div className="aiw-head">
        <span className="aiw-orb" aria-hidden="true"><i /><i /><i /></span>
        <div>
          <strong>{label}</strong>
          <small>{phase === "lookup" ? "채널과 후보를 준비하고 있어요" : `후보 ${count ?? ""}개를 AI가 읽고 있어요 · 보통 1~3분 걸려요`}</small>
        </div>
        <time className="aiw-time" aria-label="경과 시간">{mm}:{ss}</time>
      </div>
      <div className="aiw-bar" aria-hidden="true"><span /></div>
      <ol className="aiw-steps">
        {steps.map((step, i) => (
          <li key={step} className={i < active ? "is-done" : i === active ? "is-active" : undefined}>
            <b aria-hidden="true">{i < active ? "✓" : i + 1}</b>
            {step}
          </li>
        ))}
      </ol>
      {seconds > 90 && <p className="aiw-note">지금 서버가 다른 작업으로 바빠 조금 더 걸리고 있어요. 이 화면을 열어두면 끝나는 대로 자동으로 보여드려요</p>}
      <div className="aiw-skel" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i}><span /><span /><span /></div>
        ))}
      </div>
    </div>
  );
}
