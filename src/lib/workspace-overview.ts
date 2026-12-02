// Pure helpers for the role overviews. Everything is derived from rows the viewer can already read;
// nothing here estimates reach, revenue or any other figure.
export type WorkRole = "brand" | "creator";
export type WorkProposal = {
  kind: string;
  status: string;
  brand_id: string;
  creator_user_id: string;
};

/** What the viewer must do next on a proposal, or null when the ball is in the other court. */
export function awaitingAction(p: WorkProposal, role: WorkRole): string | null {
  const responder = p.kind === "application" ? "brand" : "creator";
  if (p.status === "pending" && role === responder)
    return p.kind === "application" ? "지원에 응답" : "제안에 응답";
  if (role === "brand" && p.status === "submitted") return "결과물 검토";
  if (role === "creator" && p.status === "accepted") return "결과물 제출";
  if (role === "creator" && p.status === "revision_requested") return "수정본 제출";
  return null;
}

export function summarizeWork(rows: WorkProposal[], role: WorkRole) {
  return {
    needAction: rows.filter((p) => awaitingAction(p, role) !== null).length,
    unanswered: rows.filter(
      (p) => p.status === "pending" && awaitingAction(p, role) !== null,
    ).length,
    invitations: rows.filter(
      (p) => p.kind === "proposal" && p.status === "pending" && role === "creator",
    ).length,
    active: rows.filter((p) =>
      ["accepted", "submitted", "revision_requested"].includes(p.status),
    ).length,
    completed: rows.filter((p) => p.status === "completed").length,
  };
}

export function statusCounts(rows: { status: string }[]) {
  const out: Record<string, number> = {};
  for (const r of rows) out[r.status] = (out[r.status] ?? 0) + 1;
  return out;
}

export function completeness(steps: { done: boolean }[]) {
  const total = steps.length;
  const done = steps.filter((s) => s.done).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 100 };
}

/** Collapse repeated identical passes (same sku and expiry day) into one row with a count. */
export function groupPasses<
  T extends { sku: string; expires_at: string; credits?: number | null },
>(rows: T[]) {
  const map = new Map<
    string,
    { sku: string; expires_at: string; credits: number; count: number }
  >();
  for (const r of rows) {
    const key = `${r.sku}|${r.expires_at.slice(0, 10)}`;
    const cur = map.get(key);
    if (cur) {
      cur.count += 1;
      cur.credits += r.credits ?? 0;
    } else
      map.set(key, {
        sku: r.sku,
        expires_at: r.expires_at,
        credits: r.credits ?? 0,
        count: 1,
      });
  }
  return [...map.values()].sort((a, b) => a.expires_at.localeCompare(b.expires_at));
}

/** Pending orders older than a day will not complete; the billing page folds them away. */
export function splitOrders<T extends { status: string; created_at: string }>(
  rows: T[],
  now = Date.now(),
) {
  const stale = (o: T) =>
    o.status === "pending" && now - Date.parse(o.created_at) > 86_400_000;
  return { main: rows.filter((o) => !stale(o)), stale: rows.filter(stale) };
}

/** Case-insensitive text match used by the list filters. */
export const matches = (text: string, q: string) =>
  !q.trim() || text.toLowerCase().includes(q.trim().toLowerCase());
