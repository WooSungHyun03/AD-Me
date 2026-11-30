import Link from "next/link";
import { RemoveSavedCreator } from "./remove-saved-creator";
import { UserRound } from "lucide-react";
import { YoutubeImage } from "./youtube-image";
import { SaveYoutubeChannel } from "./save-youtube-channel";
import {
  youtubeCount,
  youtubeMetric,
  type FeaturedChannel,
} from "@/lib/featured-youtube";
import type { PublicCatalogCreator } from "@/lib/creator-public-profile";

export function SavedYoutubeCard({
  id,
  channel,
}: {
  id: string;
  channel: FeaturedChannel | null;
}) {
  return (
    <article className="saved-creator-card" data-testid="saved-creator-card">
      <div className="saved-creator-identity">
        <YoutubeImage src={channel?.metadata?.avatar} kind="avatar" />
        <div>
          <h3>{channel?.title ?? "공개 정보가 없는 채널"}</h3>
          <p>
            {channel?.creator_id ? "채널 소유권 인증" : "YouTube 공개 채널"}
          </p>
        </div>
      </div>
      {channel ? (
        <>
          <dl className="saved-creator-metrics">
            <div>
              <dt>구독자</dt>
              <dd>{youtubeCount(channel.subscriber_count)}</dd>
            </div>
            <div>
              <dt>최근 영상 평균 조회수</dt>
              <dd>{youtubeMetric(channel.average_views, "회")}</dd>
            </div>
          </dl>
          <small>공개 영상 {channel.view_sample_size ?? 0}개 기준</small>
          <Link
            className="discovery-text-link"
            href={"/creators/youtube/" + id}
          >
            채널 상세 보기
          </Link>
        </>
      ) : (
        <p className="muted">
          현재 공개되지 않거나 데이터 갱신이 필요한 채널입니다.
        </p>
      )}
      <SaveYoutubeChannel id={id} saved removeLabel />
    </article>
  );
}

export function SavedProfileCard({
  id,
  creator,
  listId,
}: {
  id: string;
  creator: PublicCatalogCreator | null;
  listId: string;
}) {
  return (
    <article className="saved-creator-card" data-testid="saved-creator-card">
      <div className="saved-creator-identity">
        <span className="saved-creator-avatar" aria-hidden="true">
          <UserRound />
        </span>
        <div>
          <h3>{creator?.name ?? "비공개 처리된 프로필"}</h3>
          <p>{creator?.is_demo ? "협업 기획 프로필" : "AD Me 등록 크리에이터"}</p>
        </div>
      </div>
      {creator && (
        <>
          <p>{creator.categories.join(" · ")}</p>
          <p className="muted">{creator.bio.slice(0, 120)}</p>
          <Link
            className="discovery-text-link"
            href={"/creators/" + encodeURIComponent(id)}
          >
            프로필 보기
          </Link>
        </>
      )}
      <RemoveSavedCreator listId={listId} refId={id} />
    </article>
  );
}
