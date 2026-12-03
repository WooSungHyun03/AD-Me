import { z } from "zod";

/**
 * Conditions a creator sets before an AI recommendation. Everything the AI reads satisfies them: the lists are
 * filtered first (hard match), then the model ranks only those. When nothing satisfies the exact conditions the
 * filter is widened in a fixed order (format, then budget, then field) and the answer says so, so a run always
 * has something to rank without hiding that the conditions were relaxed.
 */
export const matchConditionsSchema = z.strictObject({
  category: z.string().trim().max(40).default(""),
  minBudget: z.number().int().min(0).max(100_000_000).default(0),
  format: z.string().trim().max(40).default(""),
});
export type MatchConditions = z.infer<typeof matchConditionsSchema>;
export const noConditions: MatchConditions = { category: "", minBudget: 0, format: "" };

export type Relaxation = "none" | "format" | "budget" | "category";

/** Order in which conditions are dropped when no item matches. */
const steps: { relaxed: Relaxation; keep: (c: MatchConditions) => MatchConditions }[] = [
  { relaxed: "none", keep: (c) => c },
  { relaxed: "format", keep: (c) => ({ ...c, format: "" }) },
  { relaxed: "budget", keep: (c) => ({ ...c, format: "", minBudget: 0 }) },
  { relaxed: "category", keep: () => noConditions },
];

export function applyConditions<T>(items: readonly T[], conditions: MatchConditions, test: (item: T, c: MatchConditions) => boolean): { items: T[]; relaxed: Relaxation } {
  for (const step of steps) {
    const c = step.keep(conditions);
    const hit = items.filter((item) => test(item, c));
    if (hit.length) return { items: hit, relaxed: step.relaxed };
  }
  return { items: [], relaxed: "category" };
}

const same = (a: string, b: string) => a.replace(/\s/g, "").toLowerCase() === b.replace(/\s/g, "").toLowerCase();
const includes = (haystack: string, needle: string) => haystack.replace(/\s/g, "").toLowerCase().includes(needle.replace(/\s/g, "").toLowerCase());

export const campaignFits = (c: { category: string; format: string; budget: number }, cond: MatchConditions) =>
  (!cond.category || same(c.category, cond.category)) && (!cond.format || same(c.format, cond.format)) && c.budget >= cond.minBudget;

export const collabFits = (c: { categories: readonly string[]; format: string }, cond: MatchConditions) =>
  (!cond.category || c.categories.some((x) => same(x, cond.category))) && (!cond.format || same(c.format, cond.format));

/** A brand fits when its industry names the field or one of its open campaigns satisfies the conditions. */
export const brandFits = (b: { industry: string; campaignFits: boolean }, cond: MatchConditions) =>
  (!cond.category || includes(b.industry, cond.category) || includes(cond.category, b.industry)) && (b.campaignFits || (!cond.format && cond.minBudget === 0));

export function relaxationNote(relaxed: Relaxation, conditions: MatchConditions): string | null {
  if (relaxed === "none") return null;
  const dropped = relaxed === "format" ? "콘텐츠 형식" : relaxed === "budget" ? "콘텐츠 형식·최소 예산" : "분야·형식·최소 예산";
  return `입력한 조건(${[conditions.category, conditions.format, conditions.minBudget ? `${(conditions.minBudget / 10_000).toLocaleString("ko-KR")}만 원 이상` : ""].filter(Boolean).join(" · ") || "전체"})에 모두 맞는 항목이 없어 ${dropped} 조건을 풀어 추천했어요`;
}
