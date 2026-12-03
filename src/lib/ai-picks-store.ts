/**
 * The last AI recommendation lists, kept in this browser so the bulk-message page can use them as recipients
 * without running the model again. Ids are the same public ids the pages already show; nothing private is stored.
 */
export type PickKind = "influencers" | "collabs" | "brands" | "campaigns";
export type StoredPick = { id: string; name: string; note?: string };

const key = (kind: PickKind) => `adme:ai-picks:${kind}`;

export function saveAiPicks(kind: PickKind, items: StoredPick[]) {
  try {
    localStorage.setItem(key(kind), JSON.stringify({ at: Date.now(), items: items.slice(0, 20) }));
  } catch {
    /* storage unavailable: the lists just are not remembered */
  }
}

export function loadAiPicks(kind: PickKind): { at: number; items: StoredPick[] } | null {
  try {
    const raw = localStorage.getItem(key(kind));
    if (!raw) return null;
    const data = JSON.parse(raw) as { at?: unknown; items?: unknown };
    if (typeof data.at !== "number" || !Array.isArray(data.items)) return null;
    const items = data.items.filter((x): x is StoredPick => !!x && typeof (x as StoredPick).id === "string" && typeof (x as StoredPick).name === "string").slice(0, 20);
    return { at: data.at, items };
  } catch {
    return null;
  }
}
