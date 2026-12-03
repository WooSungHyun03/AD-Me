"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, UserRound } from "lucide-react";
import { createBrowserClient } from "@supabase/ssr";
import { browserCookieOptions } from "@/lib/browser-auth-cookie";
import { NotificationBadge } from "./notifications";
import { ChatUnreadBadge } from "./chat-unread-badge";
import { ModeSwitch } from "./mode-switch";

const pages = [
  { href: "/creators", label: "탐색" },
  { href: "/recommendations", label: "AI 추천" },
  { href: "/pricing", label: "요금제" },
  { href: "/dashboard", label: "워크스페이스" },
  { href: "/chats", label: "채팅" },
];

type NavigationUser = { id: string; name: string; role: string; email: string };
export function FigmaNavigation({
  user: initialUser,
}: {
  user: NavigationUser | null;
}) {
  const mobileMenu = useRef<HTMLDetailsElement>(null);
  const [user, setUser] = useState(initialUser);
  // The server value is authoritative: when the layout re-renders with a different account/mode (e.g. after a mode
  // switch that lands on the same path), adopt it instead of keeping the first render's copy.
  const serverKey = initialUser ? `${initialUser.id}:${initialUser.role}:${initialUser.name}` : "";
  const [seenServerKey, setSeenServerKey] = useState(serverKey);
  if (serverKey !== seenServerKey) {
    setSeenServerKey(serverKey);
    setUser(initialUser);
  }
  const pathname = usePathname();
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const db = createBrowserClient(url, key, { cookieOptions: browserCookieOptions() });
    let active = true;
    let revision = 0;
    const syncUser = async (
      session: Awaited<
        ReturnType<typeof db.auth.getSession>
      >["data"]["session"],
    ) => {
      const request = ++revision;
      if (!session) {
        if (active) setUser(null);
        return;
      }
      const response = await fetch("/api/navigation", {
        cache: "no-store",
      }).catch(() => null);
      if (response?.ok) {
        const nextUser = await response.json();
        if (active && request === revision) setUser(nextUser);
      } else if (active && request === revision && response?.status === 401)
        setUser(null);
    };
    db.auth
      .getSession()
      .then(({ data: sessionData }) => syncUser(sessionData.session));
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void syncUser(session), 0);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [pathname]);
  function closeMenu() {
    if (mobileMenu.current) mobileMenu.current.open = false;
  }
  return (
    <header className="figma-nav">
      <Link href="/" aria-label="AD Me 홈" className="figma-logo">
        <Image
          src="/brand/figma/logo.png"
          alt="AD Me"
          width={207}
          height={69}
          priority
        />
      </Link>
      <nav className="figma-nav-links" aria-label="메인 메뉴">
        {pages.filter(({ href }) => !(user && href === "/chats")).map(({ href, label }) => (
          <Link key={href} href={href}>
            {label}
          </Link>
        ))}
        {user && <ChatUnreadBadge />}
      </nav>
      <div className="figma-nav-tools">
        {user && (
          <NotificationBadge key={user.id} userId={user.id} initial={0} />
        )}
        <div className="figma-nav-account">
          {user ? (
            <>
              <Link href="/settings">
                <UserRound size={16} aria-hidden="true" /> 내 정보
              </Link>
              <ModeSwitch role={user.role} />
              {user.role === "admin" && <Link href="/admin">운영 관리</Link>}
            </>
          ) : (
            <>
              <Link href="/login">로그인</Link>
              <Link className="button primary" href="/signup">
                시작하기
              </Link>
            </>
          )}
        </div>
      </div>
      <details
        ref={mobileMenu}
        className="figma-mobile-menu"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            closeMenu();
            mobileMenu.current?.querySelector("summary")?.focus();
          }
        }}
      >
        <summary>
          메뉴 <Menu size={20} aria-hidden="true" />
        </summary>
        <nav aria-label="모바일 전체 메뉴" onClick={closeMenu}>
          {pages.filter(({ href }) => !(user && href === "/chats")).map(({ href, label }) => (
            <Link className="button outline" key={href} href={href}>
              {label}
            </Link>
          ))}
          {user && <ChatUnreadBadge className="button outline" />}
          {user ? (
            <>
              <Link className="button outline" href="/settings">
                내 정보
              </Link>
              <ModeSwitch role={user.role} className="mode-switch--mobile" />
              {user.role === "admin" && (
                <Link className="button outline" href="/admin">
                  운영 관리
                </Link>
              )}
            </>
          ) : (
            <>
              <Link className="button outline" href="/login">
                로그인
              </Link>
              <Link className="button outline" href="/signup">
                회원가입
              </Link>
            </>
          )}
        </nav>
      </details>
    </header>
  );
}
