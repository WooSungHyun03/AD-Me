import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { getConfig } from "./config";
import { readAllYoutubeDirectory } from "./youtube-directory";

/**
 * The public directory is small, so the whole list is cached and filtered in the app.
 * It is public data read with the anonymous key, which keeps the entry shareable across visitors.
 */
async function readDirectory() {
  const config = getConfig().supabase;
  if (!config) throw new Error("Supabase 연결이 준비되지 않았습니다");
  const db = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return readAllYoutubeDirectory(db);
}

// Seconds before the shared list is re-read (default 5 minutes). "0" disables caching; the isolated
// QA server uses it so a test that changes channels sees them immediately.
const revalidateSeconds = (() => {
  const raw = process.env.ADME_DIRECTORY_REVALIDATE_SECONDS;
  if (raw === "0") return 0;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 3600 ? value : 300;
})();

export const loadYoutubeDirectory =
  revalidateSeconds === 0
    ? readDirectory
    : unstable_cache(readDirectory, ["youtube-directory-all-v1"], {
        revalidate: revalidateSeconds,
        tags: ["youtube-directory"],
      });
