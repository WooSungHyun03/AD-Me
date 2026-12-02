import Link from "next/link";
import { redirect } from "next/navigation";
import { myAdvertiser } from "@/lib/advertiser";
import { currentUser, supabase } from "@/lib/supabase";
import { onboardingSteps } from "@/lib/onboarding";
import { isStage } from "@/lib/pipeline";
import { RestrictionNotices } from "@/components/restriction-notices";
import { PROPOSAL_STATUS, CAMPAIGN_STATUS } from "./labels";

export const metadata = { title: "워크스페이스", robots: { index: false, follow: false } };

export default async function WorkspaceOverview({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>;
}) {
  const { stage } = await searchParams;
  // Old pipeline links (/dashboard?stage=...) now live on the proposals page.
  if (isStage(stage)) redirect("/dashboard/proposals?stage=" + stage);
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await supabase();
  const [
    { data: profile },
    { data: campaigns },
    { data: proposals },
    { data: creatorProfile },
  ] = await Promise.all([
    db.from("profiles").select("role,name").eq("id", user.id).single(),
    db
      .from("campaigns")
      .select("id,status,brief,created_at")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    db
      .from("proposals")
      .select("id,kind,status,brief,created_at,campaign_id")
      .or(`brand_id.eq.${user.id},creator_user_id.eq.${user.id}`)
      .order("created_at", { ascending: false }),
    db.from("creators").select("published").eq("owner_id", user.id).maybeSingle(),
  ]);
  const creator = profile?.role === "creator";
  const brand = profile?.role === "brand";
  const advertiser = brand ? await myAdvertiser(db) : null;
  const channels = creator ? (await db.rpc("ops_own_channels")).data : null;
  const channelVerified =
    Array.isArray(channels) && channels.some((c) => c.verified === true);
  const steps = onboardingSteps({
    advertiser: advertiser?.registered,
    role: profile?.role,
    name: profile?.name,
    campaigns: campaigns?.length ?? 0,
    creatorProfile,
  });
  const todo = steps.filter((s) => !s.done);
  if (creator && !channelVerified)
    todo.push({
      label: "YouTube 채널 소유권 인증",
      done: false,
      href: "/settings/youtube",
    });
  const all = proposals ?? [];
  const pending = all.filter((p) => p.status === "pending").length;
  const active = all.filter((p) =>
    ["accepted", "submitted", "revision_requested"].includes(p.status),
  ).length;
  const live = (campaigns ?? []).filter((c) => c.status === "published").length;
  const stats = brand
    ? [
        { label: "모집 중 캠페인", value: live, href: "/dashboard/campaigns" },
        { label: "응답 대기", value: pending, href: "/dashboard/proposals?stage=active" },
        { label: "진행 중 협업", value: active, href: "/dashboard/proposals" },
      ]
    : [
        { label: "응답 대기", value: pending, href: "/dashboard/proposals?stage=active" },
        { label: "진행 중 협업", value: active, href: "/dashboard/proposals" },
        { label: "전체 지원·제안", value: all.length, href: "/dashboard/proposals" },
      ];
  const actions = [
    ...(pending
      ? [{ label: `응답을 기다리는 ${brand ? "지원·제안" : "제안·지원"} ${pending}건 확인`, href: "/dashboard/proposals?stage=active" }]
      : []),
    ...todo.map((s) => ({ label: s.label, href: s.href })),
  ];
  const name = profile?.name ?? (brand ? "광고주" : "크리에이터");
  return (
    <>
      <div className="ws-head">
        <div>
          <span className="figma-eyebrow">
            {creator ? "크리에이터" : brand ? "광고주" : "관리자"}
          </span>
          <h1>{name}님, 안녕하세요</h1>
          <p>지금 처리할 일과 최근 활동을 한눈에 확인하세요</p>
        </div>
        {brand && (
          <Link className="button primary" href="/campaigns/new">
            캠페인 만들기
          </Link>
        )}
        {creator && (
          <Link className="button primary" href="/jobs">
            캠페인 찾아보기
          </Link>
        )}
      </div>
      <RestrictionNotices userId={user.id} db={db} />
      <ul className="ws-stats" aria-label="현황">
        {stats.map((s) => (
          <li key={s.label}>
            <span>{s.label}</span>
            <strong>
              <Link href={s.href}>{s.value}</Link>
            </strong>
          </li>
        ))}
      </ul>
      <section className="ws-section" aria-labelledby="ws-next">
        <header>
          <h2 id="ws-next">다음 할 일</h2>
        </header>
        {actions.length ? (
          <ul className="ws-todo">
            {actions.slice(0, 5).map((a) => (
              <li key={a.href + a.label}>
                <Link href={a.href}>
                  <span>{a.label}</span>
                  <small aria-hidden="true">이동 →</small>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ws-notice">지금 처리할 일이 없습니다</p>
        )}
      </section>
      {brand && (
        <section className="ws-section" aria-labelledby="ws-campaigns">
          <header>
            <h2 id="ws-campaigns">최근 캠페인</h2>
            <Link href="/dashboard/campaigns">전체 보기</Link>
          </header>
          {campaigns?.length ? (
            <ul className="ws-list">
              {campaigns.slice(0, 3).map((c) => (
                <li key={c.id}>
                  <div>
                    <h3>
                      <Link href={`/campaigns/${c.id}`}>{c.brief.title}</Link>
                    </h3>
                    <p>{CAMPAIGN_STATUS[c.status] ?? "상태 확인 중"}</p>
                  </div>
                  <span>{Number(c.brief.budget_krw).toLocaleString("ko-KR")}원</span>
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
        </section>
      )}
      <section className="ws-section" aria-labelledby="ws-recent">
        <header>
          <h2 id="ws-recent">최근 {creator ? "지원·제안" : "지원·제안"}</h2>
          <Link href="/dashboard/proposals">전체 보기</Link>
        </header>
        {all.length ? (
          <ul className="ws-list">
            {all.slice(0, 4).map((p) => (
              <li key={p.id}>
                <div>
                  <h3>
                    <Link href={`/dashboard/proposals#proposal-${p.id}`}>
                      {p.kind === "application" ? "캠페인 지원" : "브랜드 제안"}
                    </Link>
                  </h3>
                  <p>
                    {p.brief.length > 70 ? p.brief.slice(0, 70) + "…" : p.brief}
                  </p>
                </div>
                <span className="badge">{PROPOSAL_STATUS[p.status] ?? p.status}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ws-notice">아직 지원·제안 기록이 없습니다</p>
        )}
      </section>
    </>
  );
}
