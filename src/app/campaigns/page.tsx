import { redirect } from "next/navigation";

// Keep historical bookmarks and search parameters on the canonical paged board.
export default async function Campaigns({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) for (const item of value) query.append(key, item);
    else if (value !== undefined) query.set(key, value);
  }
  redirect("/jobs" + (query.size ? "?" + query.toString() : ""));
}
