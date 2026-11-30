import {
  localAccounts,
  localTestEnv,
  localRuntime,
  sql,
} from "../support/local-qa.mjs";
// D036 UI: named groups, add from creator page, duplicate guard, persistence across re-login, campaign shortlist.
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { localAccount } from "../support/local-session";
const env = localTestEnv();
test.skip(
  !/^http:\/\/(127\.0\.0\.1|localhost):/.test(
    env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  ),
  "local Supabase only",
);
const { brand } = localAccounts();
async function login(
  page: Page,
  account: { email: string; password: string } = brand,
) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("이메일", { exact: true }).fill(account.email);
  await page.getByLabel("비밀번호", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
}

test("candidate groups and campaign shortlist", async ({ page }, info) => {
  const tag = randomUUID().slice(0, 6);
  await login(page);
  await page.goto("/lists");
  await expect(page.getByTestId("saved-list").first()).toContainText(
    "기본 목록",
  );
  await page.getByLabel("새 후보 그룹 이름").fill(`여름 ${tag}`);
  await page.getByRole("button", { name: "그룹 만들기" }).click();
  const group = page
    .getByTestId("saved-list")
    .filter({ hasText: `여름 ${tag}` });
  await expect(group).toBeVisible();
  await group.getByLabel(`여름 ${tag} 새 이름`).fill(`가을 ${tag}`);
  await group.getByRole("button", { name: "이름 저장" }).click();
  const renamed = page
    .getByTestId("saved-list")
    .filter({ hasText: `가을 ${tag}` });
  await expect(renamed).toBeVisible();

  await page.goto("/creators/creator-001");
  await page.getByLabel("후보 그룹").selectOption({ label: `가을 ${tag}` });
  await page.getByRole("button", { name: "그룹에 추가" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "추가했습니다" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "그룹에 추가" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "이미 이 그룹에" }),
  ).toBeVisible();

  await login(page); // persists across sessions
  await page.goto("/lists");
  await expect(renamed).toContainText("서하린");
  await renamed.getByRole("button", { name: "서하린 그룹에서 빼기" }).click();
  await expect(renamed).toContainText("아직 담긴 크리에이터가 없습니다");
  await renamed.getByRole("button", { name: "그룹 삭제" }).click();
  await expect(renamed).toHaveCount(0);

  const made = await page.request.post("/api/campaigns", {
    data: {
      title: `후보 캠페인 ${tag}`,
      product: "QA",
      category: "뷰티",
      vibes: ["자연스러움"],
      format: "숏폼",
      platforms: ["instagram"],
      budget_krw: 1000000,
      target_audience: "20대",
      goal: "후보 검증",
      status: "draft",
    },
  });
  const { id } = await made.json();
  await page.goto(`/campaigns/${id}`);
  await expect(page.getByText("캠페인 후보 목록 (0)")).toBeVisible();
  const first = page
    .getByRole("button", { name: /캠페인 후보에 담기/ })
    .first();
  const name = (await first.getAttribute("aria-label"))!.replace(
    " 캠페인 후보에 담기",
    "",
  );
  await first.click();
  await expect(page.getByText("캠페인 후보 목록 (1)")).toBeVisible();
  await page
    .getByRole("button", { name: /캠페인 후보에 담기/ })
    .first()
    .click();
  await expect(page.getByText("캠페인 후보 목록 (2)")).toBeVisible();
  if (process.env.ADME_EVIDENCE_DIR)
    await page.screenshot({
      path: `${process.env.ADME_EVIDENCE_DIR}/campaign-shortlist-${info.project.name}.png`,
      fullPage: true,
    });
  await page.getByRole("button", { name: `${name} 그룹에서 빼기` }).click();
  await expect(page.getByText("캠페인 후보 목록 (1)")).toBeVisible();
  await page.goto("/lists");
  await expect(
    page
      .getByTestId("saved-list")
      .filter({ hasText: `후보 캠페인 ${tag} 후보` }),
  ).toContainText("캠페인 후보");
  await page.request.delete(`/api/campaigns?id=${id}`);
});

