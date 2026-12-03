import Link from "next/link";
import { redirect } from "next/navigation";
import { myAdvertiser } from "@/lib/advertiser";
import { currentUser, supabase } from "@/lib/supabase";
import { isDemoMode } from "@/lib/mode";
import { privateActivityAllowed } from "@/lib/private-activity";
import { onboardingSteps } from "@/lib/onboarding";
import { isStage, STAGES, stageOf, type Stage } from "@/lib/pipeline";
import { productName, passBalance } from "@/lib/billing";
import { readSavedYoutube } from "@/lib/saved-youtube";
import { readSavedLists } from "@/lib/saved-lists";
import {
  awaitingAction,
  completeness,
  groupPasses,
  summarizeWork,
} from "@/lib/workspace-overview";
import { NotificationFeed } from "@/components/notification-feed";
import { RestrictionNotices } from "@/components/restriction-notices";
import {
  Chip,
  EmptyState,
  Kpis,
  PageHeader,
  krDate,
} from "@/components/ws-ui";

export const metadata = { title: "워크스페이스", robots: { index: false, follow: false } };

type Db = Awaited<ReturnType<typeof supabase>>;
type Proposal = {
  id: string;
  kind: string;
  status: string;
  brief: string;
  created_at: string;
  campaign_id: string;
  brand_id: string;
  creator_user_id: string;
};
const clip = (s: string, n = 60) => (s.length > n ? s.slice(0, n) + "…" : s);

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
  const { data: profile } = await db
    .from("profiles")
    .select("role,name")
    .eq("id", user.id)
    .single();
  const overview =
    profile?.role === "brand" ? (
      <BrandOverview db={db} userId={user.id} name={profile.name} />
    ) : profile?.role === "creator" ? (
      <CreatorOverview db={db} userId={user.id} name={profile.name} />
    ) : (
      <AdminOverview db={db} name={profile?.name} />
    );
  return (
    <>
      {overview}
      <NotificationFeed db={db} />
    </>
  );
}

async function loadProposals(db: Db, userId: string) {
  const { data } = await db
    .from("proposals")
    .select("id,kind,status,brief,created_at,campaign_id,brand_id,creator_user_id")
    .or(`brand_id.eq.${userId},creator_user_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  return (data ?? []) as Proposal[];
}

async function loadPasses(db: Db, userId: string) {
  if (!(isDemoMode() || (await privateActivityAllowed()))) return null;
  const { data } = await db
    .from("entitlements")
    .select("sku,credits,expires_at")
    .eq("owner_id", userId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString());
  return groupPasses(data ?? []);
}

function ActionQueue({
  rows,
  role,
}: {
  rows: Proposal[];
  role: "brand" | "creator";
}) {
  const queue = rows
    .map((p) => ({ p, action: awaitingAction(p, role) }))
    .filter((x): x is { p: Proposal; action: string } => x.action !== null);
  return (
    <section className="ws-section" aria-labelledby="ws-queue">
      <header>
        <h2 id="ws-queue">내 응답이 필요한 건 {queue.length > 0 && `(${queue.length})`}</h2>
        <Link href="/dashboard/proposals">전체 보기</Link>
      </header>
      {queue.length ? (
        <ul className="ws-queue">
          {queue.slice(0, 6).map(({ p, action }) => (
            <li key={p.id}>
              <Link href={`/dashboard/proposals#proposal-${p.id}`}>
                <span>
                  <strong>{action}</strong>
                  <small>
                    {p.kind === "application" ? "캠페인 지원" : "브랜드 제안"} · {clip(p.brief)} ·{" "}
                    {krDate(p.created_at)}
                  </small>
                </span>
                <span className="ws-go">처리하기 →</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ws-notice">지금 응답해야 할 건이 없습니다</p>
      )}
    </section>
  );
}

