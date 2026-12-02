import { z } from "zod";

// Job-listing style sections shared by collaboration calls and campaigns.
export const detailListKeys = ["requirements", "preferred", "process", "deliverables", "benefits"] as const;
export const detailTextKeys = ["intro", "schedule", "apply"] as const;
export const detailLabels = {
  intro: "상세 소개",
  requirements: "지원 자격",
  preferred: "우대 사항",
  process: "진행 방식",
  deliverables: "산출물",
  benefits: "혜택·조건",
  schedule: "일정",
  apply: "지원 방법",
} as const;
const item = z.string().trim().min(2).max(160);
const text = z.string().trim().max(1500);
export const postingDetailsSchema = z.strictObject({
  intro: text.optional(),
  schedule: text.optional(),
  apply: text.optional(),
  headcount: z.number().int().min(1).max(100).optional(),
  requirements: z.array(item).max(8).optional(),
  preferred: z.array(item).max(8).optional(),
  process: z.array(item).max(8).optional(),
  deliverables: z.array(item).max(8).optional(),
  benefits: z.array(item).max(8).optional(),
});
export type PostingDetails = z.infer<typeof postingDetailsSchema>;

const lines = (value: unknown) =>
  String(value ?? "").split(/\r?\n/).map((line) => line.trim().replace(/^[-•·*]\s*/, "")).filter(Boolean);
// Reads `detail_<key>` fields (one list entry per line) and drops empty ones.
export function detailsFromForm(form: FormData): PostingDetails {
  const out: Record<string, unknown> = {};
  for (const key of detailListKeys) {
    const rows = lines(form.get(`detail_${key}`));
    if (rows.length) out[key] = rows;
  }
  for (const key of detailTextKeys) {
    const value = String(form.get(`detail_${key}`) ?? "").trim();
    if (value) out[key] = value;
  }
  const count = Number(form.get("detail_headcount"));
  if (Number.isInteger(count) && count > 0) out.headcount = count;
  return out as PostingDetails;
}
export const detailText = (rows?: string[]) => (rows ?? []).join("\n");
export const hasDetails = (details?: PostingDetails | null) => Boolean(details && Object.keys(details).length);

export type PostingSection = { title: string; body?: string; items?: string[] };
// Sections in reading order for display.
export function detailSections(details?: PostingDetails | null): PostingSection[] {
  if (!details) return [];
  const out: PostingSection[] = [];
  if (details.intro) out.push({ title: detailLabels.intro, body: details.intro });
  if (details.requirements?.length) out.push({ title: detailLabels.requirements, items: details.requirements });
  if (details.preferred?.length) out.push({ title: detailLabels.preferred, items: details.preferred });
  if (details.process?.length) out.push({ title: detailLabels.process, items: details.process });
  if (details.deliverables?.length) out.push({ title: detailLabels.deliverables, items: details.deliverables });
  if (details.benefits?.length) out.push({ title: detailLabels.benefits, items: details.benefits });
  if (details.schedule) out.push({ title: detailLabels.schedule, body: details.schedule });
  if (details.apply) out.push({ title: detailLabels.apply, body: details.apply });
  return out;
}
