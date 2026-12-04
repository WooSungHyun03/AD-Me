import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  freeFeatures,
  testProductSchema,
  testProductTerms,
  canPurchaseTestProduct,
} from "@/lib/billing";

describe("TEST product display contract", () => {
  it("uses the baseline catalog amount, days and credit fields", () => {
    const current = readFileSync(new URL("../supabase/migrations/20261202100003_service_pricing_and_free_ai.sql", import.meta.url), "utf8");
    const seed = current.match(/insert into public\.products[^;]+?values([\s\S]+?)on conflict/)?.[1] ?? "";
    const entries = [
      ...seed.matchAll(/\('([^']+)','([^']+)',(\d+),'([^']+)',(\d+),(\d+)\)/g),
    ].map(([, sku, name, amount, role, days, credits]) =>
      testProductSchema.parse({
        sku,
        name,
        amount: Number(amount),
        role,
        days: Number(days),
        credits: Number(credits),
      }),
    );
    // creator_hot stays in the catalogue only so old orders keep resolving; it is no longer purchasable.
    expect(entries.map((product) => product.sku)).toEqual(["brand_ai","bulk_message","job_post","collab_post","creator_hot","creator_ai"]);
    expect(entries.map(({sku,amount,days,credits})=>({sku,amount,days,credits}))).toEqual([
      {sku:"brand_ai",amount:9900,days:30,credits:0},{sku:"bulk_message",amount:19000,days:30,credits:50},{sku:"job_post",amount:5000,days:30,credits:1},{sku:"collab_post",amount:2000,days:30,credits:1},{sku:"creator_hot",amount:9900,days:30,credits:0},{sku:"creator_ai",amount:4900,days:30,credits:0},
    ]);
  });
  it("renders the free beta list from the single freeFeatures source", () => {
    const pricing = readFileSync(
      new URL("../src/components/pricing-plans.tsx", import.meta.url),
      "utf8",
    );
    expect(pricing).toContain("freeFeatures.map");
    const page = readFileSync(
      new URL("../src/app/pricing/page.tsx", import.meta.url),
      "utf8",
    );
    expect(page).toContain('export const dynamic = "force-dynamic"');
    expect(freeFeatures.join(" ")).toContain("캠페인 등록");
  });
  it("offers only connected benefits with a stated free conversation allowance", () => {
    for (const sku of ["brand_pro", "agency", "ai_credits", "search_run", "job_application", "chat_pass"])
      expect(canPurchaseTestProduct(sku)).toBe(false);
    for (const sku of [
      "brand_ai",
      "bulk_message",
      "campaign_match",
      "bulk_apply",
    ])
      expect(canPurchaseTestProduct(sku)).toBe(true);
    for (const sku of ["job_post", "collab_post", "creator_ai"])
      expect(canPurchaseTestProduct(sku)).toBe(false);
    expect(canPurchaseTestProduct("creator_hot")).toBe(false);
    expect(canPurchaseTestProduct("contact_100")).toBe(false);
    expect(freeFeatures.join(" ")).toContain("채팅과 캠페인 지원은 무료");
    expect(
      testProductTerms({
        sku: "job_post",
        name: "게시권",
        amount: 5000,
        role: "brand",
        days: 30,
        credits: 1,
      }),
    ).toBe("캠페인 게시 1회 / 5,000원 · 30일");
  });
});
