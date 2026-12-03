import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { teamPageSchema } from "@/lib/teams";
import { matches } from "@/lib/workspace-overview";
import { DeleteCampaign } from "@/components/delete-campaign";
import {
  CAMPAIGN_TONE,
  Chip,
  EmptyState,
  FilterBar,
  PageHeader,
  Tabs,
  krDate,
} from "@/components/ws-ui";
import { CAMPAIGN_STATUS } from "../labels";

export const metadata = { title: "내 캠페인", robots: { index: false, follow: false } };

const SORTS: [string, string][] = [
  ["new", "최신순"],
  ["budget", "예산 높은순"],
  ["title", "이름순"],
];

export default async function WorkspaceCampaigns({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 80);
  const status = sp.status && sp.status in CAMPAIGN_STATUS ? sp.status : "";
  const sort = SORTS.some(([v]) => v === sp.sort) ? (sp.sort as string) : "new";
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
  const [{ data: campaigns, error }, team, { data: proposals }] = await Promise.all([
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
  const all = campaigns ?? [];
  const proposalCount = new Map<string, number>();
  for (const p of proposals ?? [])
    proposalCount.set(p.campaign_id, (proposalCount.get(p.campaign_id) ?? 0) + 1);
  const shown = all
    .filter((c) => !status || c.status === status)
    .filter((c) => matches(`${c.brief.title} ${c.brief.category ?? ""}`, q))
    .sort((a, b) =>
      sort === "budget"
        ? Number(b.brief.budget_krw) - Number(a.brief.budget_krw)
        : sort === "title"
          ? String(a.brief.title).localeCompare(String(b.brief.title), "ko")
          : b.created_at.localeCompare(a.created_at),
    );
  const href = (s: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    if (sort !== "new") p.set("sort", sort);
    const qs = p.toString();
    return "/dashboard/campaigns" + (qs ? `?${qs}` : "");
  };
  const n = (s: string) => all.filter((c) => c.status === s).length;
  return (
    <>
      <PageHeader
        title="캠페인"
        description="작성 중, 모집 중, 종료된 캠페인을 한 곳에서 관리합니다"
        actions={
          <Link className="button primary" href="/campaigns/new">
            캠페인 만들기
          </Link>
        }
      />
      {error ? (
        <p className="ws-error" role="alert">
          캠페인을 불러오지 못했습니다. 잠시 후 다시 시도해주세요
        </p>
      ) : !all.length ? (
        <EmptyState
          title="아직 등록한 캠페인이 없습니다"
          hint="캠페인을 게시하면 크리에이터가 지원하고 제안을 받을 수 있습니다"
          action={
            <Link className="button primary" href="/campaigns/new">
              첫 캠페인 만들기
            </Link>
          }
        />
      ) : (
        <>
          <Tabs
            label="캠페인 상태"
            items={[
              { href: href(""), label: "전체", count: all.length, active: !status },
              ...Object.entries(CAMPAIGN_STATUS).map(([k, l]) => ({
                href: href(k),
                label: l,
                count: n(k),
                active: status === k,
              })),
            ]}
          />
          <FilterBar
            q={q}
            placeholder="캠페인 이름·분야 검색"
            hidden={{ status }}
            sort={{ value: sort, options: SORTS }}
          />
          {shown.length ? (
            <div className="ws-table-wrap">
              <table className="ws-table is-stack">
                <thead>
                  <tr>
                    <th>캠페인</th>
                    <th>상태</th>
                    <th className="num">예산</th>
                    <th className="num">지원·제안</th>
                    <th>등록일</th>
                    <th><span className="sr-only">작업</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => {
                    const count = proposalCount.get(c.id) ?? 0;
                    return (
                      <tr key={c.id}>
                        <td>
                          <Link className="row-title" href={`/campaigns/${c.id}`}>
                            {c.brief.title}
                          </Link>
                          <span className="sub">{c.brief.category}</span>
                        </td>
                        <td data-label="상태">
                          <Chip tone={CAMPAIGN_TONE[c.status]}>
                            {CAMPAIGN_STATUS[c.status] ?? "상태 확인 중"}
                          </Chip>
                        </td>
                        <td className="num" data-label="예산">
                          {Number(c.brief.budget_krw).toLocaleString("ko-KR")}원
                        </td>
                        <td className="num" data-label="지원·제안">
                          {count ? (
                            <Link href="/dashboard/proposals">{count}건</Link>
                          ) : (
                            <span className="ws-meta">없음</span>
                          )}
                        </td>
                        <td data-label="등록일">{krDate(c.created_at)}</td>
                        <td className="actions">
                          <div className="ws-row-actions">
                            <Link
                              className="button outline small"
                              href={`/campaigns/${c.id}/edit`}
                            >
                              편집
                            </Link>
                            {count === 0 && (
                              <DeleteCampaign id={c.id} title={c.brief.title} compact />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="조건에 맞는 캠페인이 없습니다"
              action={
                <Link className="button outline small" href="/dashboard/campaigns">
                  필터 초기화
                </Link>
              }
            />
          )}
          {proposalCount.size > 0 && (
            <p className="ws-meta">
              지원·제안이 있는 캠페인은 상대방의 기록이 남아 삭제할 수 없습니다.
              캠페인 상세에서 모집을 마감해 주세요.
            </p>
          )}
        </>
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
