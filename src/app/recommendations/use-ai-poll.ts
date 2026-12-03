"use client";

import { useEffect, useState } from "react";

export type AiPick = { n: number; score: number; reason: string };
export type AiPollState = { status: "idle" | "running" | "done" | "failed"; picks: AiPick[] };

const LIMIT_MS = 8 * 60_000;

/** Polls the model run until it finishes (or 8 minutes pass). Results are the model's own picks only. */
export function useAiPoll(runId: string | null): AiPollState {
  const [state, setState] = useState<AiPollState & { id: string | null }>({ status: "idle", picks: [], id: null });
  useEffect(() => {
    if (!runId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const tick = async () => {
      if (stopped) return;
      try {
        const response = await fetch(`/api/intelligence/campaign-match?id=${runId}`, { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (stopped) return;
        if (response.ok && data?.status === "done" && data.output?.matches) {
          const picks = [...(data.output.matches as AiPick[])].sort((a, b) => b.score - a.score);
          return setState({ status: "done", picks, id: runId });
        }
        if (response.ok && data?.status === "failed") return setState({ status: "failed", picks: [], id: runId });
      } catch {
        /* keep polling */
      }
      if (Date.now() - started > LIMIT_MS) return setState({ status: "failed", picks: [], id: runId });
      timer = setTimeout(tick, 4000);
    };
    timer = setTimeout(tick, 2500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [runId]);
  if (!runId) return { status: "idle", picks: [] };
  return state.id === runId ? state : { status: "running", picks: [] };
}
