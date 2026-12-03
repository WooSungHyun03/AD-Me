"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type AccountTab = { href: string; label: string; also?: string[] };

/** Horizontal tab bar of the account area; one tab is current for the page being shown. */
export function AccountTabs({ tabs }: { tabs: AccountTab[] }) {
  const path = usePathname();
  const on = (t: AccountTab) => path === t.href || path.startsWith(t.href + "/") || (t.also ?? []).some((h) => path === h || (h !== "/settings" && path.startsWith(h + "/")));
  return (
    <nav className="acct-tabs" aria-label="설정 메뉴">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={on(t) ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
