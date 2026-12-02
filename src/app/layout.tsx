import type { Metadata } from "next";
import Link from "next/link";
import { FigmaNavigation } from "@/components/figma-navigation";
import "@fontsource-variable/noto-sans-kr";
import "./globals.css";
import "./marketplace-theme.css";
import "./figma-theme.css";
import "./polish.css";
import "./ia.css";
import "./design-v2.css";
import { isDemoMode } from "@/lib/mode";
import { siteUrl } from "@/lib/seo";
import { currentUser, supabase } from "@/lib/supabase";
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: "AD Me — 브랜드의 다음 파트너", template: "%s | AD Me" },
    description: "브랜드와 YouTube 크리에이터를 연결하는 광고 협업 플랫폼",
    icons: {
      icon: [
        { url: "/favicon.ico?v=20261130-purple", sizes: "16x16 32x32 48x48" },
        { url: "/brand/ad-me-symbol-purple.png", type: "image/png", sizes: "512x512" },
      ],
      apple: "/apple-touch-icon.png?v=20261130-purple",
    },
    manifest: "/site.webmanifest",
    openGraph: {
      siteName: "AD Me",
      locale: "ko_KR",
      type: "website",
      images: [{ url: "/brand/ad-me-logo.png", alt: "AD Me" }],
    },
    // D083: the TEST demo environment is never indexed.
    ...(isDemoMode() && { robots: { index: false, follow: false } }),
  };
}
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const navUser = await navigationUser();
  return (
    <html lang="ko">
      <body>
        <a className="skip" href="#main">
          본문으로 이동
        </a>
        <FigmaNavigation user={navUser} />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <footer className="figma-footer">
          <span>© 2026 AD Me · YouTube 크리에이터 협업 · 학교 프로젝트 시연 서비스로 일부 광고주와 크리에이터는 예시 정보입니다</span>
          <nav aria-label="서비스 안내">
            <Link href="/about">서비스·데이터 안내</Link>
            <Link href="/help">도움말·문의</Link>
            <Link href="/privacy">개인정보 처리방침</Link>
            <Link href="/terms">이용약관</Link>
            <Link href="/licenses">오픈소스 고지</Link>
          </nav>
        </footer>
      </body>
    </html>
  );
}

async function navigationUser(): Promise<{
  id: string;
  name: string;
  role: string;
  email: string;
} | null> {
  try {
    const user = await currentUser();
    if (!user) return null;
    const db = await supabase();
    const { data } = await db
      .from("profiles")
      .select("name,role")
      .eq("id", user.id)
      .maybeSingle();
    return {
      id: user.id,
      email: user.email ?? "",
      name: data?.name ?? user.email ?? "내 계정",
      role: data?.role ?? "creator",
    };
  } catch {
    return null;
  }
}
