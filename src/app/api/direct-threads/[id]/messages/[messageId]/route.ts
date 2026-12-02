import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, requireContext } from "@/lib/api";
import { BUCKET, storageAdmin } from "@/lib/uploads";

// Deletes one of the caller's own messages (the body is replaced for both sides).
export const DELETE = apiRoute("direct-threads.message.delete", async (req) => {
  const c = await requireContext();
  const id = new URL(req.url).pathname.split("/").filter(Boolean).at(-1) ?? "";
  if (!z.uuid().safeParse(id).success) fail("메시지를 찾을 수 없습니다", 404);
  // Remember the attachment objects first: deleting the message removes their rows.
  const admin = storageAdmin();
  const files = admin ? await admin.from("conversation_files").select("path").eq("message_id", id) : { data: [] as { path: string }[] };
  const { error } = await c.db.rpc("direct_message_delete", { p_message: id });
  if (error?.code === "42501") fail("내가 보낸 메시지만 삭제할 수 있습니다", 403);
  if (error) failDatabase(error, "메시지를 삭제하지 못했습니다");
  if (admin && files.data?.length) await admin.storage.from(BUCKET).remove(files.data.map((row) => row.path));
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
});
