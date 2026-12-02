import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { readSavedYoutube } from "@/lib/saved-youtube";
import { readMySavedCreatorCatalog } from "@/lib/creator-catalog-read";
import { readSavedLists } from "@/lib/saved-lists";
import { SavedYoutubeCard, SavedProfileCard } from "@/components/saved-creators";
import { SavedHeader } from "@/components/saved-tabs";
import { ErrorState } from "@/components/ws-ui";

export const metadata = { title: "저장·후보", robots: { index: false, follow: false } };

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
      <SavedHeader
        active="creators"
        actions={
          <>
            <Link className="button outline small" href="/creators">
              크리에이터 탐색
            </Link>
            <a href="/api/export" className="button outline small">
              후보 CSV 내보내기
            </a>
          </>
        }
        counts={{
          creators: (savedChannels?.length ?? 0) + (savedProfiles?.length ?? 0),
          groups: savedLists?.length,
        }}
      />
      <div className="saved-creator-grid" data-testid="saved-creators">
        {(!savedLists || !savedProfiles) && (
          <ErrorState>저장한 크리에이터를 불러오지 못했습니다</ErrorState>
        )}
        {!savedChannels ? (
          <ErrorState>저장한 YouTube 채널을 불러오지 못했습니다</ErrorState>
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