function Checklist({
  steps,
  title,
}: {
  title: string;
  steps: { label: string; done: boolean; href: string }[];
}) {
  const c = completeness(steps);
  return (
    <section className="ws-section" aria-labelledby="ws-setup">
      <header>
        <h2 id="ws-setup">{title}</h2>
        <span className="ws-meta">
          {c.done}/{c.total} 완료
        </span>
      </header>
      <div className="ws-progress" role="progressbar" aria-valuenow={c.percent} aria-valuemin={0} aria-valuemax={100} aria-label={title}>
        <i style={{ width: `${c.percent}%` }} />
      </div>
      <ul className="ws-checks">
        {steps.map((s) => (
          <li key={s.label} className={s.done ? "is-done" : undefined}>
            <span className="mark" aria-hidden="true">{s.done ? "✓" : ""}</span>
            <span>{s.label}</span>
            {!s.done && <Link href={s.href}>설정하기</Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PassSummary({
  passes,
}: {
  passes: ReturnType<typeof groupPasses> | null;
}) {
  if (passes === null) return null;
  return (
    <section className="ws-section" aria-labelledby="ws-pass">
      <header>
        <h2 id="ws-pass">남은 이용권</h2>
        <Link href="/settings/billing">이용권 관리</Link>
      </header>
      {passes.length ? (
        <ul className="ws-queue">
          {passes.slice(0, 5).map((e) => (
            <li key={e.sku + e.expires_at}>
              <div>
                <span>
                  <strong>
                    {productName(e.sku)}
                    {e.count > 1 && ` × ${e.count}`}
                  </strong>
                  <small>{passBalance(e.sku, e.credits)}</small>
                </span>
                <span className="ws-meta">{krDate(e.expires_at)} 만료</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ws-notice">사용 가능한 이용권이 없습니다</p>
      )}
    </section>
  );
}

async function BrandOverview({
  db,
  userId,
  name,
}: {
  db: Db;
  userId: string;
  name?: string | null;
}) {
  const [{ data: campaigns }, proposals, advertiser, passes] = await Promise.all([
    db
      .from("campaigns")
      .select("id,status,brief,created_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false }),
    loadProposals(db, userId),
    myAdvertiser(db),
    loadPasses(db, userId),
  ]);
  const list = campaigns ?? [];
  const work = summarizeWork(proposals, "brand");
  const withProposals = new Set(proposals.map((p) => p.campaign_id));
  const drafts = list.filter((c) => c.status === "draft");
  const open = list.filter((c) => c.status === "published");
  const quiet = open.filter((c) => !withProposals.has(c.id));
  const steps = onboardingSteps({
    advertiser: advertiser?.registered,
    role: "brand",
    name: name ?? undefined,
    campaigns: list.length,
    creatorProfile: null,
  });
  const incomplete = steps.some((s) => !s.done);
  const needsCampaign = drafts.length + quiet.length;
  return (
    <>
      <PageHeader
        title={`${name ?? "광고주"}님의 워크스페이스`}
        description="지금 처리할 일과 진행 중인 협업을 확인하세요"
        actions={
          <Link className="button primary" href="/campaigns/new">
            캠페인 만들기
          </Link>
        }
      />
      <RestrictionNotices userId={userId} db={db} />
      <Kpis
        label="현황"
        items={[
          { label: "응답 필요", value: work.needAction, href: "/dashboard/proposals?need=1" },
          { label: "모집 중 캠페인", value: open.length, href: "/dashboard/campaigns?status=published" },
          { label: "진행 중 협업", value: work.active, href: "/dashboard/proposals?stage=progress" },
          { label: "조치 필요 캠페인", value: needsCampaign, href: "/dashboard/campaigns" },
        ]}
      />
      {incomplete && <Checklist title="시작하기" steps={steps} />}
      <div className="ws-cols">
        <ActionQueue rows={proposals} role="brand" />
        <section className="ws-section" aria-labelledby="ws-camp">
          <header>
            <h2 id="ws-camp">조치가 필요한 캠페인</h2>
            <Link href="/dashboard/campaigns">전체 보기</Link>
          </header>
          {needsCampaign ? (
            <ul className="ws-queue">
              {[...drafts.map((c) => ({ c, why: "작성 중 · 게시 전" })), ...quiet.map((c) => ({ c, why: "모집 중 · 아직 지원·제안 없음" }))]
                .slice(0, 6)
                .map(({ c, why }) => (
                  <li key={c.id}>
                    <Link href={c.status === "draft" ? `/campaigns/${c.id}/edit` : `/campaigns/${c.id}`}>
                      <span>
                        <strong>{c.brief.title}</strong>
                        <small>{why}</small>
                      </span>
                      <span className="ws-go">{c.status === "draft" ? "이어서 작성 →" : "확인 →"}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          ) : list.length ? (
            <p className="ws-notice">조치가 필요한 캠페인이 없습니다</p>
          ) : (
            <EmptyState
              title="아직 등록한 캠페인이 없습니다"
              hint="캠페인을 게시하면 크리에이터의 지원을 받을 수 있습니다"
              action={
                <Link className="button primary small" href="/campaigns/new">
                  첫 캠페인 만들기
                </Link>
              }
            />
          )}
        </section>
      </div>
      <PassSummary passes={passes} />
    </>
  );
}

async function CreatorOverview({
  db,
  userId,
  name,
}: {
  db: Db;
  userId: string;
  name?: string | null;
}) {
  const [proposals, { data: creatorProfile }, channelsRes, passes, savedChannels, savedLists] =
    await Promise.all([
      loadProposals(db, userId),
      db.from("creators").select("published").eq("owner_id", userId).maybeSingle(),
      db.rpc("ops_own_channels"),
      loadPasses(db, userId),
      readSavedYoutube(db),
      readSavedLists(db),
    ]);
  const channels = Array.isArray(channelsRes.data) ? channelsRes.data : [];
  const verified = channels.some((c: { verified?: boolean }) => c.verified === true);
  const work = summarizeWork(proposals, "creator");
  const steps = [
    ...onboardingSteps({
      role: "creator",
      name: name ?? undefined,
      campaigns: 0,
      creatorProfile,
    }),
    { label: "YouTube 채널 소유권 인증", done: verified, href: "/settings/youtube" },
  ];
  const incomplete = steps.some((s) => !s.done);
  const applications = proposals.filter((p) => p.kind === "application");
  const byStage = (Object.keys(STAGES) as Stage[]).map((k) => ({
    k,
    n: applications.filter((p) => stageOf(p.status) === k).length,
  }));
  const savedCount =
    (savedChannels?.length ?? 0) +
    (savedLists?.reduce((n, l) => n + l.items.length, 0) ?? 0);
  return (
    <>
      <PageHeader
        title={`${name ?? "크리에이터"}님의 워크스페이스`}
        description="받은 제안과 지원 현황, 프로필 완성도를 확인하세요"
        actions={
          <Link className="button primary" href="/jobs">
            캠페인 찾아보기
          </Link>
        }
      />
      <RestrictionNotices userId={userId} db={db} />
      <Kpis
        label="현황"
        items={[
          { label: "새 제안", value: work.invitations, href: "/dashboard/proposals?need=1" },
          { label: "응답·제출 필요", value: work.needAction, href: "/dashboard/proposals?need=1" },
          { label: "진행 중 협업", value: work.active, href: "/dashboard/proposals?stage=progress" },
          { label: "저장한 항목", value: savedCount, href: "/dashboard/saved" },
        ]}
      />
      {incomplete && <Checklist title="프로필·채널 완성도" steps={steps} />}
      <div className="ws-cols">
        <ActionQueue rows={proposals} role="creator" />
        <section className="ws-section" aria-labelledby="ws-apps">
          <header>
            <h2 id="ws-apps">내 지원 현황</h2>
            <Link href="/dashboard/proposals">전체 보기</Link>
          </header>
          {applications.length ? (
            <ul className="ws-queue">
              {byStage.map(({ k, n }) => (
                <li key={k}>
                  <Link href={`/dashboard/proposals?stage=${k}`}>
                    <span>
                      <strong>{STAGES[k].label}</strong>
                    </span>
                    <span className={n ? undefined : "ws-meta"}>{n}건</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="아직 지원한 캠페인이 없습니다"
              hint="모집 중인 캠페인에서 채널을 선택해 지원할 수 있습니다"
              action={
                <Link className="button primary small" href="/jobs">
                  캠페인 찾아보기
                </Link>
              }
            />
          )}
        </section>
      </div>
      <PassSummary passes={passes} />
    </>
  );
}

async function count(
  q: PromiseLike<{ count: number | null; error: unknown }>,
): Promise<number | null> {
  try {
    const r = await q;
    return r.error ? null : r.count;
  } catch {
    return null;
  }
}

async function AdminOverview({ db, name }: { db: Db; name?: string | null }) {
  const { data: ops, error } = await db.rpc("ops_current_role");
  const authorized = !error && typeof ops === "string";
  const head = { count: "exact" as const, head: true };
  const [reports, claims, inquiries, paid, pendingOrders, brands, creators] = authorized
    ? await Promise.all([
        count(db.from("reports").select("id", head).in("status", ["pending", "in_review"])),
        count(db.from("creator_claims").select("id", head).eq("status", "pending")),
        count(db.from("inquiries").select("id", head).neq("status", "closed")),
        count(db.from("orders").select("id", head).eq("status", "paid")),
        count(db.from("orders").select("id", head).eq("status", "pending")),
        count(db.from("profiles").select("id", head).eq("role", "brand")),
        count(db.from("profiles").select("id", head).eq("role", "creator")),
      ])
    : [null, null, null, null, null, null, null];
  const v = (n: number | null) => (n === null ? "-" : n);
  const queue = [
    { label: "신고·정정 요청", n: reports, href: "/admin#admin-operations", hint: "미처리·검토 중" },
    { label: "채널 소유권 검토", n: claims, href: "/admin#admin-operations", hint: "승인 대기" },
    { label: "답변 대기 문의", n: inquiries, href: "/admin#admin-operations", hint: "닫히지 않은 문의" },
  ];
  return (
    <>
      <PageHeader
        title={`${name ?? "관리자"}님의 운영 개요`}
        description="처리 대기 건과 집계는 운영 데이터에서 직접 읽어옵니다"
        actions={
          <Link className="button primary" href="/admin">
            운영 관리로 이동
          </Link>
        }
      />
      {!authorized ? (
        <p className="ws-notice">
          운영 데이터는 OTP 확인을 마친 운영자에게만 공개됩니다.{" "}
          <Link href="/admin/security">OTP 확인하기</Link>
        </p>
      ) : (
        <>
          <section className="ws-section" aria-labelledby="ws-mod">
            <header>
              <h2 id="ws-mod">검토 대기열</h2>
            </header>
            <ul className="ws-queue">
              {queue.map((q) => (
                <li key={q.label}>
                  <Link href={q.href}>
                    <span>
                      <strong>{q.label}</strong>
                      <small>{q.hint}</small>
                    </span>
                    <span>
                      {q.n ? <Chip tone="warn">{q.n}건</Chip> : <span className="ws-meta">{v(q.n)}{q.n === 0 && "건"}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <div className="ws-cols">
            <section className="ws-section" aria-labelledby="ws-pay">
              <header>
                <h2 id="ws-pay">결제 (TEST)</h2>
              </header>
              <Kpis
                label="결제"
                items={[
                  { label: "결제 완료", value: v(paid) },
                  { label: "결제 대기", value: v(pendingOrders) },
                ]}
              />
            </section>
            <section className="ws-section" aria-labelledby="ws-users">
              <header>
                <h2 id="ws-users">가입자</h2>
              </header>
              <Kpis
                label="가입자"
                items={[
                  { label: "광고주", value: v(brands) },
                  { label: "크리에이터", value: v(creators) },
                ]}
              />
            </section>
          </div>
        </>
      )}
    </>
  );
}
