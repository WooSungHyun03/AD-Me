import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { isDemoMode } from "@/lib/mode";
import { privateActivityAllowed } from "@/lib/private-activity";
import { LiveMessages } from "@/components/live-chat";
import {
  WorkspaceNav,
  type WorkspaceNavItem,
} from "@/components/workspace-nav";
import "../../features.css";
import "../workspace.css";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await supabase();
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const role = profile?.role as string | undefined;
  // Same condition as the former dashboard billing section.
  const billing = isDemoMode() || (await privateActivityAllowed());

  const overview: WorkspaceNavItem = { href: "/dashboard", label: "개요", exact: true };
  const chat: WorkspaceNavItem = { href: "/chats", label: "채팅", kind: "chat" };
  const saved: WorkspaceNavItem = { href: "/dashboard/saved", label: "저장" };
  const pass: WorkspaceNavItem[] = billing
    ? [{ href: "/dashboard/billing", label: role === "creator" ? "이용권" : "결제·이용권" }]
    : [];
  const settings: WorkspaceNavItem = { href: "/settings", label: "설정" };
  const common: WorkspaceNavItem[] = [
    { href: "/lists", label: "후보 그룹" },
    { href: "/saved-searches", label: "저장 검색" },
    { href: "/reports", label: "신고·자료 요청" },
  ];

  let primary: WorkspaceNavItem[];
  let tools: WorkspaceNavItem[];
  if (role === "creator") {
    primary = [
      overview,
      { href: "/settings/youtube", label: "프로필·채널" },
      { href: "/dashboard/proposals", label: "지원 내역" },
      { href: "/collabs", label: "협업 모집" },
      chat,
      saved,
      ...pass,
      settings,
    ];
    tools = [
      { href: "/ad-history/new", label: "광고 이력 제출" },
      { href: "/recommendations?mode=creator", label: "AI 파트너 탐색" },
      ...common,
    ];
  } else if (role === "brand") {
    primary = [
      overview,
      { href: "/dashboard/campaigns", label: "캠페인" },
      { href: "/dashboard/proposals", label: "제안·지원" },
      chat,
      saved,
      ...pass,
      settings,
    ];
    tools = [
      { href: "/brand/products", label: "광고 상품" },
      { href: "/settings/team", label: "팀" },
      { href: "/dashboard/bulk-message", label: "메시지 일괄 발송" },
      { href: "/recommendations?mode=advertiser", label: "AI 크리에이터 탐색" },
      ...common,
    ];
  } else {
    primary = [overview, { href: "/admin", label: "운영 관리" }, settings];
    tools = common;
  }

  return (
    <section className="figma-width ws-shell">
      <LiveMessages />
      <aside className="ws-side">
        <p className="figma-eyebrow">워크스페이스</p>
        <WorkspaceNav primary={primary} tools={tools} />
      </aside>
      <div className="ws-main">{children}</div>
    </section>
  );
}
