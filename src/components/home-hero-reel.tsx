import Image from "next/image";
import Link from "next/link";
import { featuredYoutube } from "@/lib/featured-youtube";
import { youtubeCount } from "@/lib/featured-youtube";
import "./home-hero-reel.css";

type Tile = { key: string; href: string; thumb: string; channel: string; avatar?: string; subs: string; title: string };

async function tiles(): Promise<Tile[]> {
  try {
    const { items } = await featuredYoutube("", null, 24);
    const out: Tile[] = [];
    for (const c of items) {
      for (const v of c.videos.filter((x) => x.thumbnail).slice(0, 2)) {
        out.push({
          key: `${c.channel_id}-${v.id}`,
          href: `/creators/youtube/${c.channel_id}`,
          thumb: v.thumbnail!,
          channel: c.title,
          avatar: c.metadata?.avatar,
          subs: c.subscriber_count ? `구독자 ${youtubeCount(c.subscriber_count)}` : "YouTube 공개 채널",
          title: v.title,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

function Card({ t, hidden, eager }: { t: Tile; hidden?: boolean; eager?: boolean }) {
  return (
    <Link href={t.href} className="hr-tile" aria-hidden={hidden || undefined} tabIndex={hidden ? -1 : undefined} aria-label={hidden ? undefined : `${t.channel} 채널 보기`}>
      {/* Official YouTube thumbnails, shown at fixed 16:9 so nothing shifts while loading. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={t.thumb} alt="" width={320} height={180} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" />
      <span className="hr-chip">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {t.avatar ? <img src={t.avatar} alt="" width={28} height={28} loading="lazy" referrerPolicy="no-referrer" /> : <i aria-hidden="true" />}
        <b>{t.channel}</b>
        <small>{t.subs}</small>
      </span>
    </Link>
  );
}

const fallback = ["/photos/hero-creator.webp", "/photos/creator-filming.webp", "/photos/brand-desk.webp"];

export async function HomeHeroReel() {
  const all = await tiles();
  if (all.length < 9) {
    return (
      <div className="hr-fallback" aria-hidden="true">
        {fallback.map((src, i) => (
          <Image key={src} src={src} alt="" width={700} height={525} sizes="(max-width: 900px) 50vw, 320px" priority={i === 0} />
        ))}
      </div>
    );
  }
  const per = Math.min(8, Math.floor(all.length / 3));
  const cols = [0, 1, 2].map((i) => all.slice(i * per, (i + 1) * per));
  return (
    <div className="hr-stage" role="group" aria-label="AD Me에 등록된 YouTube 크리에이터의 공개 영상">
      {cols.map((col, ci) => (
        <div key={ci} className={`hr-col hr-col-${ci}`}>
          <div className="hr-track">
            {col.map((t, i) => <Card key={t.key} t={t} eager={i < 2} />)}
            {col.map((t) => <Card key={`${t.key}-dup`} t={t} hidden />)}
          </div>
        </div>
      ))}
    </div>
  );
}
