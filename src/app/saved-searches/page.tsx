import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase";
import { SavedSearches } from "@/components/saved-searches";
import { SavedHeader } from "@/components/saved-tabs";
import { parseCreatorFilters } from "@/lib/creator-filters";
export default async function SavedSearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await currentUser())) redirect("/login");
  const input = await searchParams,
    params = new URLSearchParams();
  for (const [key, raw] of Object.entries(input))
    for (const value of Array.isArray(raw) ? raw : raw ? [raw] : [])
      params.append(key, value);
  return (
    <>
      <SavedHeader active="searches" />
      <SavedSearches filters={parseCreatorFilters(params)} />
    </>
  );
}
