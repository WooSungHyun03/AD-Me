import Link from "next/link";
import { currentUser, supabase } from "@/lib/supabase";
import { isDemoMode } from "@/lib/mode";
import { privateActivityAllowed } from "@/lib/private-activity";
import { AccountTabs, type AccountTab } from "@/components/account-tabs";
import "@/app/features.css";
import "@/app/settings/account-shell.css";

const roleLabel: Record<string, string> = { creator: "인플루언서", brand: "광고주" };

/**
 * Frame of everything about the account itself (profile, security, notifications, privacy, billing, team).
 * Work lives in the workspace (/dashboard); this area is deliberately a different, single-column layout.
 */
export async function AccountFrame({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) return <section className="figma-width acct-shell"><div className="acct-body">{children}</div></section>;
  const db = await supabase();
  const { data: profile } = await db.from("profiles").select("role,name").eq("id", user.id).maybeSingle();
  const role = profile?.role as string | undefined;
  const billing = isDemoMode() || (await privateActivityAllowed());
  const tabs: AccountTab[] = [
    { href: "/settings/account", label: "계정", also: ["/settings"] },
    { href: "/settings/security", label: "보안" },
    { href: "/settings/notifications", label: "알림 설정" },
    { href: "/settings/privacy", label: "개인정보" },
    ...(role === "creator" ? [{ href: "/settings/creator", label: "인플루언서 프로필", also: ["/settings/youtube"] }] : []),
    ...(role === "brand" ? [{ href: "/settings/advertiser", label: "광고주 프로필" }, { href: "/settings/team", label: "팀" }] : []),
    ...(billing && (role === "creator" || role === "brand") ? [{ href: "/settings/billing", label: "결제·이용권" }] : []),
  ];
  const name = profile?.name?.trim() || "내 계정";
  return (
    <section className="figma-width acct-shell">
      <header className="acct-hero">
        <span className="acct-avatar" aria-hidden="true">{name.slice(0, 1)}</span>
        <div>
          <p className="acct-eyebrow">계정 설정{role && roleLabel[role] ? ` · ${roleLabel[role]}` : ""}</p>
          <p className="acct-name">{name}</p>
          <p>{user.email}</p>
        </div>
        <Link className="button outline small" href="/dashboard">워크스페이스로 돌아가기</Link>
      </header>
      <AccountTabs tabs={tabs} />
      <div className="acct-body">{children}</div>
    </section>
  );
}
