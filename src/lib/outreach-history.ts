export type SendRecord = { at: string; sent: number; failed: number; names: string[]; preview: string };
const key = (owner: string) => `adme-outreach-history:${owner}`;

export function readSendHistory(owner: string): SendRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key(owner)) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function addSendRecord(owner: string, record: SendRecord) {
  try {
    localStorage.setItem(key(owner), JSON.stringify([record, ...readSendHistory(owner)].slice(0, 20)));
    window.dispatchEvent(new Event("adme-outreach-history"));
  } catch {
    /* history is a convenience only */
  }
}
