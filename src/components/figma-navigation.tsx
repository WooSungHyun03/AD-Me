"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePathname } from "next/navigation";
import { Bell, LogOut, Menu, UserRound } from "lucide-react";
import { createBrowserClient } from "@supabase/ssr";

const pages = [
  { href: "/creators", label: "크리에이터 탐색" },
  { href: "/recommendations", label: "AI 추천" },
  { href: "/jobs", label: "캠페인" },
  { href: "/pricing", label: "요금제" },
  { href: "/dashboard", label: "워크스페이스" },
];

type NavigationUser = { id: string; name: string; role: string; email: string };
export function FigmaNavigation({ user: initialUser }: { user: NavigationUser | null }) {
  const mobileMenu = useRef<HTMLDetailsElement>(null);
  const [user, setUser] = useState(initialUser);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const db = createBrowserClient(url, key);
    const syncUser = async (session: Awaited<ReturnType<typeof db.auth.getSession>>["data"]["session"]) => {
      if (!session) {
        setUser(null);
        return;
      }
      const response = await fetch("/api/navigation", { cache: "no-store" }).catch(() => null);
      if (response?.ok) setUser(await response.json());
    };
    db.auth.getSession().then(({ data: sessionData }) => syncUser(sessionData.session));
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void syncUser(session), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [pathname, router]);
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
        {pages.map(({ href, label }) => (
          <Link key={href} href={href}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="figma-nav-account">
        {user ? (
          <>
            <Link href={user.role === "admin" ? "/admin" : "/dashboard"}>
              <UserRound size={16} aria-hidden="true" /> {user.name}
            </Link>
            <Link href="/notifications" aria-label="알림">
              <Bell size={17} aria-hidden="true" /> 알림
            </Link>
            <button className="button outline" type="button" onClick={async () => {
              const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
              const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
              if (url && key) await createBrowserClient(url, key).auth.signOut();
              setUser(null);
              router.push("/");
              router.refresh();
            }}><LogOut size={16} aria-hidden="true" /> 로그아웃</button>
          </>
        ) : (
          <>
            <Link href="/login">로그인</Link>
            <Link className="button primary" href="/signup">시작하기</Link>
          </>
        )}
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
          탐색 <Menu size={20} aria-hidden="true" />
        </summary>
        <nav aria-label="모바일 전체 메뉴" onClick={closeMenu}>
          {pages.map(({ href, label }) => (
            <Link className="button outline" key={href} href={href}>
              {label}
            </Link>
          ))}
          {user ? (
            <>
              <Link className="button outline" href={user.role === "admin" ? "/admin" : "/dashboard"}>{user.name} · 워크스페이스</Link>
              <Link className="button outline" href="/notifications">메시지·알림</Link>
              <Link className="button outline" href="/settings">계정 설정</Link>
              <button className="button outline" type="button" onClick={async () => {
                const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
                if (url && key) await createBrowserClient(url, key).auth.signOut();
                setUser(null); closeMenu(); router.push("/"); router.refresh();
              }}>로그아웃</button>
            </>
          ) : (
            <>
              <Link className="button outline" href="/login">로그인</Link>
              <Link className="button outline" href="/signup">회원가입</Link>
            </>
          )}
        </nav>
      </details>
    </header>
  );
}
