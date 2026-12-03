import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  brandIdentities, brandLogoPath, brandizeDeep, brandizeText, directoryQuery, displayBrandName, legacyBrandName, legacyQuery,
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
    for (const b of brandIdentities) {
      expect(existsSync(`public/brand-logos/${b.slug}.png`)).toBe(true);
      expect(statSync(`public/brand-logos/${b.slug}.png`).size).toBeLessThan(60_000);
    }
  });
  it("gives every company a Korean legal name and an English name", () => {
    for (const b of brandIdentities) {
      expect(b.legalName).toMatch(/(주식회사|㈜|컬리|삼성전자주식회사|휠라코리아)/);
      expect(b.english).toMatch(/^[A-Za-z0-9][A-Za-z0-9 .,&-]+$/);
    }
    expect(brandIdentities.find((b) => b.slug === "kurly")?.name).toBe("마켓컬리");
  });
  it("maps placeholder names to the real ones and leaves real or unknown names alone", () => {
    expect(displayBrandName("스터디온")).toBe("클래스101");
    expect(displayBrandName("클래스101")).toBe("클래스101");
    expect(displayBrandName("가상 검증 브랜드")).toBe("가상 검증 브랜드");
    expect(brandLogoPath("스터디온")).toBe("/brand-logos/class101.png");
    expect(brandLogoPath("클래스101")).toBe("/brand-logos/class101.png");
    expect(brandLogoPath("남의 회사")).toBeNull();
    expect(legacyBrandName("클래스101")).toBe("스터디온");
  });
  it("replaces names inside free text and is idempotent", () => {
    const text = "스터디온 신제품 체험단 - 도담키친웨어 프라이팬과 다온코스메틱 세럼";
    const out = brandizeText(text);
    expect(out).toBe("클래스101 신제품 체험단 - 락앤락 프라이팬과 이니스프리 세럼");
    expect(brandizeText(out)).toBe(out);
    expect(brandizeDeep({ a: ["모던로브어패럴"], n: 3 })).toEqual({ a: ["스파오"], n: 3 });
  });
  it("translates searches typed with new names", () => {
    expect(legacyQuery("클래스101")).toBe("스터디온");
    expect(legacyQuery("클래스101 체험단")).toBe("스터디온 체험단");
    expect(legacyQuery("이디야")).toBe("다린커피로스터스");
    expect(legacyQuery("스터디온")).toBe("스터디온");
    expect(legacyQuery("커피")).toBe("커피");
    expect(legacyQuery("")).toBe("");
  });
  it("falls back to the original filters when the stored-name lookup finds nothing", async () => {
    const calls: string[] = [];
    const renamed = async (f: { query: string }) => {
      calls.push(f.query);
      return { data: { total: f.query === "클래스101" ? 1 : 0, items: f.query === "클래스101" ? [1] : [] }, error: null };
    };
    const r = await directoryQuery(renamed, { query: "클래스101" });
    expect(calls).toEqual(["스터디온", "클래스101"]);
    expect((r.data as { total: number }).total).toBe(1);
    calls.length = 0;
    await directoryQuery(renamed, { query: "커피" });
    expect(calls).toEqual(["커피"]);
  });
  it("applies the identity layer when RPC payloads are parsed", () => {
    const brand = brandDirectoryPage.parse({
      version: 1, total: 1, nextCursor: null, industries: [],
      items: [{ id: crypto.randomUUID(), brandName: "스터디온", industry: "교육", introduction: "스터디온은 학습 도구를 만듭니다", isExample: true, campaignCount: 0, products: ["스터디온 플래너"], logoAvailable: false }],
    });
    expect(brand.items[0]).toMatchObject({ brandName: "클래스101", introduction: "클래스101은 학습 도구를 만듭니다", products: ["클래스101 플래너"] });
    const rows = jobsSchema.parse([{
      id: crypto.randomUUID(), status: "published", expires_at: null, owned: false, applied: false, brand_name: "스터디온",
      brief: { title: "스터디온 플래너 체험단", product: "스터디온 플래너", category: "교육", format: "쇼츠", budget_krw: 1, goal: "스터디온 소개", target_audience: "학생" },
    }]);
    expect(rows[0].brand_name).toBe("클래스101");
    expect(rows[0].brief.title).toBe("클래스101 플래너 체험단");
  });
});
