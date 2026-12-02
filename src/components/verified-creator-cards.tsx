import Link from "next/link";
import { ArrowUpRight, BadgeCheck, UsersRound } from "lucide-react";
import { youtubeCount } from "@/lib/featured-youtube";

export type VerifiedCreator = {
  creator: {
    seed_id: string;
    name: string;
    handle: string;
    bio: string;
    categories: string[];
    followers: number | null;
    is_demo: boolean;
  };
  channelId: string | null;
};

// Verified creators lead the public channel grid in the same card format as the channels.
export function VerifiedCreatorCards({ creators }: { creators: VerifiedCreator[] }) {
  return (
    <>
      {creators.map(({ creator }) => (
        <Link
          className="creator youtube-directory-card discovery-channel verified-creator-card"
          data-testid="verified-creator"
          key={creator.seed_id}
          href={`/creators/${encodeURIComponent(creator.seed_id)}`}
        >
          <div className="discovery-channel-top">
            <span className="verified-avatar" aria-hidden="true">{Array.from(creator.name)[0]}</span>
            <div>
              <h3>{creator.name}</h3>
              <p>
                <span className="posting-badge verified"><BadgeCheck size={13} aria-hidden="true" /> 인증</span>
                {creator.is_demo && <span className="posting-badge example">예시 프로필</span>}
              </p>
            </div>
          </div>
          <p className="verified-bio">{creator.bio}</p>
          <div className="discovery-channel-metrics">
            <div>
              <span><UsersRound size={14} aria-hidden="true" /> 구독자</span>
              <strong>{typeof creator.followers === "number" ? youtubeCount(creator.followers) : "비공개"}</strong>
              {creator.is_demo && <small>예시 수치</small>}
            </div>
            <div>
              <span>분야</span>
              <strong>{creator.categories.slice(0, 2).join(" · ")}</strong>
            </div>
          </div>
          <span className="discovery-channel-cta">
            크리에이터 상세 보기 <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </Link>
      ))}
    </>
  );
}
