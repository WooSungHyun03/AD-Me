import { z } from "zod";
import {
  apiRoute,
  fail,
  failDatabase,
  parseBody,
  requireContext,
} from "@/lib/api";
import { teamInviteSchema, teamPageSchema } from "@/lib/teams";

const response = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function brand() {
  const c = await requireContext();
  if (c.role !== "brand") fail("브랜드 계정에서 이용해주세요.", 403);
  return c;
}
// Each RPC raises a few known codes; pick the customer message by code, never forward database text.
function refuse(
  error: { code: string; details?: string },
  messages: Record<string, string>,
  fallback: string,
): never {
  return failDatabase(error, messages[error.code] ?? fallback);
}
const role = z.enum(["admin", "member"]);
const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    name: z.string().trim().min(2).max(60),
    key: z.uuid(),
  }),
  z.strictObject({
    action: z.literal("invite"),
    teamId: z.uuid(),
    email: z.email().max(254),
    role,
    key: z.uuid(),
  }),
  z.strictObject({
    action: z.literal("accept"),
    token: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  z.strictObject({
    action: z.literal("remove"),
    teamId: z.uuid(),
    memberId: z.uuid(),
  }),
  z.strictObject({
    action: z.literal("role"),
    teamId: z.uuid(),
    memberId: z.uuid(),
    role,
  }),
  z.strictObject({
    action: z.literal("link"),
    campaignId: z.uuid(),
    teamId: z.uuid().nullable(),
  }),
  z.strictObject({
    action: z.literal("revoke"),
    teamId: z.uuid(),
    inviteId: z.uuid(),
  }),
]);
const INVITE_UNAVAILABLE =
  "초대가 만료되었거나 이미 사용되었거나, 지금 로그인한 계정의 이메일로 받은 초대가 아닙니다.";

export const GET = apiRoute("teams.get", async () => {
  const c = await brand();
  const { data, error } = await c.db.rpc("team_page");
  if (error) refuse(error, {}, "팀 정보를 불러오지 못했습니다.");
  const parsed = teamPageSchema.safeParse(data);
  if (!parsed.success) fail("팀 정보를 확인하지 못했습니다.", 503);
  // The owner's own campaigns, for the link picker (RLS also returns team and published rows, so filter by owner).
  const own = await c.db
    .from("campaigns")
    .select("id,brief,team_id")
    .eq("owner_id", c.user.id)
    .eq("is_demo", false)
    .order("created_at", { ascending: false })
    .limit(100);
  if (own.error) refuse(own.error, {}, "팀 정보를 불러오지 못했습니다.");
  return response({
    teams: parsed.data,
    campaigns: own.data.map((row) => ({
      id: row.id,
      title: String(row.brief?.title ?? "").trim() || "제목 없음",
      teamId: row.team_id,
    })),
  });
});

export const POST = apiRoute("teams.command", async (req) => {
  const c = await brand(),
    p = await parseBody(req, command, "입력한 내용을 확인해주세요.");
  if (p.action === "create") {
    const { data, error } = await c.db.rpc("team_create", {
      p_name: p.name,
      p_key: p.key,
    });
    if (error)
      refuse(
        error,
        {
          "23514": "팀은 한 계정당 5개까지 참여할 수 있습니다.",
          "23505":
            "같은 요청이 다른 이름으로 접수되었습니다. 새로고침 후 다시 시도해주세요.",
        },
        "팀을 만들지 못했습니다.",
      );
    return response({ id: z.uuid().parse(data) }, 201);
  }
  if (p.action === "invite") {
    const { data, error } = await c.db.rpc("team_invite", {
      p_team: p.teamId,
      p_email: p.email,
      p_role: p.role,
      p_key: p.key,
    });
    if (error)
      refuse(
        error,
        {
          "42501": "팀 관리자만 초대할 수 있습니다.",
          PT404: "팀을 찾을 수 없습니다.",
          "23505":
            "이미 팀에 있는 이메일이거나, 같은 요청이 다른 내용으로 접수되었습니다.",
          "23514":
            "팀 인원(20명) 또는 대기 중인 초대(50건) 한도에 도달했습니다.",
        },
        "초대 링크를 만들지 못했습니다.",
      );
    const parsed = teamInviteSchema.safeParse(data);
    if (!parsed.success) fail("초대 응답을 확인하지 못했습니다.", 503);
    return response(parsed.data, 201);
  }
  if (p.action === "accept") {
    const { data, error } = await c.db.rpc("team_accept", {
      p_token: p.token,
    });
    if (error)
      refuse(
        error,
        {
          PT404: INVITE_UNAVAILABLE,
          "22023": INVITE_UNAVAILABLE,
          "23514": "팀 인원 한도(20명)에 도달해 참여할 수 없습니다.",
        },
        "초대를 수락하지 못했습니다.",
      );
    return response({ id: z.uuid().parse(data) });
  }
  if (p.action === "role") {
    const { error } = await c.db.rpc("team_set_role", {
      p_team: p.teamId,
      p_member: p.memberId,
      p_role: p.role,
    });
    if (error)
      refuse(
        error,
        {
          "42501": "팀 관리자만 역할을 바꿀 수 있습니다.",
          PT404: "팀 또는 구성원을 찾을 수 없습니다.",
          "23514":
            "팀에는 관리자가 한 명 이상 있어야 합니다. 다른 구성원을 먼저 관리자로 지정해주세요.",
        },
        "역할을 바꾸지 못했습니다.",
      );
    return response({ ok: true });
  }
  if (p.action === "link") {
    const { error } = await c.db.rpc("team_link_campaign", {
      p_campaign: p.campaignId,
      p_team: p.teamId,
    });
    if (error)
      refuse(
        error,
        { PT404: "내 캠페인과 내가 속한 팀만 연결할 수 있습니다." },
        "캠페인 공유를 변경하지 못했습니다.",
      );
    return response({ ok: true });
  }
  if (p.action === "revoke") {
    const { error } = await c.db.rpc("team_revoke_invite", {
      p_team: p.teamId,
      p_invite: p.inviteId,
    });
    if (error)
      refuse(
        error,
        {
          "42501": "팀 관리자만 초대를 철회할 수 있습니다.",
          PT404: "팀을 찾을 수 없습니다.",
        },
        "초대를 철회하지 못했습니다.",
      );
    return response({ ok: true });
  }
  const { error } = await c.db.rpc("team_remove", {
    p_team: p.teamId,
    p_member: p.memberId,
  });
  if (error)
    refuse(
      error,
      {
        "42501": "팀 관리자만 다른 구성원을 내보낼 수 있습니다.",
        PT404: "팀을 찾을 수 없습니다.",
        "23514":
          "다른 구성원이 있는 동안 마지막 관리자는 나갈 수 없습니다. 다른 관리자를 먼저 초대해주세요.",
      },
      "구성원을 변경하지 못했습니다.",
    );
  return response({ ok: true });
});
