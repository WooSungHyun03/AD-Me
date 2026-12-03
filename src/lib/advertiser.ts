import type { SupabaseClient } from "@supabase/supabase-js";

// Signed-in accounts cannot read brand_profiles by owner (column privileges), so the
// caller's own registration comes from the my_brand_account projection.
export async function myAdvertiser(db: SupabaseClient) {
  const { data } = await db.rpc("my_brand_account");
  const account = data as { brand_name?: string; published?: boolean } | null;
  const name = account?.brand_name?.trim() ?? "";
  return { name, registered: Boolean(account?.published && name) };
}
