import { NextResponse } from "next/server";
import { apiRoute, fail, requireContext } from "@/lib/api";
import { readMySavedCreatorCatalog } from "@/lib/creator-catalog-read";

/** Recipients a user already saved: saved creators for both roles, plus saved advertisers and collaboration posts for creators. */
export const GET = apiRoute("outreach.sources.get", async () => {
  const context = await requireContext();
  if (context.role !== "creator" && context.role !== "brand") return fail("광고주 또는 인플루언서 계정에서 이용할 수 있습니다", 403);
  const saved = await readMySavedCreatorCatalog(context.db).catch(() => []);
  const creators = saved.flatMap((row) => (row.creator ? [{ kind: "creator" as const, id: row.creator_id, name: row.creator.name }] : []));
  let interests: { kind: "brand" | "collab"; id: string; name: string }[] = [];
  let interestsReady = true;
  if (context.role === "creator") {
    const { data, error } = await context.db.from("creator_interests").select("kind,ref,label").order("created_at", { ascending: false }).limit(200);
    if (error) interestsReady = false;
    else interests = (data ?? []).map((row) => ({ kind: row.kind as "brand" | "collab", id: String(row.ref), name: String(row.label) }));
  }
  return NextResponse.json({ role: context.role, creators, interests, interestsReady }, { headers: { "Cache-Control": "private, no-store" } });
});
