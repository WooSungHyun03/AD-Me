import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { featuredChannelSchema, youtubeChannelId } from "./featured-youtube";

export const savedYoutubeSchema = z
  .array(
    z.strictObject({
      channel_id: youtubeChannelId,
      channel: featuredChannelSchema.nullable(),
    }),
  )
  .refine((rows) =>
    rows.every(
      (row) => !row.channel || row.channel_id === row.channel.channel_id,
    ),
  );

export async function readSavedYoutube(db: Pick<SupabaseClient, "rpc">) {
  const { data, error } = await db.rpc("my_saved_youtube_channels");
  const parsed = savedYoutubeSchema.safeParse(data);
  return error || !parsed.success ? null : parsed.data;
}
