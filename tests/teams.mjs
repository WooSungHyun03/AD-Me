// D071 direct REST + DB: free brand teams. Tenant isolation, admin-only email-bound one-use invites,
// lost-response retry, last-admin rule (also under concurrency), idempotent leave, deletion cascade.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { qaSignupConsent } from "./support/consent-fixture.mjs";
import { localClient, localRuntime, sql } from "./support/local-qa.mjs";

const admin = localClient(localRuntime().SERVICE_ROLE_KEY);
const made = [],
  campaigns = [];
async function user(role = "brand") {
  const email = `d071-${randomUUID()}@example.test`,
    password = randomBytes(18).toString("base64url");
  const r = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { ...qaSignupConsent, role, name: `D071 ${role}` },
  });
  assert.equal(r.error, null);
  made.push(r.data.user.id);
  const db = localClient();
  assert.equal(
    (await db.auth.signInWithPassword({ email, password })).error,
    null,
  );
  return { id: r.data.user.id, email, db };
}
// Same shape the campaign API stores (campaign_dto_valid).
const brief = (title) => ({
  title,
  product: "QA",
  category: "뷰티",
  vibes: ["자연스러움"],
  format: "숏폼",
  platforms: ["youtube"],
  budget_krw: 1000000,
  target_audience: "20대",
  goal: "D071 팀 캠페인 검증",
  status: "draft",
});
const code = (r) => r.error?.code ?? "ok";
const invite = (u, team, email, role = "member", key = randomUUID()) =>
  u.db.rpc("team_invite", {
    p_team: team,
    p_email: email,
    p_role: role,
    p_key: key,
  });
const accept = (u, token) => u.db.rpc("team_accept", { p_token: token });
const remove = (u, team, member) =>
  u.db.rpc("team_remove", { p_team: team, p_member: member });
const page = async (u) => {
  const r = await u.db.rpc("team_page");
  assert.equal(r.error, null);
  return r.data;
};
const check = async (name, fn) => {
  await fn();
  console.log(`PASS ${name}`);
};

