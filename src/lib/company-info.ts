import { z } from "zod";

export const companySizes = ["1~10명", "11~50명", "51~200명", "201~1000명", "1000명 이상"] as const;
const line = z.string().trim().min(2).max(80);
export const companyDetailsSchema = z.strictObject({
  tagline: line.optional(),
  location: line.optional(),
  founded: z.number().int().min(1900).max(2100).optional(),
  size: z.enum(companySizes).optional(),
  website: z
    .string()
    .trim()
    .max(200)
    .regex(/^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9._~:/?#@!$&()*+,;=%-]*)?$/)
    .optional(),
  values: z.array(line).max(5).optional(),
  wanted: z.array(line).max(5).optional(),
  benefits: z.array(line).max(5).optional(),
});
export type CompanyDetails = z.infer<typeof companyDetailsSchema>;

const lines = (value: unknown) =>
  String(value ?? "").split(/\r?\n/).map((row) => row.trim().replace(/^[-•·*]\s*/, "")).filter(Boolean);
// Reads the company form (one list entry per line) and drops empty fields.
export function companyFromForm(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ["tagline", "location", "size", "website"] as const) {
    const value = String(form.get(key) ?? "").trim();
    if (value) out[key] = value;
  }
  const founded = Number(form.get("founded"));
  if (Number.isInteger(founded) && founded > 0) out.founded = founded;
  for (const key of ["values", "wanted", "benefits"] as const) {
    const rows = lines(form.get(key));
    if (rows.length) out[key] = rows;
  }
  return out;
}
