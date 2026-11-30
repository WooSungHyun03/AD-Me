import { apiRoute, requireContext, failDatabase } from "@/lib/api";
export const DELETE = apiRoute("account.avatar.remove", async () => {
  const c = await requireContext();
  const { error } = await c.db.rpc("set_account_avatar", { p_file: null });
  if (error) failDatabase(error, "프로필 이미지를 해제하지 못했습니다.");
  return Response.json({ ok: true });
});
