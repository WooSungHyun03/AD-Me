import type { Metadata } from "next";
import { AffinityExplorer, type AffinityCandidate } from "./affinity-explorer";
import "./collab.css";
import { currentUser, configured, supabase } from "@/lib/supabase";
import { publicCreators } from "@/lib/data";
import { getConfig } from "@/lib/config";
import { readYoutubeDirectory } from "@/lib/youtube-directory";
import type { AffinityProfile } from "@/lib/creator-affinity";
import {
  publicTopicOptions,
  publishedTopicMatch,
} from "@/lib/public-youtube-topics";

export const metadata: Metadata = {
  title: "나와 잘 맞는 크리에이터 · AD Me",
  robots: { index: false, follow: false },
};

export default async function CreatorCollabPage() {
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

  let candidates: AffinityCandidate[] = [];
  if (role === "creator") {
    const demoMode = getConfig().serviceMode === "test_demo";
    const [registered, directory] = await Promise.all([
      publicCreators().catch(() => []),
      configured()
        ? readYoutubeDirectory(await supabase(), new URLSearchParams()).catch(
            () => null,
          )
        : Promise.resolve(null),
    ]);
    candidates = registered
      .filter(
        (creator) =>
          creator.seed_id !== ownId &&
          (demoMode ||
            (!creator.is_demo && creator.data_source === "owner_registration")),
      )
      .map((creator) => ({
        id: creator.seed_id,
        name: creator.name,
        categories: creator.categories,
        vibes: creator.vibes,
        formats: creator.formats,
        followers: creator.is_demo ? null : creator.followers,
        registered:
          !creator.is_demo && creator.data_source === "owner_registration",
        sourceLabel: creator.is_demo ? "기획 프로필" : undefined,
        href: `/creators/${encodeURIComponent(creator.seed_id)}`,
      }));
    for (const channel of directory?.items ?? []) {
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
        href: `/creators/youtube/${encodeURIComponent(channel.channel_id)}`,
      });
    }
  }
  return (
    <AffinityExplorer
      candidates={candidates}
      initial={initial}
      isCreator={role === "creator"}
      signedIn={Boolean(user)}
    />
  );
}
