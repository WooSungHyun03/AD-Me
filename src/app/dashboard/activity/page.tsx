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
  const campaigns = parsed.data.filter((item) => item.is_example);
  const brands = new Set(campaigns.map((item) => item.example_brand));
  return (
    <section className="wrap private-activity">
      <p className="figma-eyebrow">MY WORKSPACE</p>
      <h1>협업이 이어지는 공간.</h1>
      <p>
        내 계정 전용 · 이 화면의 모집 상태와 HOT 구성은 내 계정에만 적용됩니다.
      </p>
      <nav className="account-settings-links" aria-label="활동 메뉴">
        <a href="#active-campaigns">모집 중 캠페인</a>
        <a href="#active-hot">HOT 크리에이터</a>
        <Link href="/pricing">요금제·TEST 결제</Link>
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
        <h2>HOT 크리에이터</h2>
        <p className="figma-eyebrow">HOT 활성 · 스폰서</p>
        <YoutubeChannelCards channels={directory.items.slice(0, 6)} />
      </section>
      <section id="active-campaigns">
        <h2>지금 함께할 캠페인</h2>
        <ul className="figma-campaign-results">
          {campaigns.map((campaign) => (
            <li
              key={campaign.id}
              id={"campaign-" + campaign.id}
              className="figma-campaign-row"
            >
              <div>
                <p className="figma-eyebrow">
                  {campaign.example_brand?.replace("가상 광고사", "브랜드")} ·{" "}
                  {campaign.brief.category}
                </p>
                <h3>{campaign.brief.title.replace(/^\[가상 예시\]\s*/, "")}</h3>
                <p>
                  {campaign.brief.product.replace("가상 상품", "상품")} ·{" "}
                  {campaign.brief.format}
                </p>
                <details>
                  <summary>캠페인 내용</summary>
                  <p>
                    {campaign.brief.category} 상품의 활용 장면을 담은{" "}
                    {campaign.brief.format} 콘텐츠를 함께 기획합니다.
                  </p>
                  <p>타깃 고객 · {campaign.brief.target_audience}</p>
                </details>
              </div>
              <div>
                <span className="tag">모집 중</span>
                <Link
                  className="button primary"
                  href={"/dashboard/activity/" + campaign.id}
                >
                  상세 보기·지원
                </Link>
                <strong>
                  {new Intl.NumberFormat("ko-KR").format(
                    campaign.brief.budget_krw,
                  )}
                  원
                </strong>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