// D036 (2026-11-25): real registered creators are addressed by their opaque public reference.
test("public reference add, retry, denial and shortlist display", async ({
  page,
}, info) => {
  const { execFileSync } = await import("node:child_process");
  const sql = (q: string) =>
    execFileSync(
      "docker",
      [
        "exec",
        "-i",
        process.env.ADME_DB_CONTAINER ?? localRuntime().DB_CONTAINER,
        "psql",
        "-U",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-Atq",
      ],
      { input: q, encoding: "utf8" },
    ).trim();
  const tag = randomUUID().slice(0, 6);
  const internal = `user-${randomUUID()}`;
  const name = `공개참조 후보 ${tag}`;
  // Local owner fixture (session_user postgres); no auth account is needed for a catalog row.
  sql(
    `insert into public.creators(id,owner_id,published,profile) values('${internal}',null,true,'{"name":"${name}","bio":"","handle":"qa","categories":["뷰티"],"vibes":["자연스러움"],"formats":["숏폼"],"platforms":["youtube"],"price_min_krw":null,"price_max_krw":null,"followers":0,"is_available":true,"is_demo":false}')`,
  );
  const ref = sql(`select adme_creator.public_reference('${internal}')`);
  expect(ref).not.toBe(internal);
  try {
    await login(page);
    const made = await page.request.post("/api/lists", {
      data: { name: `공개참조 ${tag}` },
    });
    expect(made.status()).toBe(201);
    const { id: listId } = await made.json();
    const add = () =>
      page.request.post("/api/lists/items", {
        data: { listId, creatorId: ref },
      });
    expect((await add()).status()).toBe(201);
    expect((await add()).status()).toBe(409); // retry: no duplicate row
    expect(
      (
        await page.request.post("/api/lists/items", {
          data: { listId, creatorId: `missing-${tag}` },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await page.request.post("/api/lists/items", {
          data: { listId: randomUUID(), creatorId: ref },
        })
      ).status(),
    ).toBe(404);
    await page.goto("/lists");
    const group = page
      .getByTestId("saved-list")
      .filter({ hasText: `공개참조 ${tag}` });
    await expect(group.getByRole("link", { name })).toHaveAttribute(
      "href",
      `/creators/${encodeURIComponent(ref)}`,
    );
    expect(await page.content()).not.toContain(internal);
    const dir = process.env.ADME_EVIDENCE_DIR;
    if (dir)
      await page.screenshot({
        path: `${dir}/lists-${info.project.name}.png`,
        fullPage: true,
      });
    await group.getByRole("button", { name: `${name} 그룹에서 빼기` }).click();
    await expect(group).toContainText("아직 담긴 크리에이터가 없습니다");
    await page.request.delete(`/api/lists?id=${listId}`);
  } finally {
    sql(`delete from public.creators where id='${internal}'`);
  }
});

// D036 follow-up (2026-11-25): ♡ favourites (default list) appear on the dashboard by name.
test("dashboard shows default-list favourites by public reference", async ({
  page,
}, info) => {
  localRuntime();
  const brand = await localAccount("brand", "saved-dashboard");
  await login(page, brand);
  // Use an owner-linked, published YouTube profile. Legacy ownerless fixtures
  // are intentionally excluded by the catalog provenance gate.
  const owner = await localAccount("creator", "saved-dashboard-profile");
  const id = `user-${owner.id}`;
  const name = `저장 후보 ${randomUUID().slice(0, 6)}`;
  sql(
    `insert into public.creators(id,owner_id,published,claim_status,profile) values('${id}','${owner.id}',true,'verified',jsonb_build_object('name','${name}','handle','saved-${owner.id.slice(0,8)}','bio','YouTube 콘텐츠를 제작하는 크리에이터입니다.','categories',jsonb_build_array('라이프스타일'),'vibes',jsonb_build_array('일상적'),'formats',jsonb_build_array('제품 리뷰'),'platforms',jsonb_build_array('youtube'),'price_min_krw',null,'price_max_krw',null,'followers',0,'is_available',null,'is_demo',false,'metrics_source','unavailable','owner_consent',true)) on conflict(id) do update set published=true,profile=excluded.profile;`,
  );
  expect(
    sql(
      `select (adme_creator.catalog_dto(c) is not null)::text from public.creators c where c.id='${id}';`,
    ),
  ).toBe("true");
  const ref = sql(`select adme_creator.public_reference('${id}')`);
  const wasSaved =
    sql(
      `select count(*) from public.saved_list_items i join public.saved_lists l on l.id=i.list_id where i.owner_id='${brand.id}' and i.creator_id='${id}' and l.is_default;`,
    ) === "1";
  if (wasSaved)
    await page.request.post("/api/saved", { data: { creatorId: ref } });
  const added = await page.request.post("/api/saved", {
    data: { creatorId: ref },
  });
  expect(added.ok()).toBe(true);
  expect((await added.json()).saved).toBe(true);
  expect(
    sql(
      `select count(*) from public.saved_list_items i join public.saved_lists l on l.id=i.list_id where i.owner_id='${brand.id}' and i.creator_id='${id}' and l.is_default;`,
    ),
  ).toBe("1");
  const { localSession } = await import("../support/local-session");
  const viewer = await localSession(brand);
  const lists = await viewer.db.rpc("my_saved_lists");
  expect(lists.error).toBeNull();
  expect(lists.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        is_default: true,
        items: expect.arrayContaining([
          expect.objectContaining({ ref, name, visible: true }),
        ]),
      }),
    ]),
  );
  const catalog = await viewer.db.rpc("my_saved_creator_catalog");
  expect(catalog.error).toBeNull();
  expect(catalog.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ creator: expect.objectContaining({ name }) }),
    ]),
  );
  try {
    await page.goto("/dashboard#workspace-saved");
    await expect(page).toHaveURL(/dashboard/);
    // login() already lands on /dashboard; navigating to its hash can be a
    // same-document URL change, so reload to exercise persisted server data.
    await page.reload();
    const section = page.getByTestId("saved-creators");
    const card = section
      .getByTestId("saved-creator-card")
      .filter({ hasText: name });
    await expect(card).toHaveCount(1);
    await expect(
      card.getByRole("link", { name: "프로필 보기", exact: true }),
    ).toHaveAttribute("href", `/creators/${encodeURIComponent(ref)}`);
    if (process.env.ADME_EVIDENCE_DIR)
      await section.screenshot({
        path: `${process.env.ADME_EVIDENCE_DIR}/dashboard-saved-${info.project.name}.png`,
      });
  } finally {
    const current =
      sql(
        `select count(*) from public.saved_list_items i join public.saved_lists l on l.id=i.list_id where i.owner_id='${brand.id}' and i.creator_id='${id}' and l.is_default;`,
      ) === "1";
    if (current !== wasSaved)
      await page.request.post("/api/saved", { data: { creatorId: ref } });
    sql(`delete from public.creators where id='${id}'`);
    await owner.admin.auth.admin.deleteUser(owner.id);
    await brand.admin.auth.admin.deleteUser(brand.id);
  }
});
