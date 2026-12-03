import Link from "next/link";
import { currentUser, supabase } from "@/lib/supabase";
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

  const overview = { href: "/dashboard", label: "개요", exact: true };
  const saved = {
    href: "/dashboard/saved",
    label: "저장·후보",
    also: ["/lists", "/saved-searches"],
  };
  const bulk = { href: "/dashboard/bulk-message", label: "일괄 발송" };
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

  // Work only: account, billing and profile settings live under /settings. Chat and discovery are in the top bar.
  let groups: WorkspaceNavGroup[];
  if (role === "creator") {
    groups = [
      { items: [overview] },
      { label: "업무", items: [{ href: "/dashboard/proposals", label: "지원·제안" }, bulk, saved] },
      { label: "기록", items: [{ href: "/ad-history/new", label: "광고 이력 제출" }, requests] },
    ];
  } else if (role === "brand") {
    groups = [
      { items: [overview] },
      {
        label: "업무",
        items: [
          { href: "/dashboard/campaigns", label: "캠페인" },
          { href: "/dashboard/proposals", label: "제안·지원" },
          bulk,
          saved,
        ],
      },
      { label: "브랜드", items: [{ href: "/brand/products", label: "광고 상품" }, requests] },
    ];
  } else {
    groups = [{ items: [overview] }, opsGroup];
  }
  if ((role === "creator" || role === "brand") && ops) groups.splice(1, 0, opsGroup);

  return (
    <section className="figma-width ws-shell">
      <LiveMessages />
      <aside className="ws-side">
        <WorkspaceNav groups={groups} />
        <Link className="ws-account-link" href="/settings">계정 설정 →</Link>
      </aside>
      <div className="ws-main">{children}</div>
    </section>
  );
}
