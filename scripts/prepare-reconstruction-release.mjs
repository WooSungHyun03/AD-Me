import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { migrationFingerprint } from "./production-schema.mjs";
const target = "deliverables/reconstruction-20261130";
mkdirSync(target, { recursive: true });
const all = readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort(),
  base = all.filter((f) => f.split("_")[0] <= "20261130107000"),
  pending = all.filter((f) => f.split("_")[0] > "20261130107000");
if (base.length !== 152 || pending.length !== 9)
  throw Error("Review changed migration scope");
const normalize = (s) => s.replaceAll("\r\n", "\n"),
  quote = (s) => "'" + s.replaceAll("'", "''") + "'";
const original = normalize(
  readFileSync(
    "supabase/migrations/20261130103000_operator_campaign_showcase.sql",
    "utf8",
  ),
);
const boardBody = original.match(
  /create or replace function adme_ops\.marketplace_board\(p_id uuid default null\)[\s\S]*?as \$\$([\s\S]*?)\$\$;/i,
)?.[1];
if (!boardBody) throw Error("Baseline source not found");
const boardHash = createHash("md5").update(boardBody).digest("hex");
let sql = `-- Reconstruction release: exact 152 -> 161 baseline, one atomic transaction.
-- Back up the hosted database and verify this baseline before running. No keys or provider setup in this packet.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
select pg_advisory_xact_lock(hashtext('adme-reconstruction-20261130'));
do $$begin
 if(select count(*)from supabase_migrations.schema_migrations)<>152 or exists(select 1 from unnest(array[${base.map((f) => quote(f.split("_")[0])).join(",")}]::text[])v where not exists(select 1 from supabase_migrations.schema_migrations m where m.version=v))then raise exception 'STOP: expected reviewed 152-migration baseline through 20261130107000';end if;
 if(select md5(replace(prosrc,E'\\r\\n',E'\\n'))from pg_proc where oid='adme_ops.marketplace_board(uuid)'::regprocedure) is distinct from '${boardHash}'then raise exception 'STOP: marketplace board differs from reviewed baseline';end if;
 if to_regclass('adme_ops.campaign_showcases')is not null or to_regclass('adme_upload.account_avatars')is not null then raise exception 'STOP: partial reconstruction already exists';end if;
 if not exists(select 1 from pg_db_role_setting s join pg_roles r on r.oid=s.setrole cross join lateral unnest(s.setconfig)cfg(value)where r.rolname='authenticator'and cfg.value='pgrst.db_pre_request=adme_privacy.enforce_actor')then raise exception 'STOP: existing actor hook must remain enforced';end if;
end;$$;
create temporary table reconstruction_original_state on commit drop as select
 (select md5(coalesce(jsonb_agg(to_jsonb(c)order by id)::text,'[]'))from public.campaigns c) campaigns,
 (select md5(coalesce(jsonb_agg(to_jsonb(p)order by id)::text,'[]'))from public.profiles p) profiles,
 (select md5(coalesce(jsonb_agg(to_jsonb(o)order by id)::text,'[]'))from public.orders o) orders,
 (select md5(coalesce(jsonb_agg(to_jsonb(u)order by id)::text,'[]'))from auth.users u) accounts,
 (select row_to_json(b)::text from adme_release.billing_boundary b) billing,
 (select row_to_json(b)::text from adme_release.catalog_boundary b) catalog;
`;
const sources = [];
for (const name of pending) {
  const raw = normalize(readFileSync("supabase/migrations/" + name, "utf8")),
    version = name.split("_")[0],
    tag = "$reconstruction_source_" + version + "$";
  if (raw.includes(tag)) throw Error("Delimiter collision");
  const lines = raw.split("\n"),
    begins = lines.filter((l) => /^begin;\s*$/i.test(l)).length,
    commits = lines.filter((l) => /^commit;\s*$/i.test(l)).length;
  if (begins !== 1 || commits !== 1)
    throw Error("Unexpected transaction boundary in " + name);
  const body = lines
    .filter((l) => !/^\s*(?:begin|commit);\s*$/i.test(l))
    .join("\n");
  sql +=
    "\n-- SOURCE " +
    name +
    "\n" +
    body +
    `\ninsert into supabase_migrations.schema_migrations(version,name,statements)values('${version}',${quote(name.slice(version.length + 1, -4))},array[${tag}${raw}${tag}]);\n`;
  sources.push({
    file: "supabase/migrations/" + name,
    sha256: createHash("sha256").update(raw).digest("hex"),
  });
}
sql += `\ndo $$begin
 if(select campaigns from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(c)order by id)::text,'[]'))from public.campaigns c)
 or(select profiles from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(p)order by id)::text,'[]'))from public.profiles p)
 or(select orders from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(o)order by id)::text,'[]'))from public.orders o)
 or(select accounts from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(u)order by id)::text,'[]'))from auth.users u)
 or(select billing from reconstruction_original_state)is distinct from(select row_to_json(b)::text from adme_release.billing_boundary b)
 or(select catalog from reconstruction_original_state)is distinct from(select row_to_json(b)::text from adme_release.catalog_boundary b)
 then raise exception 'STOP: original records or release gates changed; entire batch rolled back';end if;
 if(select count(*)from supabase_migrations.schema_migrations)<>161 then raise exception 'STOP: unexpected final migration ledger';end if;
end;$$;
notify pgrst,'reload schema';
commit;
`;
writeFileSync(target + "/apply.sql", sql);
writeFileSync(
  target + "/verify.sql",
  execFileSync(
    process.execPath,
    ["scripts/release-verify-sql.mjs", "20261130107000"],
    { encoding: "utf8" },
  ),
);
writeFileSync(
  target + "/manifest.json",
  JSON.stringify(
    {
      date: "2026-11-30",
      baselineMigrations: 152,
      afterMigrations: 161,
      sources,
      productionSchemaFingerprint: migrationFingerprint(),
      hostedApplied: false,
      packetRehearsal: "PENDING",
    },
    null,
    2,
  ) + "\n",
);
console.log(
  "Prepared one guarded 152 -> 161 SQL packet; hosted application and atomic rehearsal not claimed",
);
