import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { RecommendationBrief } from "@/components/recommendation-brief";
import { YoutubeChannelCards } from "@/components/featured-youtube";
import { CampaignCards } from "@/components/campaign-cards";
import { configured, supabase } from "@/lib/supabase";
import { readYoutubeDirectory } from "@/lib/youtube-directory";
import {
  campaignDirectoryPage,
  campaignSearchInput,
} from "@/lib/marketplace-directory";

export const metadata = { alternates: { canonical: "/" } };

// Live previews are optional: the landing page still renders when a source is down.
async function featuredChannels() {
  if (!configured()) return [];
  try {
    const page = await readYoutubeDirectory(
      await supabase(),
      new URLSearchParams(),
    );
    return page.items.slice(0, 4);
  } catch {
    return [];
  }
}
async function openCampaigns() {
  if (!configured()) return [];
  try {
    const { data, error } = await (
      await supabase()
    ).rpc("campaign_directory_page", {
      p_filters: campaignSearchInput(new URLSearchParams("open=1")),
      p_limit: 3,
    });
    return error ? [] : campaignDirectoryPage.parse(data).items;
  } catch {
    return [];
  }
}

const steps = [
  [
    "상품을 알려주세요",
    "상품 설명과 타깃, 광고 분야, 예산을 입력하면 조건에 맞는 후보를 추려드려요",
  ],
  [
    "채널을 비교하세요",
    "구독자 수와 최근 공개 영상, 협업 조건을 나란히 놓고 살펴보세요",
  ],
  [
    "대화하고 협업하세요",
    "제안을 보내고 1:1 메시지로 일정과 결과물을 함께 정리하세요",
  ],
] as const;

export default async function Home() {
  const [channels, campaigns] = await Promise.all([
    featuredChannels(),
    openCampaigns(),
  ]);
  return (
    <>
      <section className="premium-hero home-hero">
        <div className="figma-width home-hero-grid">
          <div>
            <p className="figma-eyebrow">YOUTUBE CREATORS, BETTER TOGETHER</p>
            <h1>
              브랜드의 다음 장면,
              <br />딱 맞는 크리에이터와
            </h1>
            <p className="home-lead">
              상품을 소개할 YouTube 크리에이터를 찾고, 조건을 비교해 다음
              캠페인을 시작하세요
            </p>
            <div className="figma-actions">
              <Link className="button primary" href="/recommendations">
                추천 조건 입력 <ArrowDown size={16} aria-hidden="true" />
              </Link>
              <Link className="button outline" href="/jobs">
                캠페인 둘러보기 <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <Link className="home-text-link" href="/creators">
                채널 탐색
              </Link>
            </div>
          </div>
          <Image
            className="home-hero-photo"
            src="/photos/hero-creator.webp"
            alt="헤드폰을 쓰고 마이크 앞에서 녹음하는 크리에이터"
            width={1400}
            height={1050}
            sizes="(max-width: 900px) 100vw, 620px"
            priority
          />
        </div>
      </section>

      {channels.length > 0 && (
        <section
          className="figma-width home-section"
          aria-labelledby="home-channels"
        >
          <div className="home-section-head">
            <div>
              <p className="figma-eyebrow">CREATORS</p>
              <h2 id="home-channels">지금 둘러볼 수 있는 YouTube 채널</h2>
              <p>YouTube 공식 공개 데이터를 기준으로 보여드려요</p>
            </div>
            <Link className="button outline" href="/creators">
              전체 크리에이터 보기 <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="home-channels">
            <YoutubeChannelCards channels={channels} />
          </div>
        </section>
      )}

      {campaigns.length > 0 && (
        <section
          className="figma-width home-section"
          aria-labelledby="home-campaigns"
        >
          <div className="home-section-head">
            <div>
              <p className="figma-eyebrow">OPEN CAMPAIGNS</p>
              <h2 id="home-campaigns">지금 모집 중인 캠페인</h2>
              <p>내 채널에 맞는 브랜드 협업을 찾아보세요</p>
            </div>
            <Link className="button outline" href="/jobs">
              캠페인 전체 보기 <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <CampaignCards rows={campaigns} heading="h3" />
        </section>
      )}

      <section className="home-band">
        <div className="figma-width home-section">
          <h2>발견부터 협업까지, 한 흐름으로</h2>
          <ol className="home-steps">
            {steps.map(([title, text], index) => (
              <li key={title}>
                <span aria-hidden="true">{index + 1}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="figma-width home-section" id="recommendation">
        <div className="home-recommend" id="recommend">
          <div>
            <p className="figma-eyebrow">AI MATCHING</p>
            <h2>
              상품을 알려주면,
              <br />
              가능성이 보입니다
            </h2>
            <p>
              광고 분야와 예산을 입력하고 추천 근거까지 확인하세요. 등록한
              상품은 다음 추천에도 이어서 쓸 수 있어요
            </p>
            <Link className="button outline" href="/brand/products">
              상품 등록 <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <RecommendationBrief />
        </div>
      </section>

      <section
        className="figma-width home-section home-audiences"
        aria-label="이용 안내"
      >
        <article>
          <Image
            src="/photos/brand-desk.webp"
            alt="노트북으로 캠페인을 준비하는 모습"
            width={1200}
            height={900}
            sizes="(max-width: 900px) 100vw, 640px"
          />
          <h2>광고주라면</h2>
          <p>캠페인을 등록하고 지원자를 검토한 뒤 바로 대화를 시작하세요</p>
          <Link className="button primary" href="/campaigns/new">
            캠페인 만들기 <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </article>
        <article>
          <Image
            src="/photos/creator-filming.webp"
            alt="카메라로 영상을 촬영하는 크리에이터"
            width={1200}
            height={900}
            sizes="(max-width: 900px) 100vw, 640px"
          />
          <h2>크리에이터라면</h2>
          <p>
            구독자가 적어도 괜찮아요. 내 채널을 등록하고 맞는 캠페인에
            지원하세요
          </p>
          <Link className="button outline" href="/settings/youtube">
            내 채널 등록하기 <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </article>
      </section>

      <section className="figma-width home-section figma-faq">
        <h2>시작 전, 궁금한 이야기</h2>
        <details>
          <summary>YouTube 채널만 연결할 수 있나요?</summary>
          <p>AD Me는 YouTube 채널과의 협업을 지원합니다</p>
        </details>
        <details>
          <summary>추천은 무엇을 바탕으로 하나요?</summary>
          <p>
            입력한 분야와 예산, 확인 가능한 채널 정보 및 협업 조건을 바탕으로
            후보를 보여드립니다
          </p>
        </details>
        <details>
          <summary>무료로 이용할 수 있나요?</summary>
          <p>
            채널 탐색과 AI 추천, 캠페인 초안 작성은 무료로 시작할 수 있어요.
            이용권 구성은 <Link href="/pricing">요금제</Link>에서 확인하세요
          </p>
        </details>
      </section>

      <section className="home-band">
        <div className="figma-width home-closing">
          <h2>다음 캠페인에, 좋은 케미를</h2>
          <Link className="button primary" href="/signup">
            무료로 시작하기 <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
