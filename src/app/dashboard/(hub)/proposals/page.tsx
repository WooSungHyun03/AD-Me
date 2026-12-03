import { LiveMessages, ChatSafety } from "@/components/live-chat";
import { jobsSchema } from "@/app/jobs/model";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { DealControls, ReadButton } from "@/components/deal-controls";
import { Conversation } from "@/components/conversation";
import { loadNotifications } from "@/lib/notifications";
import { canTransition } from "@/lib/schemas";
import { BlockButton } from "@/components/safety";
import { RestrictionNotices } from "@/components/restriction-notices";
import {
  inStage,
  isStage,
  STAGES,
  summarize,
  type Stage,
} from "@/lib/pipeline";
import { PROPOSAL_STATUS as status } from "../labels";

import { awaitingAction, matches } from "@/lib/workspace-overview";
import {
  Chip,
  EmptyState,
  FilterBar,
  PageHeader,
  PROPOSAL_TONE,
  Tabs,
  krDate,
} from "@/components/ws-ui";

export const metadata = { title: "제안·지원", robots: { index: false, follow: false } };

async function readApplications(db: Awaited<ReturnType<typeof supabase>>) {
  const { data } = await db
    .from("private_campaign_applications")
    .select("campaign_id,status")
    .order("updated_at", { ascending: false });
  if (!data?.length) return [];
  const board = jobsSchema.safeParse((await db.rpc("marketplace_board")).data);
  if (!board.success) return [];
  return data.flatMap((row) => {
    const campaign = board.data.find((c) => c.id === row.campaign_id);
    return campaign
      ? [
          {
            id: campaign.id,
            title: campaign.brief.title,
            brand: campaign.brand_name ?? "",
            budget: campaign.brief.budget_krw,
            status: row.status as string,
          },
        ]
      : [];
  });
}

