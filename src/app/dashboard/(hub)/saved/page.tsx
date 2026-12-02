import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { readSavedYoutube } from "@/lib/saved-youtube";
import { readMySavedCreatorCatalog } from "@/lib/creator-catalog-read";
import { readSavedLists } from "@/lib/saved-lists";
import { SavedYoutubeCard, SavedProfileCard } from "@/components/saved-creators";

export const metadata = { title: "저장한 크리에이터", robots: { index: false, follow: false } };

export default async function WorkspaceSaved() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await supabase();
  const [savedLists, savedChannels, savedProfiles] = await Promise.all([
    readSavedLists(db),
    readSavedYoutube(db),
    readMySavedCreatorCatalog(db).catch(() => null),
  ]);
  const savedList = savedLists?.find((l) => l.is_default);
  return (
    <>
      <div className="ws-head">
        <div>
          <span className="figma-eyebrow">저장</span>
          <h1>저장한 크리에이터</h1>
          <p>관심 있는 채널과 크리에이터를 모아 비교해보세요</p>
        </div>
        <div className="inline">
          <Link className="button outline small" href="/lists">
            후보 그룹
          </Link>
          <Link className="button outline small" href="/saved-searches">
            저장 검색
          </Link>
          <a href="/api/export" className="button outline small">
            후보 CSV 내보내기
          </a>
        </div>
      </div>
      <div className="saved-creator-grid" data-testid="saved-creators">
        {(!savedLists || !savedProfiles) && (
          <p role="alert">저장한 크리에이터를 불러오지 못했습니다</p>
        )}
        {!savedChannels ? (
          <p role="alert">저장한 YouTube 채널을 불러오지 못했습니다</p>
        ) : null}
        {savedChannels?.map(({ channel_id, channel }) => (
          <SavedYoutubeCard key={channel_id} id={channel_id} channel={channel} />
        ))}
        {savedList &&
          savedProfiles?.map((row) => (
            <SavedProfileCard
              key={row.creator_id}
              id={row.creator_id}
              creator={row.creator}
              listId={savedList.id}
            />
          ))}
        {savedChannels &&
          savedProfiles &&
          !savedChannels.length &&
          !savedProfiles.length && (
            <div className="saved-creator-empty">
              <p>아직 저장한 크리에이터가 없습니다</p>
              <Link className="button primary" href="/creators">
                크리에이터 탐색하기
              </Link>
            </div>
          )}
      </div>
    </>
  );
}
