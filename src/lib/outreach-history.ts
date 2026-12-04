export type SendRecord = { at: string; sent: number; failed: number; names: string[]; preview: string };
const KEY = "adme-outreach-history";

export function readSendHistory(): SendRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function addSendRecord(record: SendRecord) {
  try {
    localStorage.setItem(KEY, JSON.stringify([record, ...readSendHistory()].slice(0, 20)));
    window.dispatchEvent(new Event("adme-outreach-history"));
  } catch {
    /* history is a convenience only */
  }
}
