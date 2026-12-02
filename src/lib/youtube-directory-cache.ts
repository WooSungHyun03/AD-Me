import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { getConfig } from "./config";
import { readAllYoutubeDirectory } from "./youtube-directory";

/**
 * The public directory is small, so the whole list is cached and filtered in the app.
 * It is public data read with the anonymous key, which keeps the entry shareable across visitors.
 */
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
  { revalidate: 300, tags: ["youtube-directory"] },
);
