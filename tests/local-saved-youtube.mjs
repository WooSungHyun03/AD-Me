import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  localClient,
  localRuntime,
  sql,
  createConfirmedLocalUser,
} from "./support/local-qa.mjs";
import {
  qaSignupConsent,
  enableLocalConsent,
} from "./support/consent-fixture.mjs";
localRuntime();
enableLocalConsent();
const admin = localClient(localRuntime().SERVICE_ROLE_KEY),
  users = [];
try {
  const dbs = [];
  for (let n = 0; n < 2; n++) {
    const email = `saved-projection-${randomUUID()}@example.test`,
      password = randomUUID() + "Aa!";
    const user = await createConfirmedLocalUser(email, password, {
      ...qaSignupConsent,
      role: "brand",
      name: "저장 목록 QA",
    });
    users.push(user.id);
    const db = localClient();
    assert.equal(
      (await db.auth.signInWithPassword({ email, password })).error,
      null,
    );
    dbs.push(db);
  }
  sql(
    `insert into public.saved_youtube_channels(owner_id,channel_id) select '${users[0]}','UC'||lpad(n::text,22,'0') from generate_series(1,55)n;`,
  );
  const result = await dbs[0].rpc("my_saved_youtube_channels");
  assert.equal(result.error, null);
  assert.equal(
    result.data.length,
    55,
    "all saved IDs, including outside the former top-50 cap",
  );
  assert.equal(
    result.data.filter((x) => x.channel === null).length,
    55,
    "unpublished IDs disclose no source data",
  );
  assert.deepEqual(Object.keys(result.data[0]).sort(), [
    "channel",
    "channel_id",
  ]);
  assert.deepEqual(
    (await dbs[1].rpc("my_saved_youtube_channels")).data,
    [],
    "foreign saved IDs hidden",
  );
  assert.ok(
    (await localClient().rpc("my_saved_youtube_channels")).error,
    "anonymous execute denied",
  );
  const remove = await dbs[0]
    .from("saved_youtube_channels")
    .delete()
    .eq("channel_id", result.data[0].channel_id);
  assert.equal(remove.error, null);
  assert.equal((await dbs[0].rpc("my_saved_youtube_channels")).data.length, 54);
  assert.equal(
    (
      await dbs[0]
        .from("saved_youtube_channels")
        .delete()
        .eq("channel_id", result.data[0].channel_id)
    ).error,
    null,
    "removal retry is idempotent",
  );
  console.log(
    "PASS complete 55-row own projection, hidden-source DTO, foreign/anonymous denial and removal retry",
  );
} finally {
  for (const id of users)
    assert.equal((await admin.auth.admin.deleteUser(id)).error, null);
}
