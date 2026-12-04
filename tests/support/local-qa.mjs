import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// CI has no replica runtime file: use the disposable stack's .env.local and project container.
function ciRuntime() {
  const env = Object.fromEntries(
    readFileSync(".env.local", "utf8")
      .trim()
      .split("\n")
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
  const api = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(
    "localhost",
    "127.0.0.1",
  );
  const project = /^project_id\s*=\s*"([^"]+)"/m.exec(
    readFileSync("supabase/config.toml", "utf8"),
  )?.[1];
  return {
    API_URL: api,
    ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
    // Supabase CLI puts the DB on the API port + 1.
    DB_URL: `postgresql://postgres:postgres@127.0.0.1:${Number(/:(\d+)$/.exec(api)?.[1]) + 1}/postgres`,
    DB_CONTAINER: `supabase_db_${project}`,
    // Lazy: only localJwt needs it, and sql() resolves the runtime on every call.
    get JWT_SECRET() {
      return (jwtSecret ??= execFileSync(
        "docker",
        ["exec", `supabase_auth_${project}`, "printenv", "GOTRUE_JWT_SECRET"],
        { encoding: "utf8" },
      ).trim());
    },
  };
}
let jwtSecret;
export function localRuntime() {
  const file = "output/dev-a-db/runtime.local.json";
  const ci = isCi();
  const runtime =
    ci
      ? ciRuntime()
      : JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  // `supabase status --output json` omits the container identifier. Resolve it
  // from the marked local project's config so tests never fall back to a
  // different checkout's legacy `supabase_db_AD-Me` container.
  const projectConfig = !ci && existsSync("output/dev-a-db/supabase/config.toml")
    ? readFileSync("output/dev-a-db/supabase/config.toml", "utf8")
    : readFileSync("supabase/config.toml", "utf8");
  const project = /^project_id\s*=\s*"([^\"]+)"/m.exec(projectConfig)?.[1];
  const dbContainer = runtime.DB_CONTAINER ?? `supabase_db_${project}`;
  // Any loopback port, so an isolated replica can run beside another local stack.
  if (
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(runtime.API_URL ?? "") ||
    !/@127\.0\.0\.1:\d+\//.test(runtime.DB_URL ?? "") ||
    !/^supabase_db_[A-Za-z0-9_-]+$/.test(
      dbContainer,
    )
  )
    throw new Error("Local QA refuses non-loopback infrastructure");
  return { ...runtime, DB_CONTAINER: dbContainer };
}
// Same switch as localRuntime: the replica's accounts, or the CI stack's provisioned .accounts.local.json.
export const isCi = () =>
  process.env.ADME_LOCAL_QA !== "1" &&
  (process.env.CI === "true" || !existsSync("output/dev-a-db/runtime.local.json"));
// Where Auth mail links must point: the CI stack's site_url, or the replica's TLS origin.
export const localAppOrigin = () =>
  process.env.BASE_URL ??
  process.env.ADME_LOCAL_APP_ORIGIN ??
  (isCi() ? "http://localhost:3000" : "https://127.0.0.1:3143");
