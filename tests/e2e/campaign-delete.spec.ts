import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { localAccount, installSession, localSession } from "../support/local-session";
import { sql } from "../support/local-qa.mjs";

// The delete API had no control in the UI: owners confirm in the page, the row is removed.
test("a brand deletes its own campaign after confirming", async ({ page, baseURL }) => {
  const brand = await localAccount("brand", "campaign-delete");
  const id = randomUUID();
  sql(
    `insert into public.campaigns(id,owner_id,brief,status) select '${id}','${brand.id}',brief,'draft' from public.campaigns limit 1;`,
  );
  await installSession(page, baseURL!, await localSession(brand));
  await page.goto(`/campaigns/${id}`);
  await page.getByRole("button", { name: "캠페인 삭제" }).click();
  await page.getByRole("button", { name: "취소", exact: true }).click();
  expect(sql(`select count(*) from public.campaigns where id='${id}'`)).toBe("1");
  await page.getByRole("button", { name: "캠페인 삭제" }).click();
  await page.getByRole("button", { name: "삭제 확인" }).click();
  await expect(page).toHaveURL(/dashboard/);
  expect(sql(`select count(*) from public.campaigns where id='${id}'`)).toBe("0");
});
