"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

// shortcut: checks only that a Supabase auth cookie exists (keeps the layout static, no per-request auth call);
// an expired session still shows the workspace link, which then redirects to /login.
const hasSession = () =>
  /(?:^|;\s*)sb-[^=]+-auth-token(?:\.0)?=/.test(document.cookie);

export function HeaderAccount() {
  usePathname(); // re-read the cookie after login/logout navigations
  const signedIn = useSyncExternalStore(
    () => () => {},
    hasSession,
    () => false,
  );
  return signedIn ? (
    <div className="header-account">
      <Link className="button outline small" href="/dashboard">
        내 워크스페이스 <span>↗</span>
      </Link>
    </div>
  ) : (
    <div className="header-account">
      <Link href="/login">로그인</Link>
      <Link className="button primary small" href="/signup">
        회원가입
      </Link>
    </div>
  );
}
