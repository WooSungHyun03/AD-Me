import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { teamPageSchema } from "@/lib/teams";
import { DeleteCampaign } from "@/components/delete-campaign";
import { CAMPAIGN_STATUS } from "../labels";

export const metadata = { title: "내 캠페인", robots: { index: false, follow: false } };

export default async function WorkspaceCampaigns() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await supabase();
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  // Creators track the campaigns they applied to on the applications page.
  if (profile?.role !== "brand") redirect("/dashboard/proposals");
  const [{ data: campaigns }, team, { data: proposals }] = await Promise.all([
    db
      .from("campaigns")
      .select("id,status,brief,created_at")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    db.rpc("team_page").then(({ data, error }) => {
      const teams = error ? null : teamPageSchema.safeParse(data);
      return teams?.success
        ? teams.data.flatMap((t) =>
            t.campaigns
              .filter((c) => !c.mine)
              .map((c) => ({ ...c, team: t.name })),
          )
        : [];
    }),
    db.from("proposals").select("campaign_id").eq("brand_id", user.id),
  ]);
  const withProposals = new Set((proposals ?? []).map((p) => p.campaign_id));
  return (
    <>
      <div className="ws-head">
        <div>
          <span className="figma-eyebrow">캠페인</span>
          <h1>내 캠페인</h1>
          <p>작성 중, 모집 중, 종료된 캠페인을 관리합니다</p>
        </div>
        <Link className="button primary" href="/campaigns/new">
          캠페인 만들기
        </Link>
      </div>
      {campaigns?.length ? (
        <ul className="ws-list">
          {campaigns.map((c) => (
            <li key={c.id}>
              <div>
                <h3>
                  <Link href={`/campaigns/${c.id}`}>{c.brief.title}</Link>
                </h3>
                <p>
                  {c.brief.category} · {CAMPAIGN_STATUS[c.status] ?? "상태 확인 중"} ·{" "}
                  {Number(c.brief.budget_krw).toLocaleString("ko-KR")}원
                  {withProposals.has(c.id) && " · 지원·제안 있음"}
                </p>
              </div>
              <div className="ws-row-actions">
                <Link className="button outline small" href={`/campaigns/${c.id}/edit`}>
                  편집
                </Link>
                {!withProposals.has(c.id) && (
                  <DeleteCampaign id={c.id} title={c.brief.title} compact />
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="ws-empty">
          <p>아직 등록한 캠페인이 없습니다</p>
          <Link className="button primary" href="/campaigns/new">
            첫 캠페인 만들기
          </Link>
        </div>
      )}
      {withProposals.size > 0 && (
        <p className="ws-notice">
          지원·제안이 있는 캠페인은 상대방의 기록이 남아 삭제할 수 없습니다.
          캠페인 상세에서 모집을 마감해 주세요.
        </p>
      )}
      {team.length > 0 && (
        <section className="ws-section" aria-labelledby="ws-team">
          <header>
            <h2 id="ws-team">팀 캠페인</h2>
          </header>
          <ul className="ws-list">
            {team.map((c) => (
              <li key={c.id}>
                <div>
                  <h3>{c.title}</h3>
                  <p>
                    {c.team} · {c.ownerName} 작성 · {c.status}
                  </p>
                </div>
                <Link className="button outline small" href={`/campaigns/${c.id}/edit`}>
                  편집
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
