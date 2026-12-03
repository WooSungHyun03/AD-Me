import { AffinityExplorer, type AffinityCandidate } from "./affinity-explorer";
import { currentUser, configured, supabase } from "@/lib/supabase";
import { publicCreators } from "@/lib/data";
import { readYoutubeDirectory } from "@/lib/youtube-directory";
import { isVerifiedChannel } from "@/lib/verified-channels";
import type { FeaturedChannel } from "@/lib/featured-youtube";
import type { AffinityProfile } from "@/lib/creator-affinity";
import {
  publicTopicOptions,
  publishedTopicMatch,
} from "@/lib/public-youtube-topics";

// Up to three directory pages (72 channels, largest first) form the candidate pool.
async function directoryPool(db: Awaited<ReturnType<typeof supabase>>) {
  const items: FeaturedChannel[] = [];
  const query = new URLSearchParams();
  for (let page = 0; page < 3; page++) {
    const result = await readYoutubeDirectory(db, query).catch(() => null);
    if (!result) break;
    items.push(...result.items);
    if (!result.nextCursor) break;
    query.set("yt-cursor", result.nextCursor);
  }
  return items;
}

export async function CreatorCollabExperience({ forceCreator = false }: { forceCreator?: boolean }) {
  const user = await currentUser();
  const db = user ? await supabase() : null;
  let role = "";
  let initial: AffinityProfile = { categories: [], vibes: [], formats: [] };
  let ownId: string | null = null;
  if (user && db) {
    const [{ data: account }, { data: own }] = await Promise.all([
      db.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      db
        .from("creators")
        .select("id,profile")
        .eq("owner_id", user.id)
        .maybeSingle(),
    ]);
    role = account?.role ?? "";
    if (
      own &&
      own.profile &&
      typeof own.profile === "object" &&
      !Array.isArray(own.profile)
    ) {
      const profile = own.profile as Record<string, unknown>;
      const list = (key: string) =>
        Array.isArray(profile[key])
          ? profile[key]
              .filter((item): item is string => typeof item === "string")
              .slice(0, 8)
          : [];
      initial = {
        categories: list("categories"),
        vibes: list("vibes"),
        formats: list("formats"),
        followers:
          typeof profile.followers === "number" && !profile.is_demo
            ? profile.followers
            : null,
      };
      ownId = typeof own.id === "string" ? own.id : null;
      if (ownId) {
        const { data: publicOwn } = await db.rpc("creator_public_one", {
          p_ref: ownId,
        });
        if (
          publicOwn &&
          typeof publicOwn === "object" &&
          "seed_id" in publicOwn &&
          typeof publicOwn.seed_id === "string"
        )
          ownId = publicOwn.seed_id;
      }
    }
  }

  const isCreator = forceCreator || role === "creator";
  let candidates: AffinityCandidate[] = [];
  if (isCreator) {
    const [registered, directory] = await Promise.all([
      publicCreators().catch(() => []),
      configured() ? directoryPool(await supabase()) : Promise.resolve([]),
    ]);
    candidates = registered
      .filter(
        (creator) =>
          creator.seed_id !== ownId &&
          !creator.is_demo &&
          creator.data_source === "owner_registration",
      )
      .map((creator) => ({
        id: creator.seed_id,
        name: creator.name,
        categories: creator.categories,
        vibes: creator.vibes,
        formats: creator.formats,
        followers: creator.followers,
        registered: true,
        verified: true,
        href: `/creators/${encodeURIComponent(creator.seed_id)}`,
      }));
    for (const channel of directory) {
      if (channel.creator_id) continue;
      const topics = Object.keys(publicTopicOptions).filter((topic) =>
        publishedTopicMatch(
          channel.metadata?.topics ?? [],
          topic as keyof typeof publicTopicOptions,
        ),
      );
      candidates.push({
        id: channel.channel_id,
        name: channel.title,
        categories: topics,
        vibes: [],
        formats: [],
        followers: channel.subscriber_count,
        registered: false,
        verified: isVerifiedChannel(channel),
        href: `/creators/youtube/${encodeURIComponent(channel.channel_id)}`,
      });
    }
  }
  return (
    <AffinityExplorer
      candidates={candidates}
      initial={initial}
      isCreator={isCreator}
      canReview={role === "creator" || role === "brand"}
      signedIn={Boolean(user)}
      embedded={forceCreator}
    />
  );
}
