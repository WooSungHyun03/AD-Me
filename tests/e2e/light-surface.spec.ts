import { expect, test } from "@playwright/test";

test("light public surfaces and candidate entry points fit each viewport", async ({
  page,
}) => {
  for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [url, hero] of [
      ["/", ".premium-hero"],
      ["/pricing", ".pricing-hero"],
      ["/creators", ".discovery-hero"],
    ]) {
      await page.goto(url);
      const surface = page.locator(hero);
      await expect(surface).toBeVisible();
      const hasDesignedSurface = await surface.evaluate((node) => {
        const style = getComputedStyle(node);
        return (
          style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
          style.backgroundImage !== "none"
        );
      });
      expect(hasDesignedSurface).toBe(true);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width + 1);
    }
  }
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "추천 조건 입력" }),
  ).toHaveAttribute("href", "/recommendations");
  await expect(page.getByRole("link", { name: "상품 등록" })).toHaveAttribute(
    "href",
    "/brand/products",
  );
  await expect(
    page.getByRole("link", { name: "서비스 둘러보기" }),
  ).toHaveAttribute("href", "/creators");
});

test("public surfaces do not add unnecessary ambient motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".hero-ambient-shape")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /배경 모션/ })).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".hero-ambient-shape")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /배경 모션/ })).toHaveCount(0);
});
