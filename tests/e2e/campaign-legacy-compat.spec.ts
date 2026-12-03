import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";
import { sql } from "../support/local-qa.mjs";

test("historical YouTube briefs open for their owner and copy only after explicit save", async ({
  page,
  baseURL,
}) => {
  const owner = await localAccount("brand", "legacy-brief-ui");
  const id = randomUUID();
  try {
    sql(
      `insert into public.campaigns(id,owner_id,brief,status)values('${id}','${owner.id}','{"title":"가상 이전 형식 캠페인","product":"가상 제품","category":"뷰티","vibes":["자연스러움"],"format":"제품 리뷰","budget_krw":100000,"target_audience":"성인 고객","goal":"제품 리뷰 소개","status":"draft"}','draft');`,
    );
    await installSession(page, baseURL!, await localSession(owner));
    await page.goto(`/campaigns/${id}/recommendations`);
    await expect(page.getByRole("heading", { name: "추천 조건을 확인해주세요", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "캠페인 조건 확인", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/campaigns/${id}/edit$`));
    await page.goto(`/campaigns/${id}/edit`);
    await expect(page.getByLabel("캠페인 이름", { exact: true })).toHaveValue(
      "가상 이전 형식 캠페인",
    );
    await expect(
      page.getByRole("checkbox", { name: "youtube", exact: true }),
    ).toBeChecked();
    await page.goto(`/campaigns/${id}/copy`);
    await expect(page.getByLabel("캠페인 이름", { exact: true })).toHaveValue(
      "가상 이전 형식 캠페인 (복제)",
    );
    expect(
      sql(`select count(*) from public.campaigns where owner_id='${owner.id}'`),
    ).toBe("1");
    expect(
      sql(`select brief ? 'platforms' from public.campaigns where id='${id}'`),
    ).toBe("f");
  } finally {
    await owner.admin.auth.admin.deleteUser(owner.id);
  }
});
