import { expect, test } from "@playwright/test";

// QA regression: grid/flex form items once let inputs' intrinsic width push the page wider than the phone (6-30px).
const routes = ["/help", "/login", "/signup", "/pricing", "/jobs", "/brands", "/collabs", "/recommendations/influencers", "/recommendations/collabs", "/recommendations/brands", "/recommendations/campaigns"];

for (const width of [320, 390, 768]) {
  test(`public pages have no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle").catch(() => {});
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${route} at ${width}px`).toBeLessThanOrEqual(1);
    }
  });
}

test("campaign cards expose one accessible link per card (image link is decorative)", async ({ page }) => {
  await page.goto("/jobs");
  const gallery = page.locator(".campaign-gallery-image");
  const count = await gallery.count();
  test.skip(count === 0, "no campaign cards in this dataset");
  await expect(gallery.first()).toHaveAttribute("aria-hidden", "true");
  await expect(gallery.first()).toHaveAttribute("tabindex", "-1");
});
