import "server-only";
import { getConfig } from "./config";
import { creators } from "./catalog";
import { configured, supabase } from "./supabase";
import { isDemoMode } from "./mode";
import {
  projectPublicCreator,
  type PublicCatalogCreator,
  publicCatalogCreatorSchema,
} from "./creator-public-profile";
import { readPublicCreatorCatalog } from "./creator-catalog-read";
export async function publicCreators(): Promise<PublicCatalogCreator[]> {
  if (!configured() && getConfig().serviceMode === "free_beta")
    throw Error("실제 크리에이터 데이터 연결이 필요합니다");
  if (!configured())
    return creators
      .map((profile) =>
        projectPublicCreator({
          id: profile.seed_id,
          published: profile.published,
          profile,
        }),
      )
      .filter((c) => c !== null);
  const db = await supabase();
  const rows = await readPublicCreatorCatalog(db);
  // Planning/example profiles are never listed against the hosted catalogue; only the explicit isolated
  // TEST mode (D005) keeps its labelled demo records.
  return isDemoMode() ? rows : rows.filter((c) => !c.is_demo);
}
export async function publicCreator(
  reference: string,
): Promise<PublicCatalogCreator | null> {
  if (!configured())
    return (
      (await publicCreators()).find((c) => c.seed_id === reference) ?? null
    );
  const db = await supabase(),
    { data, error } = await db.rpc("creator_public_one", { p_ref: reference });
  if (error) throw Error("프로필을 불러오지 못했습니다");
  if (data === null) return null;
  const creator = publicCatalogCreatorSchema.parse(data);
  return creator.is_demo && !isDemoMode() ? null : creator;
}
