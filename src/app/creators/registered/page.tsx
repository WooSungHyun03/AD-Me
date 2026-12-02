import { Suspense } from "react";
import { Catalog } from "@/components/catalog";
import { getConfig } from "@/lib/config";
import { configured, currentUser, supabase } from "@/lib/supabase";
import { publicCreators } from "@/lib/data";
import { readMySavedCreatorCatalog } from "@/lib/creator-catalog-read";
import { parseCreatorFilters } from "@/lib/creator-filters";
import { readFilteredCatalog, type FilteredCatalog } from "@/lib/filtered-catalog";
import "../../features.css";
export const metadata = { title: "등록 크리에이터 검색", robots: { index: false, follow: false } };

// Filterable list of registered profiles with comparison and saving; not linked from the main directory.
export default async function RegisteredCreators({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    for (const v of Array.isArray(value) ? value : value ? [value] : [])
      query.append(key, v);
  const filters = parseCreatorFilters(query),
    remote = configured();
  let initialPage: FilteredCatalog | undefined;
  if (remote) {
    try {
      initialPage = await readFilteredCatalog(await supabase(), filters, getConfig().serviceMode === "test_demo");
    } catch {
      /* Client retry preserves the page and filter inputs. */
    }
  }
  let unavailable = remote && !initialPage;
  const items = remote
    ? (initialPage?.items ?? [])
    : await publicCreators().catch(() => {
        unavailable = true;
        return [];
      });
  let initialSaved: string[] = [];
  if (await currentUser()) {
    try {
      initialSaved = (await readMySavedCreatorCatalog(await supabase())).map((x) => x.creator_id);
    } catch {
      /* Saving errors remain recoverable in the catalogue. */
    }
  }
  return (
    <section id="registered-creators" className="wrap discovery-registered">
      <h1>등록 크리에이터 검색</h1>
      {unavailable && <p className="notice" role="alert">등록 프로필을 불러오지 못했습니다. 잠시 후 다시 시도해주세요</p>}
      <Suspense fallback={<p role="status">검색을 준비하고 있습니다</p>}>
        <Catalog items={items} initialSaved={initialSaved} remote={remote} initialPage={initialPage} initialFilters={filters} />
      </Suspense>
    </section>
  );
}
