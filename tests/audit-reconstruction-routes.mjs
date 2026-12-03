// Whole-route visual audit against the marked disposable local stack only.
import { chromium, devices } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import {
  localRuntime,
  localClient,
  sql,
  createConfirmedLocalUser,
  ensureCreatorProfile,
  dropCreatorProfile,
  localAccounts,
  totp,
} from "./support/local-qa.mjs";
import {
  qaSignupConsent,
  enableLocalConsent,
} from "./support/consent-fixture.mjs";
const runtime = localRuntime(),
  origin = "https://127.0.0.1:3143";
if (runtime.DB_CONTAINER !== "supabase_db_AD-Me")
  throw Error("Marked primary local stack required");
enableLocalConsent();
const label = process.env.ADME_AUDIT_LABEL ?? "round3";
if (!/^[a-z0-9-]{1,40}$/.test(label)) throw Error("Invalid audit label");
const out = "output/reconstruction-20261130/" + label;
mkdirSync(out, { recursive: true });
const users = [],
  admin = localClient(runtime.SERVICE_ROLE_KEY),
  results = [];
let profile, browser;
async function account(role) {
  const email = `route-audit-${randomUUID()}@example.test`,
    password = randomUUID() + "Aa1!";
  const u = await createConfirmedLocalUser(email, password, {
    ...qaSignupConsent,
    role,
    name: "가상 화면 검수",
  });
  users.push(u.id);
  return { id: u.id, email, password };
}
async function session(context, a) {
  const cookies = [];
  const db = createServerClient(runtime.API_URL, runtime.ANON_KEY, {
    cookies: {
      getAll: () => cookies,
      setAll: (values) => {
        for (const v of values) {
          const i = cookies.findIndex((c) => c.name === v.name);
          if (i < 0) cookies.push(v);
          else cookies[i] = v;
        }
      },
    },
  });
  if ((await db.auth.signInWithPassword(a)).error)
    throw Error("Local audit sign-in failed");
  await context.addCookies(
    cookies.map((c) => ({
      name: c.name,
      value: c.value,
      url: origin,
      sameSite: "Lax",
    })),
  );
}
try {
  const brand = await account("brand"),
    creator = await account("creator"),
    example = await account("brand");
  profile = ensureCreatorProfile(creator.id);
  const campaign = randomUUID(),
    exampleId = randomUUID(),
    room = randomUUID(),
    product = randomUUID(),
    exampleProduct = randomUUID();
  await admin.auth.admin.updateUserById(example.id, {
    app_metadata: { adme_public_example: true },
  });
  sql(`insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published)values('${brand.id}','가상 검수 광고주','뷰티','화면 검증을 위한 격리 가상 브랜드입니다',true) on conflict(owner_id) do update set brand_name=excluded.brand_name,industry=excluded.industry,introduction=excluded.introduction,published=excluded.published,('${example.id}','가상 검수 예시 브랜드','뷰티','실제 모집이 없는 격리 시연 브랜드입니다',true);
 insert into public.brand_products(id,owner_id,name,description)values('${product}','${brand.id}','가상 검수 세럼','가상의 제품으로 화면과 경로를 검증합니다'),('${exampleProduct}','${example.id}','가상 시연 상품','실제 모집 없는 시연 자료입니다');
 insert into public.campaigns(id,owner_id,brief,status,is_demo)select '${campaign}','${brand.id}',brief||jsonb_build_object('title','가상 검수 협업 캠페인','product','가상 검수 세럼'),'draft',false from public.campaigns limit 1;
 insert into public.campaigns(id,owner_id,seed_id,brief,status,is_demo)select '${exampleId}','${example.id}','public-example-route-audit',brief,'closed',true from public.campaigns limit 1;
 insert into adme_ops.job_posts(campaign_id,product_id)values('${exampleId}','${exampleProduct}');
 insert into public.proposals(id,campaign_id,creator_id,brand_id,creator_user_id,kind,brief,status)values('${room}','${campaign}','${profile.id}','${brand.id}','${creator.id}','proposal','격리 화면 검수를 위한 가상 협업입니다','accepted');
 select adme_ops.seed_campaign_showcases();`);
  const brandId = sql(
    `select id from public.brand_profiles where owner_id='${brand.id}'`,
  );
  const channel = sql(
    "select channel_id from adme_ops.featured_channel_ids order by channel_id limit 1",
  );
  let inventory = JSON.parse(
    readFileSync("harness/reconstruction/route-inventory.json", "utf8"),
  ).pages;
  if (process.env.ADME_AUDIT_ROUTES) {
    const selected = new Set(process.env.ADME_AUDIT_ROUTES.split(","));
    inventory = inventory.filter((row) => selected.has(row.route));
    if (inventory.length !== selected.size) throw Error("Unknown audit route");
  }
  const dynamic = {
    "/brand/products/[id]/recommendations": `/brand/products/${product}/recommendations`,
    "/brands/[id]": `/brands/${brandId}`,
    "/creators/[id]": "/creators/creator-001",
    "/creators/youtube/[id]": "/creators/youtube/" + channel,
    "/dashboard/activity/[id]": "/dashboard/activity/" + exampleId,
    "/jobs/[id]": "/jobs/" + exampleId,
  };
  for (const tail of ["", "/brief", "/copy", "/edit", "/recommendations"])
    dynamic["/campaigns/[id]" + tail] = "/campaigns/" + campaign + tail;
  for (const tail of ["deliverables", "messages", "terms"])
    dynamic["/collaborations/[id]/" + tail] =
      "/collaborations/" + room + "/" + tail;
  const publicPaths = new Set([
    "/",
    "/about",
    "/brands",
    "/brands/[id]",
    "/creators",
    "/creators/[id]",
    "/creators/youtube/[id]",
    "/forgot-password",
    "/help",
    "/jobs",
    "/jobs/[id]",
    "/licenses",
    "/login",
    "/pricing",
    "/privacy",
    "/recommendations",
    "/signup",
    "/signup/resend",
    "/terms",
    "/auth/confirm",
    "/auth/error",
    "/billing/fail",
    "/billing/success",
    "/reset-password",
    "/unsubscribe",
    "/team/join",
  ]);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  for (const [viewport, device] of [
    ["desktop", { viewport: { width: 1440, height: 900 } }],
    ["mobile", devices["iPhone 13"]],
  ]) {
    const contexts = {};
    for (const role of ["anonymous", "brand", "creator", "admin"])
      contexts[role] = await browser.newContext({
        ...device,
        ignoreHTTPSErrors: true,
        baseURL: origin,
      });
    await session(contexts.brand, brand);
    await session(contexts.creator, creator);
    const adminAccount = localAccounts().admin;
    await session(contexts.admin, adminAccount);
    const adminPage = await contexts.admin.newPage();
    await adminPage.goto("/admin/security");
    await adminPage.getByLabel("6자리 OTP").fill(totp(adminAccount.totpSecret));
    await adminPage
      .getByRole("button", { name: "OTP 확인", exact: true })
      .click();
    await adminPage.waitForURL("**/admin");
    await adminPage.close();
    for (const [ordinal, row] of inventory.entries()) {
      const role = row.route.startsWith("/admin")
        ? "admin"
        : [
              "/settings/youtube",
              "/ad-history/new",
              "/creators/youtube",
            ].includes(row.route)
          ? "creator"
          : publicPaths.has(row.route)
            ? "anonymous"
            : "brand";
      const path = dynamic[row.route] ?? row.route;
      if (path.includes("[id]")) throw Error("Unresolved audit route " + path);
      const page = await contexts[role].newPage(),
        errors = [];
      page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
      try {
        const response = await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        await page.locator("main").waitFor({ state: "visible" });
        await page
          .locator("main h1")
          .first()
          .waitFor({ state: "visible", timeout: 15000 });
        const facts = await page.evaluate(() => ({
          title: document.title,
          h1: [...document.querySelectorAll("main h1")].map(
            (n) => n.textContent,
          ),
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          crash:
            document
              .querySelector("main h1")
              ?.textContent?.includes("잠시 연결이 원활하지 않습니다") ?? false,
        }));
        const name =
          viewport + "-" + String(ordinal + 1).padStart(2, "0") + ".jpg";
        await page.screenshot({
          path: out + "/" + name,
          fullPage: true,
          type: "jpeg",
          quality: 72,
        });
        results.push({
          route: row.route,
          path,
          role,
          viewport,
          status: response?.status(),
          finalPath: new URL(page.url()).pathname,
          screenshot: label + "/" + name,
          errors,
          ...facts,
        });
      } catch (e) {
        results.push({
          route: row.route,
          path,
          role,
          viewport,
          failure: e.message.slice(0, 220),
        });
      } finally {
        await page.close();
      }
    }
    for (const ctx of Object.values(contexts)) await ctx.close();
  }
  writeFileSync(
    out + "/results.json",
    JSON.stringify(
      {
        scope:
          "Local synthetic fixtures; route/layout audit, not provider or production proof",
        results,
      },
      null,
      2,
    ),
  );
  const failed = results.filter(
    (r) => r.failure || r.crash || r.overflow || r.errors?.length,
  );
  console.log(
    JSON.stringify(
      {
        pages: results.length,
        findings: failed.map(
          ({ route, viewport, failure, overflow, crash, errors }) => ({
            route,
            viewport,
            failure,
            overflow,
            crash,
            errors,
          }),
        ),
      },
      null,
      2,
    ),
  );
  if (failed.length) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (profile) dropCreatorProfile(profile);
  for (const id of users) {
    sql(
      `delete from public.proposals where brand_id='${id}'or creator_user_id='${id}';delete from public.campaigns where owner_id='${id}';delete from public.brand_products where owner_id='${id}';delete from public.brand_profiles where owner_id='${id}';`,
    );
    await admin.auth.admin.deleteUser(id);
  }
}
