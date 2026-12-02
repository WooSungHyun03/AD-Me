import Link from "next/link";
import { ArrowUpRight, CalendarDays, UsersRound, BadgeCheck } from "lucide-react";
import {
  youtubeCount,
  youtubeMetric,
  type FeaturedChannel,
} from "@/lib/featured-youtube";
import { YoutubeImage } from "./youtube-image";
import { isVerifiedChannel, VERIFIED_BADGE_LABEL } from "@/lib/verified-channels";

const updatedDate = new Intl.DateTimeFormat("ko-KR", {
  month: "short",
  day: "numeric",
  timeZone: "Asia/Seoul",
});

export function YoutubeChannelCards({
  channels,
  lead,
}: {
  channels: FeaturedChannel[];
  lead?: React.ReactNode;
}) {
  return (
    <div className="creator-grid discovery-channel-grid">
      {lead}
      {channels.map((channel) => (
        <Link
          className="creator youtube-directory-card discovery-channel"
          data-testid="youtube-channel"
          key={channel.channel_id}
          href={"/creators/youtube/" + channel.channel_id}
        >
          <div className="discovery-channel-top">
            <YoutubeImage src={channel.metadata?.avatar} kind="avatar" />
            <div>
              <h3>
                {channel.title}
                {isVerifiedChannel(channel) && (
                  <span className="verified-mark" title={VERIFIED_BADGE_LABEL}>
                    <BadgeCheck size={16} aria-hidden="true" />
                    <span className="sr-only">인증 채널</span>
                  </span>
                )}
              </h3>
              <span>YouTube 공개 채널</span>
            </div>
          </div>
          <div className="discovery-channel-metrics">
            <div>
              <span>
                <UsersRound size={14} aria-hidden="true" /> 구독자
              </span>
              <strong>{youtubeCount(channel.subscriber_count)}</strong>
            </div>
            <div>
              <span>최근 영상 평균 조회수</span>
              <strong>{youtubeMetric(channel.average_views, "회")}</strong>
              <small>공개 영상 {channel.view_sample_size ?? 0}개 기준</small>
            </div>
            <div>
              <span>
                <CalendarDays size={14} aria-hidden="true" /> 최근 갱신
              </span>
              <strong>
                {updatedDate.format(new Date(channel.fetched_at))}
              </strong>
            </div>
          </div>
          <span className="discovery-channel-cta">
            채널 상세 보기 <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </Link>
      ))}
    </div>
  );
}
