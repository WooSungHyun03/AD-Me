import { expect, test } from "@playwright/test";
import { localRuntime, localClient } from "../support/local-qa.mjs";

test("free actual-DB source excludes DEMO counts and denies billing in app and direct REST", async ({
  page,
}) => {
  localRuntime();
  const db = localClient(),
    summary = await db.rpc("creator_home_summary", { p_demo: false });
  expect(summary.error).toBeNull();
  expect(summary.data.demo).toBe(0);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "브랜드의 다음 장면",
  );
  await expect(
    page.getByText("현재 공개 프로필", { exact: false }),
  ).toHaveCount(0);
  await page.goto("/creators");
  await expect(page.getByTestId("catalog-count")).toContainText(
    `${summary.data.total}명`,
  );
  await page.goto("/pricing");
  await expect(
    page.getByRole("heading", { name: "협업에 필요한 만큼", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "검색·게시·지원 이용권", exact: true }),
  ).toHaveCount(0);
  for (const endpoint of ["orders", "confirm"])
    expect(
      (
        await page.request.post(`/api/billing/${endpoint}`, { data: {} })
      ).status(),
    ).toBe(404);
  expect((await db.from("products").select("sku")).data).toEqual([]);
  expect((await db.rpc("test_billing_available")).data).toBe(false);
  const legacyHot = await db.rpc("active_hot_creators");
  expect(legacyHot.error?.code).toBe("42501");
  expect(legacyHot.data).toBeNull();
});
