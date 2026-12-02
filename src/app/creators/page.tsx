import { ChannelSearch, PublicChannelFilters } from "@/components/discovery-ui";
import {
  readYoutubeDirectory,
  type YoutubeDirectoryPage,
} from "@/lib/youtube-directory";
import { YoutubeChannelCards } from "@/components/featured-youtube";
import Link from "next/link";
import { Suspense } from "react";
import { ExploreTabs } from "@/components/explore-tabs";
import { getConfig } from "@/lib/config";
import { VerifiedCreatorCards, type VerifiedCreator } from "@/components/verified-creator-cards";
import { configured, currentUser, supabase } from "@/lib/supabase";
import "../features.css";
import "../posting.css";
export const metadata = {
  title: "크리에이터 탐색",
  alternates: { canonical: "/creators" },
};

export default async function Creators({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    for (const v of Array.isArray(value) ? value : value ? [value] : [])
      query.append(key, v);
  const params = query;
  return (
    <>
      <section className="discovery-hero discovery-hero--compact figma-discovery-hero">
        <div className="wrap discovery-hero-inner">
          <ExploreTabs active="creators"/>
          <p className="figma-eyebrow">DISCOVER YOUR NEXT PARTNER</p>
          <h1>우리 브랜드다운 유튜버, 여기서</h1>
          <p>공식 YouTube 데이터로 채널과 최근 공개 영상을 확인하세요</p>
          <ChannelSearch query={params.get("q") ?? ""} params={params} />
        </div>
      </section>
      <Suspense
        fallback={
          <section className="wrap discovery-results" aria-live="polite">
            <p>공개 채널과 등록 프로필을 불러오는 중입니다</p>
          </section>
        }
      >
        <CreatorResults params={params} />
      </Suspense>
    </>
  );
}

async function CreatorResults({ params }: { params: URLSearchParams }) {
  const remote = configured();
  let featured: YoutubeDirectoryPage | undefined;
  if (remote) {
    try {
      featured = await readYoutubeDirectory(await supabase(), params);
    } catch {
      /* Missing configuration/RPC and invalid cursors remain visible and recoverable. */
    }
  }
  const user = await currentUser();
  const creatorAccount = user
    ? (await (await supabase()).from("profiles").select("role").eq("id", user.id).maybeSingle()).data?.role === "creator"
    : false;
  // Verified creators lead the first page; a name search narrows them, topic/size filters apply to channels only.
  let verified: VerifiedCreator[] = [];
  if (remote && !params.has("yt-cursor") && !params.has("yt-topic") && !params.has("subscribers")) {
    try {
      const { data } = await (await supabase()).rpc("featured_creators", { p_limit: 24 });
      if (Array.isArray(data)) verified = data as VerifiedCreator[];
    } catch {
      /* The leading cards are optional. */
    }
    const q = (params.get("q") ?? "").trim().toLowerCase();
    if (q) verified = verified.filter(({ creator }) => creator.name.toLowerCase().includes(q));
  }
  const verifiedChannels = new Set(verified.map((v) => v.channelId).filter(Boolean));
  const channels = (featured?.items ?? []).filter((channel) => !verifiedChannels.has(channel.channel_id));
  const firstQuery = new URLSearchParams(params);
  firstQuery.delete("yt-cursor");
  const nextQuery = new URLSearchParams(firstQuery);
  if (featured?.nextCursor) nextQuery.set("yt-cursor", featured.nextCursor);
  return (
    <>
      <section className="wrap discovery-results figma-directory-results">
        <div className="section-heading">
          <h2>공개 YouTube 채널</h2>
          {creatorAccount && <Link className="button primary" href="/creators/collab">나와 잘 맞는 크리에이터 찾기</Link>}
          <Link className="button outline" href="/settings/youtube">
            내 채널 등록하기
          </Link>
        </div>
        <div className="figma-discovery-layout">
          <aside aria-label="공개 채널 필터">
            <details open className="figma-discovery-filters">
              <summary>상세 필터</summary>
              <PublicChannelFilters
                params={params}
                count={featured?.total ?? null}
              />
            </details>
          </aside>
          <div>
            {!featured ? (
              <p className="notice" role="alert">
                공개 채널을 불러오지 못했습니다. 연결 또는 검색 조건을
                확인해주세요
              </p>
            ) : channels.length || verified.length ? (
              <YoutubeChannelCards channels={channels} lead={<VerifiedCreatorCards creators={verified} />} />
            ) : (
              <p className="empty">
                검색 조건과 일치하는 공개 채널이 없습니다
              </p>
            )}
            {(params.has("yt-cursor") || featured?.nextCursor) && (
              <nav aria-label="공개 채널 페이지" className="inline discovery-pagination">
                {params.has("yt-cursor") && (
                  <Link
                    className="button outline"
                    href={"/creators?" + firstQuery}
                  >
                    첫 페이지
                  </Link>
                )}
                {featured?.nextCursor && (
                  <Link
                    className="button outline"
                    href={"/creators?" + nextQuery}
                  >
                    다음 채널
                  </Link>
                )}
              </nav>
            )}
            <div className="figma-discovery-next">
              <h3>검색 조건만으로는 아쉽다면?</h3>
              <p>
                상품 설명과 광고 목표를 적고, 조건에 맞는 후보와 추천 근거를
                확인하세요
              </p>
              <Link className="button primary" href="/recommendations">
                추천 조건 알아보기
              </Link>
            </div>
          </div>
        </div>
      </section>
      <section className="wrap creator-join">
        <h2>유튜브 채널을 운영하고 있다면</h2>
        <p>구독자 수와 상관없이 채널을 등록하고 소유권을 인증하면, 인증 배지와 함께 광고주에게 소개돼요</p>
        <Link className="button primary" href="/settings/youtube">크리에이터로 등록하기</Link>
      </section>
    </>
  );
}
