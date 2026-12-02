import { currentUser, supabase } from "@/lib/supabase";
import { isDemoMode } from "@/lib/mode";
import { privateActivityAllowed } from "@/lib/private-activity";
import { LiveMessages } from "@/components/live-chat";
import {
  WorkspaceNav,
  type WorkspaceNavGroup,
} from "@/components/workspace-nav";
import "@/app/features.css";
import "@/app/dashboard/workspace.css";

/**
 * One shell for every signed-in area: overview, proposals, saved, billing, settings, reports and admin.
 * Navigation is role specific and grouped by purpose; duplicated entries (saved creators, shortlists and
 * saved searches) live behind a single "저장·후보" item with tabs on the page itself.
 */
export async function WorkspaceFrame({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUser();
  if (!user) return <section className="figma-width ws-shell"><div className="ws-main">{children}</div></section>;
  const db = await supabase();
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const role = profile?.role as string | undefined;
  const billing = isDemoMode() || (await privateActivityAllowed());

  const overview = { href: "/dashboard", label: "개요", exact: true };
  const chat = { href: "/chats", label: "채팅", kind: "chat" as const };
  const saved = {
    href: "/dashboard/saved",
    label: "저장·후보",
    also: ["/lists", "/saved-searches"],
  };
  const pass = billing
    ? [{ href: "/dashboard/billing", label: role === "creator" ? "이용권" : "결제·이용권" }]
    : [];
  const settings = { href: "/settings", label: "설정", not: ["/settings/youtube"] };
  const requests = { href: "/reports", label: "신고·자료 요청" };

  // Delegated operations staff keep their brand/creator role; the ops links follow the ops role, not the profile role.
  const { data: ops } = await db.rpc("ops_current_role");
  const opsGroup: WorkspaceNavGroup = {
    label: "운영",
    items: [
      { href: "/admin", label: "운영 관리", exact: true },
      { href: "/admin/intelligence", label: "수집·AI 운영 콘솔" },
      ...(ops === "super" ? [{ href: "/admin/reviews", label: "근거 검토함" }] : []),
    ],
  };

  let groups: WorkspaceNavGroup[];
  if (role === "creator") {
    groups = [
      { items: [overview] },
      {
        label: "업무",
        items: [
          { href: "/dashboard/proposals", label: "지원·제안" },
          { href: "/collabs", label: "협업 모집" },
          chat,
        ],
      },
      {
        label: "내 프로필",
        items: [
          { href: "/settings/youtube", label: "프로필·채널" },
          { href: "/ad-history/new", label: "광고 이력 제출" },
        ],
      },
      {
        label: "탐색",
        items: [
          { href: "/recommendations?mode=creator", label: "AI 파트너 탐색" },
          saved,
        ],
      },
      { label: "계정", items: [...pass, settings, requests] },
    ];
  } else if (role === "brand") {
    groups = [
      { items: [overview] },
      {
        label: "업무",
        items: [
          { href: "/dashboard/campaigns", label: "캠페인" },
          { href: "/dashboard/proposals", label: "제안·지원" },
          chat,
          { href: "/dashboard/bulk-message", label: "메시지 일괄 발송" },
        ],
      },
      {
        label: "탐색",
        items: [
          { href: "/recommendations?mode=advertiser", label: "AI 크리에이터 탐색" },
          saved,
        ],
      },
      {
        label: "브랜드",
        items: [
          { href: "/brand/products", label: "광고 상품" },
          { href: "/settings/team", label: "팀" },
        ],
      },
      {
        label: "계정",
        items: [
          ...pass,
          { ...settings, not: ["/settings/team"] },
          requests,
        ],
      },
    ];
  } else {
    groups = [
      { items: [overview] },
      opsGroup,
      { label: "계정", items: [settings] },
    ];
  }
  if ((role === "creator" || role === "brand") && ops) groups.splice(1, 0, opsGroup);

  return (
    <section className="figma-width ws-shell">
      <LiveMessages />
      <aside className="ws-side">
        <WorkspaceNav groups={groups} />
      </aside>
      <div className="ws-main">{children}</div>
    </section>
  );
}
