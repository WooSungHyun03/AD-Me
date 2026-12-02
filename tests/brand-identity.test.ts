import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  brandIdentities, brandLogoPath, brandWordmarkPath, brandizeDeep, brandizeText, directoryQuery, displayBrandName, legacyBrandName, legacyQuery,
} from "@/lib/brand-identity";
import { jobsSchema } from "@/app/jobs/model";
import { brandDirectoryPage } from "@/lib/marketplace-directory";

describe("brand identity mapping", () => {
  it("has 20 unique companies whose names never contain another stored name", () => {
    expect(brandIdentities).toHaveLength(20);
    expect(new Set(brandIdentities.map((b) => b.name)).size).toBe(20);
    expect(new Set(brandIdentities.map((b) => b.slug)).size).toBe(20);
    for (const b of brandIdentities) for (const o of brandIdentities) expect(b.name.includes(o.legacy)).toBe(false);
  });
  it("ships a logo file for every company", () => {
    for (const b of brandIdentities)
      for (const file of [`${b.slug}.svg`, `${b.slug}-wordmark.svg`]) {
        expect(existsSync(`public/brand-logos/${file}`)).toBe(true);
        expect(statSync(`public/brand-logos/${file}`).size).toBeLessThan(30_000);
      }
    expect(brandWordmarkPath("노트플랜")).toBe("/brand-logos/studyon-wordmark.svg");
    expect(brandWordmarkPath("남의 회사")).toBeNull();
  });
  it("gives every company a Korean legal name containing its name and an English name", () => {
    for (const b of brandIdentities) {
      expect(b.legalName).toMatch(/^(주식회사 |㈜|농업회사법인 ㈜)|㈜$/);
      expect(b.legalName.replace(/주식회사 |농업회사법인 /g, "").replace("㈜", "")).toContain(b.name.slice(0, 3));
      expect(b.english).toMatch(/^[A-Za-z0-9][A-Za-z0-9 .,]+$/);
    }
    expect(brandIdentities.find((b) => b.slug === "pedallink")?.name).toBe("페달링크모빌리티");
  });
  it("maps old names to new ones and leaves new or unknown names alone", () => {
    expect(displayBrandName("노트플랜")).toBe("스터디온");
    expect(displayBrandName("스터디온")).toBe("스터디온");
    expect(displayBrandName("가상 검증 브랜드")).toBe("가상 검증 브랜드");
    expect(brandLogoPath("노트플랜")).toBe("/brand-logos/studyon.svg");
    expect(brandLogoPath("스터디온")).toBe("/brand-logos/studyon.svg");
    expect(brandLogoPath("남의 회사")).toBeNull();
    expect(legacyBrandName("스터디온")).toBe("노트플랜");
  });
  it("replaces names inside free text and is idempotent", () => {
    const text = "노트플랜 신제품 체험단 - 오늘의 팬 프라이팬과 모브 스킨 스튜디오 세럼";
    const out = brandizeText(text);
    expect(out).toBe("스터디온 신제품 체험단 - 도담키친웨어 프라이팬과 다온코스메틱 세럼");
    expect(brandizeText(out)).toBe(out);
    expect(brandizeDeep({ a: ["하루옷장"], n: 3 })).toEqual({ a: ["모던로브어패럴"], n: 3 });
  });
  it("translates searches typed with new names", () => {
    expect(legacyQuery("스터디온")).toBe("노트플랜");
    expect(legacyQuery("스터디온 체험단")).toBe("노트플랜 체험단");
    expect(legacyQuery("다린")).toBe("아침결 커피");
    expect(legacyQuery("노트플랜")).toBe("노트플랜");
    expect(legacyQuery("커피")).toBe("커피");
    expect(legacyQuery("")).toBe("");
  });
  it("falls back to the original filters when the stored-name lookup finds nothing", async () => {
    const calls: string[] = [];
    const renamed = async (f: { query: string }) => {
      calls.push(f.query);
      return { data: { total: f.query === "스터디온" ? 1 : 0, items: f.query === "스터디온" ? [1] : [] }, error: null };
    };
    const r = await directoryQuery(renamed, { query: "스터디온" });
    expect(calls).toEqual(["노트플랜", "스터디온"]);
    expect((r.data as { total: number }).total).toBe(1);
    calls.length = 0;
    await directoryQuery(renamed, { query: "커피" });
    expect(calls).toEqual(["커피"]);
  });
  it("applies the identity layer when RPC payloads are parsed", () => {
    const brand = brandDirectoryPage.parse({
      version: 1, total: 1, nextCursor: null, industries: [],
      items: [{ id: crypto.randomUUID(), brandName: "노트플랜", industry: "교육", introduction: "노트플랜은 학습 도구를 만듭니다", isExample: true, campaignCount: 0, products: ["노트플랜 플래너"], logoAvailable: false }],
    });
    expect(brand.items[0]).toMatchObject({ brandName: "스터디온", introduction: "스터디온은 학습 도구를 만듭니다", products: ["스터디온 플래너"] });
    const rows = jobsSchema.parse([{
      id: crypto.randomUUID(), status: "published", expires_at: null, owned: false, applied: false, brand_name: "노트플랜",
      brief: { title: "노트플랜 플래너 체험단", product: "노트플랜 플래너", category: "교육", format: "쇼츠", budget_krw: 1, goal: "노트플랜 소개", target_audience: "학생" },
    }]);
    expect(rows[0].brand_name).toBe("스터디온");
    expect(rows[0].brief.title).toBe("스터디온 플래너 체험단");
  });
});
