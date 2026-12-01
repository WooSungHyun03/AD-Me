import { myAdvertiser } from "@/lib/advertiser";
import { LiveMessages, ChatSafety } from "@/components/live-chat";
import { jobsSchema } from "@/app/jobs/model";
import Link from "next/link";
import { ChatUnreadBadge } from "@/components/chat-unread-badge";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { privateActivityAllowed } from "@/lib/private-activity";
import { readSavedYoutube } from "@/lib/saved-youtube";
import { readMySavedCreatorCatalog } from "@/lib/creator-catalog-read";
import {
  SavedYoutubeCard,
  SavedProfileCard,
} from "@/components/saved-creators";
import { DealControls, ReadButton } from "@/components/deal-controls";
import { Conversation } from "@/components/conversation";
import { loadNotifications } from "@/lib/notifications";
import { readSavedLists } from "@/lib/saved-lists";
import { canTransition } from "@/lib/schemas";
import { isDemoMode } from "@/lib/mode";
import { teamPageSchema } from "@/lib/teams";
import { CancelOrder } from "@/components/cancel-order";
import { onboardingSteps } from "@/lib/onboarding";
import { productName, passBalance } from "@/lib/billing";
import { BlockButton, RestrictionAppeal } from "@/components/safety";
import "../features.css";
import {
  inStage,
  isStage,
  STAGES,
  summarize,
  type Stage,
} from "@/lib/pipeline";
// D068: TEST order states in Korean; only paid TEST orders offer the guarded cancel.
const ORDER_STATUS: Record<string, string> = {
  pending: "결제 대기",
  paid: "결제 완료",
  failed: "결제 실패",
  cancelled: "취소 완료",
};
const CAMPAIGN_STATUS: Record<string, string> = {
  draft: "작성 중",
  published: "공개 중",
  closed: "모집 종료",
};
const USAGE_STATUS: Record<string, string> = {
  grant: "지급",
  reserve: "이용 예약",
  consume: "이용 완료",
  release: "예약 반환",
  revoke: "회수",
};
async function readApplications(db: Awaited<ReturnType<typeof supabase>>) {
  const { data } = await db
    .from("private_campaign_applications")
    .select("campaign_id,status")
    .order("updated_at", { ascending: false });
  if (!data?.length) return [];
  const board = jobsSchema.safeParse(
    (await db.rpc("marketplace_board")).data,
  );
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
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>;
}) {
  const { stage: rawStage } = await searchParams;
  const stage = isStage(rawStage) ? rawStage : undefined;
  const user = await currentUser();
  if (!user) redirect("/login");
  const showPrivateActivity = await privateActivityAllowed();
  const db = await supabase();
  const [
    { data: profile },
    { data: campaigns },
    { data: proposals },
    { data: orders },
    { data: entitlements },
    savedLists,
    savedChannels,
    savedProfiles,
    { data: usage, error: usageError },
  ] = await Promise.all([
    db.from("profiles").select("*").eq("id", user.id).single(),
    db
      .from("campaigns")
      .select("*")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    db
      .from("proposals")
      .select("*")
      .or(`brand_id.eq.${user.id},creator_user_id.eq.${user.id}`)
      .order("created_at", { ascending: false }),
    db
      .from("orders")
      .select("id,sku,amount,status,created_at")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    db
      .from("entitlements")
      .select("*")
      .eq("owner_id", user.id)
      .is("revoked_at", null) // D069: a revoked TEST pass is not shown as active
      .gt("expires_at", new Date().toISOString()),
    // D036: ♡ favourites live in the default list; read the owner-only public DTO.
    readSavedLists(db),
    readSavedYoutube(db),
    readMySavedCreatorCatalog(db).catch(() => null),
    db
      .from("credit_ledger")
      .select("id,kind,delta,balance,created_at,entitlements(sku)")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const [{ data: brandRegistration }, { data: ownChannels }] = await Promise.all([
    profile?.role === "brand"
      ? myAdvertiser(db).then((advertiser) => ({ data: advertiser }))
      : Promise.resolve({ data: null }),
    profile?.role === "creator"
      ? db.rpc("ops_own_channels")
      : Promise.resolve({ data: null }),
  ]);
  const channelVerified = Array.isArray(ownChannels) && ownChannels.some((channel) => channel.verified === true);
  const hotActive = (entitlements ?? []).some((entitlement) => entitlement.sku === "creator_hot");
  // D071: campaigns teammates linked to a shared team (team_page filters to current teams; own rows are above).
  const teamCampaigns =
    profile?.role === "brand"
      ? await db.rpc("team_page").then(({ data, error }) => {
          const teams = error ? null : teamPageSchema.safeParse(data);
          return teams?.success
            ? teams.data.flatMap((team) =>
                team.campaigns
                  .filter((campaign) => !campaign.mine)
                  .map((campaign) => ({ ...campaign, team: team.name })),
              )
            : [];
        })
      : [];
  // Restored after merge a5f3326 (D011 onboarding, D049 history, D062 blocks/restrictions, D070 HOT).
  const [
    { data: creatorProfile },
    { data: impressions },
    { data: blocks },
    { data: restrictions },
    { data: events },
  ] = await Promise.all([
    db
      .from("creators")
      .select("published")
      .eq("owner_id", user.id)
      .maybeSingle(),
    db
      .from("promotion_impressions")
      .select("day,n,entitlements!inner(sku,starts_at,expires_at,revoked_at)")
      .order("day", { ascending: false })
      .limit(14),
    db.rpc("my_blocks"),
    db
      .from("contact_restrictions")
      .select("id,reason,ends_at,appeal,lifted_at")
      .eq("user_id", user.id)
      .is("lifted_at", null)
      .gt("ends_at", new Date().toISOString()),
    db
      .from("proposal_events")
      .select("id,proposal_id,actor_id,to_status,created_at")
      .order("id", { ascending: true }),
  ]);
  const blocked = new Set(
    (blocks ?? []).map((b: { blocked_id: string }) => b.blocked_id),
  );
  const steps = onboardingSteps({
    advertiser: brandRegistration?.registered,
    role: profile?.role,
    name: profile?.name,
    campaigns: campaigns?.length ?? 0,
    creatorProfile,
  });
  const done = steps.filter((s) => s.done).length;
  // D056: stage counts and the list below use the same rows and the same stage rule.
  const counts = summarize(proposals ?? []);
  const shown = inStage(proposals ?? [], stage);
  const [{ data: messages }, { data: reads }] = await Promise.all([
    db.from("messages").select("*").order("created_at", { ascending: true }),
    db
      .from("proposal_reads")
      .select("proposal_id,last_read_at")
      .eq("user_id", user.id),
  ]);
  // D052: in-app notification count (live badge) and per-proposal new-notification markers.
  // A failed read degrades to no markers; the badge keeps polling the server.
  const notes = await loadNotifications(db, 200).catch(() => null);
  const newBy = new Map<string, number>();
  for (const n of notes?.items ?? [])
    if (n.id > notes!.lastReadId && n.proposal_id)
      newBy.set(n.proposal_id, (newBy.get(n.proposal_id) ?? 0) + 1);
  const savedList = savedLists?.find((l) => l.is_default);
  const lastRead = new Map(
    reads?.map((row) => [row.proposal_id, Date.parse(row.last_read_at)]),
  );
  const unread = new Map<string, number>();
  for (const row of messages ?? []) {
    if (
      row.sender_id !== user.id &&
      Date.parse(row.created_at) > (lastRead.get(row.proposal_id) ?? 0)
    ) {
      unread.set(row.proposal_id, (unread.get(row.proposal_id) ?? 0) + 1);
    }
  }
  const proposalIds = (shown ?? []).map((p) => p.id);
  const { data: applicationFiles } = proposalIds.length ? await db.from("application_files").select("id,proposal_id,original_name,mime,size_bytes").in("proposal_id", proposalIds) : { data: [] };
  const status: Record<string, string> = {
    pending: "응답 대기",
    accepted: "협업 진행",
    rejected: "거절",
    cancelled: "취소됨",
    submitted: "검토 대기",
    revision_requested: "수정 요청",
    completed: "완료",
  };
  const creator = profile?.role === "creator";
  const applications = creator ? await readApplications(db) : [];
  // Creators only see the saved section once they have actually saved something.
  const showSaved =
    !creator || !!savedChannels?.length || !!savedProfiles?.length;
  const pendingCount =
    proposals?.filter((item) => item.status === "pending").length ?? 0;
  const inProgressCount =
    proposals?.filter((item) =>
      ["accepted", "submitted", "revision_requested"].includes(item.status),
    ).length ?? 0;
  const liveCampaigns =
    campaigns?.filter((item) => item.status === "published") ?? [];
  const campaignBudget = liveCampaigns.reduce(
    (total, item) => total + Number(item.brief.budget_krw || 0),
    0,
  );
  const metrics = creator
    ? [
        { label: "지원·제안 응답 대기", value: pendingCount },
        { label: "진행 중인 협업", value: inProgressCount },
      ]
    : [
        { label: "모집 중 캠페인", value: liveCampaigns.length },
        { label: "응답 대기 중인 지원·제안", value: pendingCount },
        { label: "진행 중인 협업", value: inProgressCount },
        {
          label: "모집 중 캠페인 총 예산",
          value: `${campaignBudget.toLocaleString("ko-KR")}원`,
        },
      ];
  return (
    <section className="figma-width figma-workspace">
      <LiveMessages />
      <div className="section-heading">
        <div>
          <span className="figma-eyebrow">
            {creator ? "크리에이터 워크스페이스" : "브랜드 워크스페이스"}
          </span>
          <h1 className="page-title">
            {creator
              ? `${profile?.name ?? "크리에이터"}님다운 이야기, 더 넓은 기회로`
              : `${profile?.name ?? "브랜드"}님, 다음 협업이 기다리고 있어요`}
          </h1>
        </div>
        <div className="inline">
          {profile?.role === "creator" && (
            <Link className="button outline small" href="/ad-history/new">
              광고 이력 제출
            </Link>
          )}
          <Link className="button outline small" href="/reports">
            신고·자료 요청
          </Link>
          {profile?.role === "brand" && (
            <Link className="button outline small" href="/brand/products">
              광고 상품
            </Link>
          )}
          {profile?.role === "admin" && (
            <Link className="button outline small" href="/admin">
              운영 관리
            </Link>
          )}
        </div>
      </div>
      {done < steps.length && (
        <div className="notice" style={{ marginBottom: 30 }}>
          <strong>
            시작하기 {done}/{steps.length}
          </strong>
          <ul style={{ margin: "10px 0 0", paddingLeft: 18 }}>
            {steps.map((s) => (
              <li key={s.label}>
                {s.done ? (
                  <span>✓ {s.label}</span>
                ) : (
                  <Link href={s.href}>{s.label} 이어서 하기 →</Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {restrictions?.map((r) => (
        <div
          className="notice"
          role="status"
          key={r.id}
          data-testid="restriction"
        >
          <strong>
            운영 검토로 새 제안·메시지 보내기가 일시 제한되었습니다
          </strong>
          <p>
            사유: {r.reason} · 해제 예정{" "}
            {new Date(r.ends_at).toLocaleString("ko-KR", {
              timeZone: "Asia/Seoul",
            })}
          </p>
          {r.appeal ? (
            <p>이의신청 접수됨 — 운영자가 검토 중입니다</p>
          ) : (
            <RestrictionAppeal restrictionId={r.id} />
          )}
        </div>
      ))}
      <nav className="figma-workspace-nav" aria-label="업무 현황">
        <a href="#workspace-overview">전체 현황</a>
        <ChatUnreadBadge />
        <a href="#workspace-campaigns">
          {creator ? "지원한 캠페인" : "내 캠페인"}
        </a>
        <a href="#workspace-collaboration">
          {creator ? "지원 내역·메시지" : "지원자 관리·메시지"}
        </a>
        {showSaved && <a href="#workspace-saved">저장한 크리에이터</a>}
      </nav>
      <ul className="figma-workspace-metrics" id="workspace-overview">
        {metrics.map(({ label, value }) => (
          <li className="figma-workspace-panel" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>
      <section className="workspace-shortcuts" aria-label="빠른 작업">
        <Link href={creator ? (channelVerified ? "/pricing#creator_hot" : "/settings/youtube") : "/settings/advertiser"} className="workspace-shortcut">
          <strong>{creator ? `채널 ${channelVerified ? "인증 완료" : "인증 필요"} · HOT ${hotActive ? "이용 중" : "미보유"}` : `광고주 등록 ${brandRegistration?.registered ? "완료" : "필요"}`}</strong>
          <span>{creator ? "YouTube 채널 소유권과 HOT 이용권 관리" : brandRegistration?.registered ? `${brandRegistration.name} 브랜드 프로필 관리` : "캠페인 공개 전에 브랜드를 등록해주세요"}</span>
        </Link>
        <Link href="/chats" className="workspace-shortcut"><strong>메시지</strong><span>대화와 지원 내역 확인</span></Link>
        <Link href="/pricing" className="workspace-shortcut"><strong>이용권과 잔액</strong><span>보유 이용권 및 이용 안내</span></Link>
        {profile?.role === "brand" && <Link href="/dashboard/bulk-message" className="workspace-shortcut"><strong>광고 메시지 일괄 발송</strong><span>등록된 크리에이터에게 전달</span></Link>}
        {creator && <Link href="/recommendations?mode=creator" className="workspace-shortcut"><strong>AI 파트너 탐색</strong><span>함께 협업할 크리에이터 찾기</span></Link>}
        {profile?.role === "brand" && <Link href="/recommendations?mode=advertiser" className="workspace-shortcut"><strong>AI 크리에이터 탐색</strong><span>광고를 맡길 채널 찾기</span></Link>}
      </section>
      <div className="section-heading" id="workspace-campaigns">
        <h2>{creator ? "지원한 캠페인" : "내 캠페인"}</h2>
        {profile?.role === "brand" && (
          <Link href="/campaigns/new" className="button primary">
            캠페인 만들기 ↗
          </Link>
        )}
        {creator && (
          <Link className="button outline" href="/jobs">
            캠페인 탐색
          </Link>
        )}
      </div>
      {creator && applications.length > 0 ? (
        applications.map((a) => (
          <Link
            href={`/dashboard/activity/${a.id}`}
            className="result"
            key={a.id}
          >
            <span>↗</span>
            <div>
              <h3>{a.title}</h3>
              <p>
                {a.brand} ·{" "}
                {a.status === "submitted" ? "지원 완료" : "지원 취소"}
              </p>
            </div>
            <span>{a.budget.toLocaleString("ko-KR")}원</span>
          </Link>
        ))
      ) : campaigns?.length ? (
        campaigns.map((c) => (
          <Link href={`/campaigns/${c.id}`} className="result" key={c.id}>
            <span>↗</span>
            <div>
              <h3>{c.brief.title}</h3>
              <p>
                {c.brief.category} ·{" "}
                {CAMPAIGN_STATUS[c.status] ?? "상태 확인 중"}
              </p>
            </div>
            <span>{Number(c.brief.budget_krw).toLocaleString()}원</span>
          </Link>
        ))
      ) : (
        <p className="notice">
          {creator
            ? "아직 지원한 캠페인이 없습니다. 모집 중인 캠페인을 찾아보세요"
            : "아직 등록한 캠페인이 없습니다. 첫 캠페인을 만들어보세요"}
        </p>
      )}
      {teamCampaigns.length ? (
        <>
          <div className="section-heading" style={{ marginTop: 40 }}>
            <h2>팀 캠페인</h2>
          </div>
          {teamCampaigns.map((c) => (
            <Link
              href={`/campaigns/${c.id}/edit`}
              className="result"
              key={c.id}
            >
              <span>↗</span>
              <div>
                <h3>{c.title}</h3>
                <p>
                  {c.team} · {c.ownerName} 작성 · {c.status}
                </p>
              </div>
              <span>편집</span>
            </Link>
          ))}
        </>
      ) : null}
      <div
        className="section-heading"
        id="workspace-collaboration"
        style={{ marginTop: 55 }}
      >
        <h2>협업 파이프라인</h2>
        <a
          className="button outline small"
          href={`/api/export?type=pipeline${stage ? `&stage=${stage}` : ""}`}
        >
          결과 CSV 내보내기
        </a>
      </div>
      <nav className="tags" aria-label="파이프라인 단계" data-testid="stages">
        <Link
          className="badge"
          href="/dashboard"
          aria-current={stage ? undefined : "page"}
        >
          전체 {proposals?.length ?? 0}
        </Link>
        {(Object.keys(STAGES) as Stage[]).map((k) => (
          <Link
            key={k}
            className={k === stage ? "badge status-success" : "badge"}
            href={`/dashboard?stage=${k}`}
            aria-current={k === stage ? "page" : undefined}
            data-stage={k}
          >
            {STAGES[k].label}
            <strong style={{ marginLeft: 4 }}>{counts[k]}</strong>
          </Link>
        ))}
      </nav>
      <p style={{ fontSize: 12, color: "var(--muted)" }}>
        상태 변경 기록과 제출된 결과물만 집계합니다. 노출·전환·매출은 추정하지
        않습니다
      </p>
      {shown.length ? (
        shown.map((p) => (
          <article
            className="panel"
            id={`proposal-${p.id}`}
            data-proposal-id={p.id}
            style={{ marginBottom: 20 }}
            key={p.id}
          >
            <span className="badge status-success">{status[p.status]}</span>
            {(newBy.get(p.id) ?? 0) > 0 && (
              <span className="badge">새 알림 {newBy.get(p.id)}</span>
            )}
            <ReadButton proposalId={p.id} unread={unread.get(p.id) ?? 0} />
            <h3 style={{ marginTop: 18 }}>
              {p.kind === "application" ? "캠페인 지원" : "브랜드 제안"}
            </h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{p.brief}</p>
            {p.kind === "application" && p.channel_snapshot && <article className="application-channel-preview"><p className="figma-eyebrow">지원한 YouTube 채널</p><strong>{p.channel_snapshot.name}</strong><p>{Number(p.channel_snapshot.subscribers ?? 0).toLocaleString("ko-KR")}명 구독자</p>{p.channel_snapshot.url && <Link href={p.channel_snapshot.url} target="_blank" rel="noreferrer">채널 프로필 열기</Link>}</article>}
            {p.kind === "application" && (applicationFiles ?? []).filter((f) => f.proposal_id === p.id).length > 0 && <div className="application-file-list"><strong>지원 첨부 파일</strong>{(applicationFiles ?? []).filter((f) => f.proposal_id === p.id).map((file) => <p key={file.id}><a href={`/api/application-files/${file.id}`}>{file.mime.startsWith("image/") ? "이미지 보기" : "파일 다운로드"} · {file.original_name}</a></p>)}</div>}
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
        <div className="empty">
          {stage
            ? `${STAGES[stage].label} 단계의 협업이 없습니다`
            : "아직 협업 제안이 없습니다"}
        </div>
      )}
      {showSaved && (
        <>
      <h2 id="workspace-saved" style={{ marginTop: 45 }}>
        저장한 크리에이터
      </h2>
      <div className="section-heading saved-creator-heading">
        <p className="muted">관심 있는 채널과 크리에이터를 모아 비교해보세요</p>
        <a href="/api/export" className="button outline small">
          후보 CSV 내보내기
        </a>
      </div>
      <div className="saved-creator-grid" data-testid="saved-creators">
        {(!savedLists || !savedProfiles) && (
          <p role="alert">저장한 크리에이터를 불러오지 못했습니다</p>
        )}
        {!savedChannels ? (
          <p role="alert">저장한 YouTube 채널을 불러오지 못했습니다</p>
        ) : null}
        {savedChannels?.map(({ channel_id, channel }) => (
          <SavedYoutubeCard
            key={channel_id}
            id={channel_id}
            channel={channel}
          />
        ))}
        {savedList &&
          savedProfiles?.map((row) => (
            <SavedProfileCard
              key={row.creator_id}
              id={row.creator_id}
              creator={row.creator}
              listId={savedList.id}
            />
          ))}
        {savedChannels &&
          savedProfiles &&
          !savedChannels.length &&
          !savedProfiles.length && (
            <div className="saved-creator-empty">
              <p>아직 저장한 크리에이터가 없습니다</p>
              <Link className="button primary" href="/creators">
                크리에이터 탐색하기
              </Link>
            </div>
          )}
      </div>
        </>
      )}
      {(isDemoMode() || showPrivateActivity) && (
        <>
          <h2 style={{ marginTop: 45 }}>이용권·결제 내역</h2>
          <p className="notice">
            학교 프로젝트 시연 서비스라 실제 요금은 청구되지 않아요
          </p>
          {!!impressions?.length && (
            <div
              className="panel"
              style={{ marginBottom: 16 }}
              data-testid="hot-history"
            >
              <strong>HOT 광고 노출 이력</strong>
              <p style={{ fontSize: 13 }}>
                내 프로필의 광고 슬롯 노출 횟수(서버 렌더 기준, 일별)입니다.
                일반 검색·추천 순위에는 반영되지 않습니다
              </p>
              {impressions.map((r) => {
                const e = r.entitlements as unknown as {
                  starts_at: string;
                  expires_at: string;
                  revoked_at: string | null;
                };
                const d = (x: string) =>
                  new Date(x).toLocaleDateString("ko-KR", {
                    timeZone: "Asia/Seoul",
                  });
                return (
                  <p key={`${r.day}-${e.starts_at}`} style={{ fontSize: 13 }}>
                    {r.day} · {r.n}회 노출 · 광고 기간 {d(e.starts_at)} ~{" "}
                    {d(e.expires_at)}
                    {e.revoked_at ? " (회수됨)" : ""}
                  </p>
                );
              })}
            </div>
          )}
          {entitlements?.map((e) => (
            <p className="notice" key={e.id}>
              {productName(e.sku)} · {passBalance(e.sku, e.credits)} ·{" "}
              {new Date(e.expires_at).toLocaleDateString("ko-KR", {
                timeZone: "Asia/Seoul",
              })}{" "}
              만료
            </p>
          ))}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>상품</th>
                  <th>금액</th>
                  <th>상태</th>
                  <th>주문일</th>
                  <th>취소</th>
                </tr>
              </thead>
              <tbody>
                {orders?.map((o) => (
                  <tr key={o.id}>
                    <td>{productName(o.sku)}</td>
                    <td>{o.amount.toLocaleString()}원</td>
                    <td>{ORDER_STATUS[o.status] ?? "상태 확인 중"}</td>
                    <td>
                      {new Date(o.created_at).toLocaleDateString("ko-KR", {
                        timeZone: "Asia/Seoul",
                      })}
                    </td>
                    <td>
                      {o.status === "paid" && <CancelOrder orderId={o.id} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!orders?.length && <p className="empty">결제 내역이 없습니다</p>}
          </div>
          <h3>최근 이용 내역</h3>
          {usageError ? (
            <p role="alert">이용 내역을 불러오지 못했습니다</p>
          ) : usage?.length ? (
            <ul className="pass-usage">
              {usage.map((row) => {
                const item = row.entitlements as unknown as {
                  sku: string;
                } | null;
                return (
                  <li key={row.id}>
                    <strong>{productName(item?.sku ?? "")}</strong>
                    <span>
                      {USAGE_STATUS[row.kind] ?? "이용권 변경"} ·{" "}
                      {row.delta > 0 ? "+" : ""}
                      {row.delta} · 잔여 {row.balance}
                    </span>
                    <time dateTime={row.created_at}>
                      {new Date(row.created_at).toLocaleString("ko-KR", {
                        timeZone: "Asia/Seoul",
                      })}
                    </time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">아직 이용 내역이 없습니다</p>
          )}
        </>
      )}
    </section>
  );
}
