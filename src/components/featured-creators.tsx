import Link from "next/link";
import { BadgeCheck, Flame } from "lucide-react";

export type SpotlightCreator = {
  creator: {
    seed_id: string;
    name: string;
    bio: string;
    categories: string[];
    formats: string[];
    price_min_krw: number | null;
    is_demo: boolean;
  };
  verified: boolean;
  hot: boolean;
};

// Verified and HOT creators shown first, above the public YouTube channel directory.
export function FeaturedCreators({ creators }: { creators: SpotlightCreator[] }) {
  if (!creators.length) return null;
  return (
    <section className="spotlight" aria-labelledby="spotlight-title">
      <div className="spotlight-head">
        <h3 id="spotlight-title">HOT · 인증 크리에이터</h3>
        <p>채널 소유권을 확인했거나 HOT 이용권으로 소개되는 크리에이터예요</p>
      </div>
      <ul className="spotlight-grid">
        {creators.map(({ creator, verified, hot }) => (
          <li key={creator.seed_id}>
            <Link className={`spotlight-card${hot ? " hot" : ""}`} href={`/creators/${creator.seed_id}`} data-testid="spotlight-creator">
              <span className="spotlight-avatar" aria-hidden="true">{Array.from(creator.name)[0]}</span>
              <span className="spotlight-copy">
                <strong>{creator.name}</strong>
                <span className="spotlight-badges">
                  {verified && <b className="posting-badge verified"><BadgeCheck size={13} aria-hidden="true" /> 인증</b>}
                  {hot && <b className="posting-badge hot"><Flame size={13} aria-hidden="true" /> HOT</b>}
                  {creator.is_demo && <b className="posting-badge example">예시 프로필</b>}
                </span>
                <small>{creator.categories.join(" · ")}{creator.formats[0] ? ` · ${creator.formats[0]}` : ""}</small>
                <em>{creator.bio}</em>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