try {
  const [a, b, c, d] = [await user(), await user(), await user(), await user()],
    creator = await user("creator");
  const key = randomUUID();
  let team;

  await check(
    "anonymous, creator and direct table access are denied",
    async () => {
      assert.notEqual(code(await localClient().rpc("team_page")), "ok");
      assert.equal(
        code(
          await creator.db.rpc("team_create", {
            p_name: "크리에이터 팀",
            p_key: randomUUID(),
          }),
        ),
        "42501",
      );
      assert.notEqual(
        code(await a.db.schema("adme_teams").from("teams").select("id")),
        "ok",
      );
    },
  );

  await check(
    "create is idempotent per key and rejects a changed retry",
    async () => {
      const first = await a.db.rpc("team_create", {
        p_name: "D071 에이전시",
        p_key: key,
      });
      const again = await a.db.rpc("team_create", {
        p_name: "D071 에이전시",
        p_key: key,
      });
      assert.equal(first.error, null);
      assert.equal(again.data, first.data);
      assert.equal(
        code(
          await a.db.rpc("team_create", { p_name: "다른 이름", p_key: key }),
        ),
        "23505",
      );
      team = first.data;
      const [t] = await page(a);
      assert.deepEqual(
        [t.id, t.role, t.members.length, t.members[0].self],
        [team, "admin", 1, true],
      );
    },
  );

  await check(
    "other tenants see nothing and cannot invite or remove",
    async () => {
      assert.deepEqual(await page(b), []);
      assert.equal(code(await invite(b, team, b.email)), "PT404");
      assert.equal(code(await remove(b, team, a.id)), "PT404");
    },
  );

  let token;
  await check(
    "lost-response retry rotates the link; only the new one works, once, for its recipient",
    async () => {
      const k = randomUUID();
      const first = await invite(a, team, b.email.toUpperCase(), "member", k);
      const retry = await invite(a, team, b.email, "member", k);
      assert.equal(first.error, null);
      assert.equal(retry.data.id, first.data.id);
      assert.notEqual(retry.data.token, first.data.token);
      assert.equal(code(await invite(a, team, b.email, "admin", k)), "23505");
      assert.equal(
        sql(
          `select count(*)||':'||bool_and(octet_length(token_hash)=32) from adme_teams.invites where team_id='${team}'`,
        ),
        "1:true",
      );
      assert.equal(
        sql(
          `select count(*) from adme_teams.invites where token_hash=convert_to('${retry.data.token}','UTF8')`,
        ),
        "0",
      );
      assert.equal(code(await accept(b, first.data.token)), "PT404");
      assert.equal(code(await accept(c, retry.data.token)), "PT404");
      token = retry.data.token;
      assert.equal((await accept(b, token)).data, team);
      assert.equal((await accept(b, token)).data, team);
      assert.equal(code(await accept(c, token)), "PT404");
      assert.equal(code(await invite(a, team, b.email)), "23505");
    },
  );

  await check("expired invites and malformed tokens are refused", async () => {
    const r = await invite(a, team, d.email);
    sql(
      `update adme_teams.invites set expires_at=now()-interval '1 minute' where id='${r.data.id}'`,
    );
    assert.equal(code(await accept(d, r.data.token)), "PT404");
    assert.equal(code(await accept(d, "not-a-token")), "22023");
  });

  await check(
    "members cannot invite or remove others; invites stay admin-only in the page",
    async () => {
      assert.equal(code(await invite(b, team, c.email)), "42501");
      assert.equal(code(await remove(b, team, a.id)), "42501");
      const [mine] = await page(b);
      assert.deepEqual([mine.role, mine.invites], ["member", []]);
    },
  );

  await check(
    "role change and invite revocation are admin-only, keep one admin and are idempotent",
    async () => {
      const setRole = (u, member, role) =>
        u.db.rpc("team_set_role", {
          p_team: team,
          p_member: member,
          p_role: role,
        });
      const revoke = (u, id) =>
        u.db.rpc("team_revoke_invite", { p_team: team, p_invite: id });
      assert.equal(code(await setRole(b, a.id, "member")), "42501");
      assert.equal(code(await setRole(d, a.id, "member")), "PT404");
      assert.equal(code(await setRole(a, a.id, "member")), "23514");
      assert.equal(code(await setRole(a, b.id, "owner")), "22023");
      assert.equal(code(await setRole(a, d.id, "admin")), "PT404");
      assert.equal((await setRole(a, b.id, "admin")).error, null);
      assert.equal((await setRole(a, b.id, "admin")).error, null);
      assert.equal((await page(b))[0].role, "admin");
      assert.equal((await setRole(a, b.id, "member")).error, null);
      assert.equal((await page(b))[0].role, "member");

      const r = await invite(a, team, d.email);
      assert.equal(code(await revoke(b, r.data.id)), "42501");
      assert.equal(code(await revoke(d, r.data.id)), "PT404");
      assert.equal((await revoke(a, r.data.id)).error, null);
      assert.equal((await revoke(a, r.data.id)).error, null);
      assert.equal(code(await accept(d, r.data.token)), "PT404");
      assert.ok(!(await page(a))[0].invites.some((i) => i.id === r.data.id));
      // The accepted invite is the record of who joined; revoking it changes nothing.
      const used = sql(
        `select id from adme_teams.invites where team_id='${team}' and used_by='${b.id}'`,
      );
      assert.equal((await revoke(a, used)).error, null);
      assert.equal(
        sql(`select count(*) from adme_teams.invites where id='${used}'`),
        "1",
      );
    },
  );

  await check("the last admin cannot leave while members remain", async () => {
    assert.equal(code(await remove(a, team, a.id)), "23514");
  });

  await check(
    "two admins demoting or removing each other at once leave exactly one admin",
    async () => {
      const r = await invite(a, team, c.email, "admin");
      assert.equal((await accept(c, r.data.token)).data, team);
      const demote = (u, member) =>
        u.db.rpc("team_set_role", {
          p_team: team,
          p_member: member,
          p_role: "member",
        });
      const demoted = await Promise.all([demote(a, c.id), demote(c, a.id)]);
      assert.equal(demoted.filter((x) => x.error === null).length, 1);
      assert.deepEqual(
        demoted.map(code).filter((x) => x !== "ok"),
        ["42501"],
      );
      assert.equal(
        sql(
          `select count(*) from adme_teams.members where team_id='${team}' and role='admin'`,
        ),
        "1",
      );
      const [winner, loser] = demoted[0].error === null ? [a, c] : [c, a];
      assert.equal(
        (
          await winner.db.rpc("team_set_role", {
            p_team: team,
            p_member: loser.id,
            p_role: "admin",
          })
        ).error,
        null,
      );
      const results = await Promise.all([
        remove(a, team, c.id),
        remove(c, team, a.id),
      ]);
      assert.equal(results.filter((x) => x.error === null).length, 1);
      assert.equal(
        sql(
          `select count(*) from adme_teams.members where team_id='${team}' and role='admin'`,
        ),
        "1",
      );
    },
  );

  await check("leaving is idempotent", async () => {
    assert.equal((await remove(b, team, b.id)).error, null);
    assert.equal((await remove(b, team, b.id)).error, null);
    assert.deepEqual(await page(b), []);
  });

  await check(
    "account deletion promotes the earliest remaining member; a sole admin dissolves the team",
    async () => {
      const owner = sql(
        `select user_id from adme_teams.members where team_id='${team}' and role='admin'`,
      );
      const r = await invite(owner === a.id ? a : c, team, d.email, "member");
      assert.equal((await accept(d, r.data.token)).data, team);
      assert.equal((await admin.auth.admin.deleteUser(owner)).error, null);
      made.splice(made.indexOf(owner), 1);
      assert.equal(
        sql(
          `select role from adme_teams.members where team_id='${team}' and user_id='${d.id}'`,
        ),
        "admin",
      );
      assert.equal((await remove(d, team, d.id)).error, null);
      assert.equal(
        sql(`select count(*) from adme_teams.teams where id='${team}'`),
        "0",
      );
    },
  );

  await check(
    "linked campaigns: owner-only linking, members read and edit, owner and delete fixed, leaving unlinks",
    async () => {
      const [o, m, x] = [await user(), await user(), await user()];
      const T = (
        await o.db.rpc("team_create", {
          p_name: "D071 캠페인 팀",
          p_key: randomUUID(),
        })
      ).data;
      const r = await invite(o, T, m.email);
      assert.equal((await accept(m, r.data.token)).data, T);
      const draft = async (u, title) =>
        (
          await u.db
            .from("campaigns")
            .insert({ owner_id: u.id, brief: brief(title), status: "draft" })
            .select("id")
            .single()
        ).data?.id ?? assert.fail("campaign insert failed");
      const cid = await draft(o, "D071 팀 캠페인"),
        xid = await draft(x, "D071 외부 캠페인");
      campaigns.push(cid, xid);
      const link = (u, campaign, team) =>
        u.db.rpc("team_link_campaign", { p_campaign: campaign, p_team: team });
      const visible = async (u) =>
        (await u.db.from("campaigns").select("id").eq("id", cid)).data.length;

      assert.equal(await visible(m), 0);
      assert.notEqual(
        code(await o.db.from("campaigns").update({ team_id: T }).eq("id", cid)),
        "ok",
      );
      assert.equal(code(await link(m, cid, T)), "PT404");
      assert.equal(code(await link(x, xid, T)), "PT404");
      assert.equal((await link(o, cid, T)).error, null);
      assert.equal((await link(o, cid, T)).error, null);

      assert.equal(await visible(m), 1);
      assert.equal(await visible(x), 0);
      const edited = await m.db
        .from("campaigns")
        .update({ brief: brief("D071 팀원 수정") })
        .eq("id", cid)
        .select("id");
      assert.equal(edited.data?.length, 1);
      assert.equal(
        sql(`select brief->>'title' from public.campaigns where id='${cid}'`),
        "D071 팀원 수정",
      );
      assert.equal(
        (
          await x.db
            .from("campaigns")
            .update({ brief: brief("탈취") })
            .eq("id", cid)
            .select("id")
        ).data.length,
        0,
      );
      assert.equal(
        code(
          await m.db.from("campaigns").update({ owner_id: m.id }).eq("id", cid),
        ),
        "42501",
      );
      await m.db.from("campaigns").delete().eq("id", cid);
      assert.equal(
        sql(`select owner_id from public.campaigns where id='${cid}'`),
        o.id,
      );
      const [mine] = await page(o),
        [theirs] = await page(m);
      assert.deepEqual(
        [
          mine.campaigns[0].id,
          mine.campaigns[0].mine,
          theirs.campaigns[0].mine,
        ],
        [cid, true, false],
      );

      // A member cannot read the owner's proposals, yet the draft guard still sees them.
      const creator = sql("select id from public.creators order by id limit 1");
      sql(
        `set session_replication_role=replica; update public.campaigns set status='published' where id='${cid}'; insert into public.proposals(campaign_id,creator_id,brand_id,creator_user_id,kind,brief) values('${cid}','${creator}','${o.id}','${x.id}','proposal','D071 진행 중 제안 검증용');`,
      );
      const back = await m.db
        .from("campaigns")
        .update({ status: "draft" })
        .eq("id", cid);
      assert.equal(back.error?.message, "has_active_proposals");
      sql(`delete from public.proposals where campaign_id='${cid}'`);

      // The owner leaving (after handing over admin) unlinks their campaign.
      assert.equal(
        (
          await o.db.rpc("team_set_role", {
            p_team: T,
            p_member: m.id,
            p_role: "admin",
          })
        ).error,
        null,
      );
      assert.equal((await remove(o, T, o.id)).error, null);
      assert.equal(
        sql(
          `select coalesce(team_id::text,'none') from public.campaigns where id='${cid}'`,
        ),
        "none",
      );
      // Still readable because it is published now, but no longer editable by the former teammate.
      assert.equal(
        (
          await m.db
            .from("campaigns")
            .update({ brief: brief("D071 해제 뒤 수정") })
            .eq("id", cid)
            .select("id")
        ).data.length,
        0,
      );
    },
  );
} finally {
  if (campaigns.length)
    sql(
      `delete from public.proposals where campaign_id in ('${campaigns.join("','")}'); delete from public.campaigns where id in ('${campaigns.join("','")}')`,
    );
  for (const id of made) await admin.auth.admin.deleteUser(id);
}
console.log("PASS teams");
