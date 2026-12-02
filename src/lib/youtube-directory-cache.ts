import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { getConfig } from "./config";
import { readAllYoutubeDirectory } from "./youtube-directory";

/**
 * The public directory is small, so the whole list is cached and filtered in the app.
 * It is public data read with the anonymous key, which keeps the entry shareable across visitors.
 */
// Seconds before the shared list is re-read. Defaults to 5 minutes; the isolated QA server sets a short value.
const revalidateSeconds = (() => {
  const value = Number(process.env.ADME_DIRECTORY_REVALIDATE_SECONDS);
  return Number.isInteger(value) && value >= 1 && value <= 3600 ? value : 300;
})();

export const loadYoutubeDirectory = unstable_cache(
  async () => {
    const config = getConfig().supabase;
    if (!config) throw new Error("Supabase 연결이 준비되지 않았습니다");
    const db = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return readAllYoutubeDirectory(db);
  },
  ["youtube-directory-all-v1"],
  { revalidate: revalidateSeconds, tags: ["youtube-directory"] },
);
