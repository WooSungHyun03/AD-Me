import { ChannelSearch } from "@/components/discovery-ui";
import {
  ActiveFilterBar,
  CreatorDirectoryList,
  CreatorFilterPanel,
  DirectoryPagination,
} from "@/components/creator-directory";
import { loadYoutubeDirectory } from "@/lib/youtube-directory-cache";
import {
  parseDirectoryFilters,
  queryDirectory,
} from "@/lib/creator-discovery";
import type { FeaturedChannel } from "@/lib/featured-youtube";
import Link from "next/link";
import { Suspense } from "react";
import { ExploreTabs } from "@/components/explore-tabs";
import { configured, currentUser, supabase } from "@/lib/supabase";
import "../features.css";
import "../posting.css";
import "../creator-discovery.css";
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
  let all: FeaturedChannel[] | undefined;
  if (remote) {
    try {
      all = await loadYoutubeDirectory();
    } catch {
      /* Missing configuration/RPC stays visible and recoverable. */
    }
  }
  const user = await currentUser();
  const db = remote ? await supabase() : null;
  const [creatorAccount, savedRows] = await Promise.all([
    user && db
      ? db.from("profiles").select("role").eq("id", user.id).maybeSingle().then((r) => r.data?.role === "creator")
      : false,
    user && db
      ? db.from("saved_youtube_channels").select("channel_id").eq("owner_id", user.id).then((r) => r.data ?? [])
      : [],
  ]);
  const saved = new Set(savedRows.map((row) => row.channel_id as string));
  const filters = parseDirectoryFilters(params);
  const result = all ? queryDirectory(all, filters) : null;
  // A shared link past the last page lands on the last page instead of an empty list.
  const view = result && { ...filters, page: result.page };
  return (
    <>
      <section className="wrap cd-section">
        <div className="section-heading">
          <h2>공개 YouTube 채널</h2>
          {creatorAccount && <Link className="button primary" href="/creators/collab">나와 잘 맞는 크리에이터 찾기</Link>}
          <Link className="button outline" href="/settings/youtube">
            내 채널 등록하기
          </Link>
        </div>
        <div className="cd-layout">
          <CreatorFilterPanel filters={filters} total={all?.length ?? 0} shown={result?.total ?? 0} />
          <div className="cd-main">
            {!result || !view ? (
              <p className="notice" role="alert">
                공개 채널을 불러오지 못했습니다. 연결 또는 검색 조건을
                확인해주세요
              </p>
            ) : (
              <>
                <ActiveFilterBar filters={filters} shown={result.total} total={all?.length ?? 0} />
                {result.items.length ? (
                  <CreatorDirectoryList channels={result.items} saved={saved} signedIn={Boolean(user)} />
                ) : (
                  <p className="empty">
                    검색 조건과 일치하는 공개 채널이 없습니다. 필터를 줄이거나{" "}
                    <Link href="/creators">전체 초기화</Link>해 보세요
                  </p>
                )}
                <DirectoryPagination filters={view} page={result.page} pages={result.pages} />
              </>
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
