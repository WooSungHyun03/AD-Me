import Image from "next/image";
import Link from "next/link";
import { featuredYoutube, youtubeCount } from "@/lib/featured-youtube";
import "./home-hero-reel.css";

type Chan = { id: string; name: string; avatar: string; subs: string };

const size = (url: string, px: number) => url.replace(/=s\d+/, `=s${px}`);

async function channels(): Promise<Chan[]> {
  try {
    const { items } = await featuredYoutube("", null, 24);
    const seen = new Set<string>();
    const out: Chan[] = [];
    for (const c of items) {
      const avatar = c.metadata?.avatar;
      const key = avatar?.replace(/=s\d+.*$/, "");
      if (!avatar || !key || seen.has(c.channel_id) || seen.has(key)) continue;
      seen.add(c.channel_id);
      seen.add(key);
      out.push({ id: c.channel_id, name: c.title, avatar, subs: c.subscriber_count ? `구독자 ${youtubeCount(c.subscriber_count)}` : "YouTube 공개 채널" });
    }
    return out;
  } catch {
    return [];
  }
}

const fallback = ["/photos/hero-creator.webp", "/photos/creator-filming.webp", "/photos/brand-desk.webp"];
const FEATURED = 6;

export async function HomeHeroReel() {
  const all = await channels();
  if (all.length < 9) {
    return (
      <div className="hr-fallback" aria-hidden="true">
        {fallback.map((src, i) => (
          <Image key={src} src={src} alt="" width={700} height={525} sizes="(max-width: 900px) 33vw, 200px" priority={i === 0} />
        ))}
      </div>
    );
  }
  const featured = all.slice(0, FEATURED);
  const floaters = all.slice(FEATURED, FEATURED + 7);
  return (
    <div className="hr-stage" role="group" aria-label="AD Me에 등록된 YouTube 크리에이터">
      {floaters.map((c, i) => (
        <Link key={c.id} href={`/creators/youtube/${c.id}`} className={`hr-fl hr-fl-${i}`} aria-label={`${c.name} 채널 보기`}>
          {/* Official YouTube channel images at a fixed ratio, so nothing shifts while they load. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={size(c.avatar, 240)} alt="" width={240} height={240} loading={i < 3 ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" />
          <span>{c.name}</span>
        </Link>
      ))}
      <div className="hr-feat-wrap">
        {featured.map((c, i) => (
          <Link key={c.id} href={`/creators/youtube/${c.id}`} className="hr-feat" style={{ animationDelay: `${0.7 + i * 3.8}s` }} aria-hidden={i > 0 || undefined} tabIndex={i > 0 ? -1 : undefined} aria-label={`${c.name} 채널 보기`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={size(c.avatar, 480)} alt="" width={480} height={480} loading="eager" decoding="async" referrerPolicy="no-referrer" />
            <span className="hr-cap">
              <b>{c.name}</b>
              <small>{c.subs}</small>
              <i style={{ animationDelay: `${0.7 + i * 3.8}s` }} />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