export default async function WorkspaceProposals({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; q?: string; need?: string }>;
}) {
  const { stage: rawStage, q: rawQ, need: rawNeed } = await searchParams;
  const q = (rawQ ?? "").slice(0, 80);
  const needOnly = rawNeed === "1";
  const stage = isStage(rawStage) ? rawStage : undefined;
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await supabase();
  const [{ data: profile }, { data: proposals }, { data: blocks }, { data: events }] =
    await Promise.all([
      db.from("profiles").select("role").eq("id", user.id).single(),
      db
        .from("proposals")
        .select("*")
        .or(`brand_id.eq.${user.id},creator_user_id.eq.${user.id}`)
        .order("created_at", { ascending: false }),
      db.rpc("my_blocks"),
      db
        .from("proposal_events")
        .select("id,proposal_id,actor_id,to_status,created_at")
        .order("id", { ascending: true }),
    ]);
  const creator = profile?.role === "creator";
  const blocked = new Set(
    (blocks ?? []).map((b: { blocked_id: string }) => b.blocked_id),
  );
  const counts = summarize(proposals ?? []);
  const role = creator ? "creator" : "brand";
  const staged = inStage(proposals ?? [], stage);
  const shown = staged
    .filter((p) => !needOnly || awaitingAction(p, role) !== null)
    .filter((p) => matches(p.brief, q));
  const needCount = (proposals ?? []).filter((p) => awaitingAction(p, role) !== null).length;
  const tabHref = (s?: string) => {
    const sp = new URLSearchParams();
    if (s) sp.set("stage", s);
    if (q) sp.set("q", q);
    if (needOnly) sp.set("need", "1");
    const qs = sp.toString();
    return "/dashboard/proposals" + (qs ? `?${qs}` : "");
  };
  const [{ data: messages }, { data: reads }] = await Promise.all([
    db.from("messages").select("*").order("created_at", { ascending: true }),
    db
      .from("proposal_reads")
      .select("proposal_id,last_read_at")
      .eq("user_id", user.id),
  ]);
  const notes = await loadNotifications(db, 200).catch(() => null);
  const newBy = new Map<string, number>();
  for (const n of notes?.items ?? [])
    if (n.id > notes!.lastReadId && n.proposal_id)
      newBy.set(n.proposal_id, (newBy.get(n.proposal_id) ?? 0) + 1);
  const lastRead = new Map(
    reads?.map((row) => [row.proposal_id, Date.parse(row.last_read_at)]),
  );
  const unread = new Map<string, number>();
  for (const row of messages ?? []) {
    if (
      row.sender_id !== user.id &&
      Date.parse(row.created_at) > (lastRead.get(row.proposal_id) ?? 0)
    )
      unread.set(row.proposal_id, (unread.get(row.proposal_id) ?? 0) + 1);
  }
  const proposalIds = (shown ?? []).map((p) => p.id);
  const { data: applicationFiles } = proposalIds.length
    ? await db
        .from("application_files")
        .select("id,proposal_id,original_name,mime,size_bytes")
        .in("proposal_id", proposalIds)
    : { data: [] };
  const applications = creator ? await readApplications(db) : [];
  return (
    <>
      <LiveMessages />
      <PageHeader
        title={creator ? "지원·제안" : "제안·지원"}
        description={
          creator
            ? "지원한 캠페인과 받은 제안의 진행 상태를 확인합니다"
            : "받은 지원과 보낸 제안을 단계별로 관리합니다"
        }
        actions={
          <a
            className="button outline small"
            href={`/api/export?type=pipeline${stage ? `&stage=${stage}` : ""}`}
          >
            CSV 내보내기
          </a>
        }
      />
      <RestrictionNotices userId={user.id} db={db} />
      {creator && applications.length > 0 && (
        <section className="ws-section" aria-labelledby="ws-applied">
          <header>
            <h2 id="ws-applied">지원한 캠페인</h2>
            <Link href="/jobs">캠페인 탐색</Link>
          </header>
          <ul className="ws-list">
            {applications.map((a) => (
              <li key={a.id}>
                <div>
                  <h3>
                    <Link href={`/jobs/${a.id}`}>{a.title}</Link>
                  </h3>
                  <p>
                    {a.brand} · {a.status === "submitted" ? "지원 완료" : "지원 취소"}
                  </p>
                </div>
                <span>{a.budget.toLocaleString("ko-KR")}원</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Tabs
        label="파이프라인 단계"
        testId="stages"
        items={[
          {
            href: tabHref(),
            label: "전체",
            count: proposals?.length ?? 0,
            active: !stage,
          },
          ...(Object.keys(STAGES) as Stage[]).map((k) => ({
            href: tabHref(k),
            label: STAGES[k].label,
            count: counts[k],
            active: k === stage,
            data: k,
          })),
        ]}
      />
      <FilterBar
        q={q}
        placeholder="제안·지원 내용 검색"
        hidden={{ stage, need: needOnly ? "1" : undefined }}
      >
        <Link
          className={needOnly ? "ws-chip tone-warn" : "ws-chip"}
          href={(() => {
            const sp = new URLSearchParams();
            if (stage) sp.set("stage", stage);
            if (q) sp.set("q", q);
            if (!needOnly) sp.set("need", "1");
            const qs = sp.toString();
            return "/dashboard/proposals" + (qs ? `?${qs}` : "");
          })()}
          aria-current={needOnly ? "true" : undefined}
        >
          내 응답 필요 {needCount}
        </Link>
      </FilterBar>
      {shown.length > 1 && (
        <div className="ws-table-wrap">
          <table className="ws-table is-stack">
            <thead>
              <tr>
                <th>구분</th>
                <th>내용</th>
                <th>상태</th>
                <th>다음 할 일</th>
                <th>접수일</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                const next = awaitingAction(p, role);
                return (
                  <tr key={`row-${p.id}`}>
                    <td>{p.kind === "application" ? "캠페인 지원" : "브랜드 제안"}</td>
                    <td>
                      <a className="row-title" href={`#proposal-${p.id}`}>
                        {p.brief.length > 56 ? p.brief.slice(0, 56) + "…" : p.brief}
                      </a>
                    </td>
                    <td data-label="상태">
                      <Chip tone={PROPOSAL_TONE[p.status]}>{status[p.status] ?? p.status}</Chip>
                    </td>
                    <td data-label="다음 할 일">
                      {next ? <Chip tone="warn">{next}</Chip> : <span className="ws-meta">-</span>}
                    </td>
                    <td data-label="접수일">{krDate(p.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {shown.length ? (
        shown.map((p) => (
          <article
            className="panel ws-proposal"
            id={`proposal-${p.id}`}
            data-proposal-id={p.id}
            key={p.id}
          >
            <span className="badge status-success">{status[p.status]}</span>
            {(newBy.get(p.id) ?? 0) > 0 && (
              <span className="badge">새 알림 {newBy.get(p.id)}</span>
            )}
            <ReadButton proposalId={p.id} unread={unread.get(p.id) ?? 0} />
            <h2 style={{ marginTop: 18 }}>
              {p.kind === "application" ? "캠페인 지원" : "브랜드 제안"}
            </h2>
            <p style={{ whiteSpace: "pre-wrap" }}>{p.brief}</p>
            {p.kind === "application" && p.channel_snapshot && (
              <article className="application-channel-preview">
                <p className="figma-eyebrow">지원한 YouTube 채널</p>
                <strong>{p.channel_snapshot.name}</strong>
                <p>
                  {Number(p.channel_snapshot.subscribers ?? 0).toLocaleString("ko-KR")}
                  명 구독자
                </p>
                {p.channel_snapshot.url && (
                  <Link href={p.channel_snapshot.url} target="_blank" rel="noreferrer">
                    채널 프로필 열기
                  </Link>
                )}
              </article>
            )}
            {p.kind === "application" &&
              (applicationFiles ?? []).filter((f) => f.proposal_id === p.id).length > 0 && (
                <div className="application-file-list">
                  <strong>지원 첨부 파일</strong>
                  {(applicationFiles ?? [])
                    .filter((f) => f.proposal_id === p.id)
                    .map((file) => (
                      <p key={file.id}>
                        <a href={`/api/application-files/${file.id}`}>
                          {file.mime.startsWith("image/") ? "이미지 보기" : "파일 다운로드"} ·{" "}
                          {file.original_name}
                        </a>
                      </p>
                    ))}
                </div>
              )}
            <Link href={`/campaigns/${p.campaign_id}`} className="muted">
              캠페인 보기 ↗
            </Link>
            {" · "}
            <Link href={`/creators/${p.creator_id}`}>크리에이터 프로필 ↗</Link>
            <div style={{ marginTop: 22 }}>
              <DealControls
                id={p.id}
                status={p.status}
                actions={["accepted", "rejected", "cancelled"].filter((a) =>
                  canTransition(
                    p.kind,
                    p.status,
                    a,
                    p.brand_id === user.id ? "brand" : "creator",
                  ),
                )}
              />
            </div>
            <section style={{ marginTop: 24 }}>
              <Link
                className="button primary small"
                href={`/collaborations/${p.id}/messages`}
              >
                메시지 열기
              </Link>{" "}
              <Link
                className="button outline small"
                href={`/collaborations/${p.id}/deliverables`}
              >
                결과물 제출·검토 ↗
              </Link>
              <Link
                className="button outline small"
                href={`/collaborations/${p.id}/terms`}
              >
                협업 조건·합의 이력 ↗
              </Link>
              <Conversation
                proposalId={p.id}
                viewerId={user.id}
                refreshVersion={
                  messages?.filter((m) => m.proposal_id === p.id).at(-1)?.id
                }
                writable={p.status !== "rejected"}
                deliverable={false}
              />
              <ChatSafety id={p.id} />
            </section>
            <ol className="muted" style={{ fontSize: 13, marginTop: 16 }}>
              {events
                ?.filter((e) => e.proposal_id === p.id)
                .map((e) => (
                  <li key={e.id} data-testid="proposal-event">
                    {new Date(e.created_at).toLocaleString("ko-KR", {
                      timeZone: "Asia/Seoul",
                    })}{" "}
                    · {status[e.to_status] ?? e.to_status} ·{" "}
                    {e.actor_id === null
                      ? "기존 기록"
                      : e.actor_id === user.id
                        ? "나"
                        : "상대"}
                  </li>
                ))}
            </ol>
            {blocked.has(
              p.brand_id === user.id ? p.creator_user_id : p.brand_id,
            ) ? (
              <p className="muted">
                차단한 상대입니다. 설정에서 해제할 수 있습니다
              </p>
            ) : (
              <BlockButton proposalId={p.id} />
            )}
          </article>
        ))
      ) : (
        <EmptyState
          title={
            q || needOnly
              ? "조건에 맞는 제안·지원이 없습니다"
              : stage
                ? `${STAGES[stage].label} 단계의 협업이 없습니다`
                : "아직 협업 제안이 없습니다"
          }
          hint={
            creator
              ? "모집 중인 캠페인에 지원하면 이곳에서 진행 상태를 볼 수 있습니다"
              : "캠페인을 게시하거나 크리에이터에게 제안하면 이곳에 표시됩니다"
          }
          action={
            <Link className="button outline small" href={creator ? "/jobs" : "/campaigns/new"}>
              {creator ? "캠페인 찾아보기" : "캠페인 만들기"}
            </Link>
          }
        />
      )}
    </>
  );
}
