import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { privateActivityAllowed } from "@/lib/private-activity";
import { supabase } from "@/lib/supabase";
import { jobsSchema } from "@/app/jobs/model";
import { PrivateCampaignApplication } from "@/components/private-campaign-application";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "캠페인 상세",
  robots: { index: false, follow: false },
};
export default async function PrivateCampaign({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await privateActivityAllowed())) notFound();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const db = await supabase();
  const { data, error } = await db.rpc("marketplace_board", { p_id: id.data });
  const rows = jobsSchema.safeParse(data);
  if (error || !rows.success) throw Error("캠페인을 불러오지 못했습니다.");
  const campaign = rows.data.find(
    (row) => row.id === id.data && row.is_example,
  );
  if (!campaign) notFound();
  const { data: application, error: applicationError } = await db
    .from("private_campaign_applications")
    .select("pitch,status")
    .eq("campaign_id", campaign.id)
    .maybeSingle();
  if (applicationError) throw Error("지원 정보를 불러오지 못했습니다.");
  return (
    <section className="wrap private-activity">
      <Link href="/dashboard/activity#active-campaigns">캠페인 목록</Link>
      <p>내 계정 전용</p>
      <p className="figma-eyebrow">
        {campaign.example_brand?.replace("가상 광고사", "브랜드")} ·{" "}
        {campaign.brief.category}
      </p>
      <h1>{campaign.brief.title.replace(/^\[가상 예시\]\s*/, "")}</h1>
      <p className="tag">모집 중</p>
      <dl className="activity-summary">
        <div>
          <dt>광고 예산</dt>
          <dd>{campaign.brief.budget_krw.toLocaleString("ko-KR")}원</dd>
        </div>
        <div>
          <dt>콘텐츠 형식</dt>
          <dd>{campaign.brief.format}</dd>
        </div>
        <div>
          <dt>카테고리</dt>
          <dd>{campaign.brief.category}</dd>
        </div>
      </dl>
      <h2>협업 안내</h2>
      <p>
        {campaign.brief.product.replace("가상 상품", "상품")}의 활용 장면을 담은
        콘텐츠를 함께 기획합니다.
      </p>
      <p>타깃 고객 · {campaign.brief.target_audience}</p>
      <PrivateCampaignApplication
        campaignId={campaign.id}
        initial={application}
      />
    </section>
  );
}