export function localAccounts() {
  const path =
    process.env.ADME_ACCOUNTS_FILE ??
    (isCi() ? ".accounts.local.json" : "output/dev-a-db/accounts.local.json");
  return JSON.parse(readFileSync(path, "utf8"));
}
export function localTestEnv() {
  const runtime = localRuntime();
  return {
    NEXT_PUBLIC_SUPABASE_URL: runtime.API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: runtime.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: runtime.SERVICE_ROLE_KEY,
    NEXT_PUBLIC_APP_URL: localAppOrigin(),
  };
}
export function localClient(key, token) {
  const runtime = localRuntime();
  return createClient(runtime.API_URL, key ?? runtime.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: token
      ? { headers: { Authorization: `Bearer ${token}` } }
      : undefined,
  });
}
export async function createConfirmedLocalUser(email, password, userMetadata) {
  const result = await localClient(localRuntime().SERVICE_ROLE_KEY).auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: userMetadata,
  });
  if (result.error || !result.data.user)
    throw new Error("Could not create the isolated local QA account");
  return result.data.user;
}
export function sql(statement) {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      localRuntime().DB_CONTAINER ?? "supabase_db_dev-a-db",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-At",
    ],
    {
      input: statement,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    },
  ).trim();
}
export function totp(secret, seconds = Math.floor(Date.now() / 1000)) {
  let bits = "";
  for (const character of secret.toUpperCase().replace(/=+$/, "")) {
    const value = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(character);
    if (value < 0) throw new Error("Invalid local TOTP fixture");
    bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(seconds / 30)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000)
    .toString()
    .padStart(6, "0");
}
// Synthetic signed JWTs are only for isolated local PostgREST authorization tests.
export function localJwt(userId, overrides = {}) {
  const runtime = localRuntime();
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: userId,
    role: "authenticated",
    aud: "authenticated",
    exp: now + 3600,
    iat: now,
    aal: "aal2",
    amr: [{ method: "totp", timestamp: now - 1 }],
    ...overrides,
  };
  const part = (data) =>
    Buffer.from(JSON.stringify(data)).toString("base64url");
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part(payload)}`;
  return `${body}.${createHmac("sha256", runtime.JWT_SECRET).update(body).digest("base64url")}`;
}

// Specs that act as the shared creator need its own published fictional profile, regardless of run order.
// Returns the prior row (or null) so dropCreatorProfile restores e.g. a tombstone left by another spec.
export function ensureCreatorProfile(ownerId) {
  if (!/^[0-9a-f-]{36}$/.test(ownerId))
    throw new Error("ensureCreatorProfile needs a local account UUID");
  const id = `user-${ownerId}`;
  const prior = sql(
    `select jsonb_build_object('published',published,'moderation_status',moderation_status,'claim_status',claim_status,'profile',profile) from public.creators where id='${id}';`,
  );
  sql(
    `insert into public.creators(id,owner_id,published,claim_status,profile) select '${id}','${ownerId}',true,'verified',profile||'{"is_demo":false,"name":"가상 QA 크리에이터"}'::jsonb from public.creators where profile->>'is_demo'='true' order by id limit 1 on conflict(id) do update set published=true,moderation_status='allowed',claim_status='verified',profile=excluded.profile;`,
  );
  // Proposals the spec creates against this profile are removed on drop, whichever path restores it.
  return { id, prior: prior || null, since: sql("select now();") };
}
export function dropCreatorProfile(own) {
  if (!own) return;
  sql(
    `delete from public.proposals where creator_id='${own.id}' and created_at>='${own.since}';`,
  );
  if (own.prior)
    sql(
      `update public.creators c set published=(p->>'published')::boolean,moderation_status=p->>'moderation_status',claim_status=p->>'claim_status',profile=p->'profile' from (select '${own.prior.replaceAll("'", "''")}'::jsonb p) x where c.id='${own.id}';`,
    );
  else sql(`delete from public.creators where id='${own.id}';`);
}

// Applications carry the creator's verified channel, so fixture creators need one.
export function ensureVerifiedChannel(ownerId, title = "가상 QA 채널") {
  if (!/^[0-9a-f-]{36}$/.test(ownerId))
    throw new Error("ensureVerifiedChannel needs a local account UUID");
  const channel = "UC" + ownerId.replaceAll("-", "").slice(0, 22);
  // The cache guard needs an enabled YouTube policy; provisioning runs before the CI fixture policy exists,
  // so borrow a disabled-after-use one (only one policy may be enabled per provider).
  sql(`do $do$ declare temp boolean := not exists(select 1 from adme_ops.source_runtime_policies where provider='youtube' and enabled); begin
    if temp then insert into adme_ops.source_runtime_policies(version,provider,enabled,cache_seconds,job_seconds,tombstone_seconds,daily_units,max_attempts,review_ref)
      values('local-qa-channel-fixture','youtube',true,3600,3600,3600,1000,3,'LOCAL QA ONLY') on conflict(version) do update set enabled=true; end if;
    insert into adme_ops.channels(channel_id,title,review) values('${channel}','${title.replaceAll("'", "''")}','rejected') on conflict(channel_id) do nothing;
    if temp then update adme_ops.source_runtime_policies set enabled=false where version='local-qa-channel-fixture'; end if;
  end $do$`);
  sql(`insert into adme_ops.channel_claims(channel_id,owner_id,verified_at,consent_at)
    select '${channel}','${ownerId}',now(),now() where not exists(select 1 from adme_ops.channel_claims where owner_id='${ownerId}' and verified_at is not null)`);
  return channel;
}

// Publishing now requires a registered advertiser, and extra registrations need a pass.
export function ensureAdvertiser(ownerId) {
  if (!/^[0-9a-f-]{36}$/.test(ownerId))
    throw new Error("ensureAdvertiser needs a local account UUID");
  sql(`insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published)
    values('${ownerId}','QA 광고주 ${ownerId.slice(0, 8)}','교육','격리 검증용 광고주 소개입니다',true)
    on conflict(owner_id) do nothing`);
  sql(`with o as (insert into public.orders(owner_id,sku,amount,status,payment_key)
      select '${ownerId}','job_post',5000,'paid','local-qa-'||gen_random_uuid()
      where not exists(select 1 from public.entitlements where owner_id='${ownerId}' and sku='job_post') returning id)
    insert into public.entitlements(owner_id,sku,order_id,expires_at,credits)
    select '${ownerId}','job_post',id,now()+interval '30 days',500 from o`);
}
