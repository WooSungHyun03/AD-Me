import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { privateActivityAllowed } from "@/lib/private-activity";
import { supabase } from "@/lib/supabase";
import { readYoutubeDirectory } from "@/lib/youtube-directory";
import { YoutubeChannelCards } from "@/components/featured-youtube";
import { jobsSchema } from "@/app/jobs/model";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "내 활동 공간",
  robots: { index: false, follow: false },
};

export default async function PrivateActivity() {
  if (!(await privateActivityAllowed())) notFound();
  const db = await supabase();
  const [board, directory] = await Promise.all([
    db.rpc("marketplace_board"),
    readYoutubeDirectory(db, new URLSearchParams()),
  ]);
  const parsed = jobsSchema.safeParse(board.data);
  if (board.error || !parsed.success) {
    return (
      <section className="wrap">
        <h1>내 활동 공간</h1>
        <p role="alert">
          캠페인을 불러오지 못했습니다. 잠시 후 새로고침해주세요.
        </p>
      </section>
    );
  }
  const campaigns = parsed.data;
  const brands = new Set(campaigns.map((item) => item.example_brand));
  return (
    <section className="wrap private-activity">
      <p className="figma-eyebrow">MY WORKSPACE</p>
      <h1>협업이 이어지는 공간.</h1>
      <p>
        로그인한 사용자를 위한 활동 공간입니다. 지원 내역은 본인만 확인할 수
        있습니다.
      </p>
      <nav className="account-settings-links" aria-label="활동 메뉴">
        <a href="#active-campaigns">모집 중 캠페인</a>
        <a href="#active-hot">HOT 크리에이터</a>
        <Link href="/pricing">요금제</Link>
        <Link href="/jobs/new">캠페인 만들기</Link>
        <Link href="/dashboard">워크스페이스</Link>
      </nav>
      <dl className="activity-summary">
        <div>
          <dt>함께하는 광고사</dt>
          <dd>{brands.size}곳</dd>
        </div>
        <div>
          <dt>모집 중 캠페인</dt>
          <dd>{campaigns.length}개</dd>
        </div>
        <div>
          <dt>HOT 활성</dt>
          <dd>{Math.min(directory.items.length, 6)}명</dd>
        </div>
      </dl>
      <section id="active-hot">
        <h2>HOT 크리에이터 미리보기</h2>
        <p className="figma-eyebrow">HOT 활성 · 스폰서</p>
        <YoutubeChannelCards channels={directory.items.slice(0, 6)} />
      </section>
      <section id="active-campaigns">
        <h2>지금 함께할 캠페인</h2>
        <ul className="campaign-gallery">
          {campaigns.map((campaign, index) => (
            <li key={campaign.id} className="campaign-gallery-card">
              <Link
                className="campaign-gallery-image"
                aria-label={
                  campaign.brief.title.replace(/^\[가상 예시\]\s*/, "") +
                  " 상세 보기"
                }
                href={
                  campaign.is_example
                    ? "/dashboard/activity/" + campaign.id
                    : "/jobs/" + campaign.id
                }
              >
                <Image
                  src={
                    index % 2
                      ? "/brand/figma/editorial.png"
                      : "/brand/figma/creator-editorial.png"
                  }
                  alt=""
                  width={640}
                  height={400}
                />
                <span className="campaign-status">
                  {campaign.is_example || campaign.status === "published"
                    ? "모집 중"
                    : campaign.status === "draft"
                      ? "작성 중"
                      : "모집 종료"}
                </span>
              </Link>
              <div className="campaign-gallery-content">
                <p className="campaign-category">
                  {campaign.brief.category} · {campaign.brief.format}
                </p>
                <h3>
                  <Link
                    href={
                      campaign.is_example
                        ? "/dashboard/activity/" + campaign.id
                        : "/jobs/" + campaign.id
                    }
                  >
                    {campaign.brief.title.replace(/^\[가상 예시\]\s*/, "")}
                  </Link>
                </h3>
                <p>{campaign.brief.product.replace("가상 상품", "상품")}</p>
                <div className="campaign-gallery-footer">
                  <span>
                    광고 예산
                    <strong>
                      {campaign.brief.budget_krw.toLocaleString("ko-KR")}원
                    </strong>
                  </span>
                  <Link
                    className="button outline"
                    href={
                      campaign.is_example
                        ? "/dashboard/activity/" + campaign.id
                        : "/jobs/" + campaign.id
                    }
                  >
                    상세 보기 <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
