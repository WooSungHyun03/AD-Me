import { z } from "zod";
import { jobsSchema } from "@/app/jobs/model";
import { safePublicText } from "./sensitive-data";
import { brandizeText, displayBrandName } from "./brand-identity";
const text = z.string().trim().max(120).default("");
const money = z.preprocess(
  (v) => (v === "" || v == null ? null : Number(v)),
  z.number().int().min(0).max(100000000).nullable(),
);
export const campaignDirectoryFilters = z
  .strictObject({
    query: text,
    category: text,
    brand: text,
    minBudget: money,
    maxBudget: money,
    open: z.boolean().default(false),
    sort: z
      .enum(["latest", "deadline", "budget_low", "budget_high"])
      .default("latest"),
  })
  .refine(
    (f) =>
      f.minBudget === null ||
      f.maxBudget === null ||
      f.minBudget <= f.maxBudget,
  );
export const brandDirectoryFilters = z.strictObject({
  query: text,
  industry: text,
  sort: z.enum(["latest", "name"]).default("latest"),
  id: z.union([z.literal(""), z.uuid()]).default(""),
});
const cursor = z.string().max(1500).nullable().default(null);
export const campaignDirectoryPage = z.strictObject({
  version: z.literal(1),
  items: jobsSchema,
  total: z.number().int().nonnegative(),
  nextCursor: cursor,
  categories: z.array(z.string()),
  brands: z.array(z.strictObject({ id: z.uuid(), name: z.string().transform(displayBrandName) })),
});
export const brandDirectoryItem = z.strictObject({
  id: z.uuid(),
  brandName: z.string().refine(safePublicText),
  industry: z.string().refine(safePublicText),
  introduction: z.string().refine(safePublicText),
  isExample: z.boolean(),
  campaignCount: z.number().int().nonnegative(),
  products: z.array(z.string().refine(safePublicText)),
  logoAvailable: z.boolean(),
}).transform((item) => ({
  ...item,
  brandName: displayBrandName(item.brandName),
  introduction: brandizeText(item.introduction),
  products: item.products.map(brandizeText),
}));
export const brandDirectoryPage = z.strictObject({
  version: z.literal(1),
  items: z.array(brandDirectoryItem).max(50),
  total: z.number().int().nonnegative(),
  nextCursor: cursor,
  industries: z.array(z.string()),
});
export function directoryParams(
  input: Record<string, string | string[] | undefined>,
) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(input)) {
    if (Array.isArray(v)) throw Error("중복 검색 조건을 확인해주세요");
    if (v !== undefined) params.set(k, v);
  }
  return params;
}
export function campaignSearchInput(params: URLSearchParams) {
  return campaignDirectoryFilters.parse({
    query: params.get("q") ?? "",
    category: params.get("category") ?? "",
    brand: params.get("brand") ?? "",
    minBudget: params.get("minBudget"),
    maxBudget: params.get("maxBudget"),
    open: params.get("open") === "1",
    sort: params.get("sort") || "latest",
  });
}
export function brandSearchInput(params: URLSearchParams) {
  return brandDirectoryFilters.parse({
    query: params.get("q") ?? "",
    industry: params.get("industry") ?? "",
    sort: params.get("sort") || "latest",
    id: params.get("id") ?? "",
  });
}
export function directoryURL(
  path: string,
  params: URLSearchParams,
  updates: Record<string, string | null> = {},
) {
  const next = new URLSearchParams(params);
  for (const [k, v] of Object.entries(updates)) {
    if (v === null || v === "") next.delete(k);
    else next.set(k, v);
  }
  return path + (next.size ? "?" + next.toString() : "");
}
