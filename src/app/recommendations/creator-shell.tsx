import Link from "next/link";
import { currentUser, supabase } from "@/lib/supabase";

export const creatorPages = [
  { href: "/recommendations/ad-partners", key: "ad", title: "AI기반 광고사 및 캠페인 추천", note: "조건에 맞는 광고주·캠페인 공고를 내 채널 기준으로 추천" },
  { href: "/recommendations/creator-partners", key: "creator", title: "AI기반 인플루언서 및 협업 추천", note: "조건에 맞는 크리에이터·협업 모집을 내 채널 기준으로 추천" },
  { href: "/recommendations/product-influencers", key: "product", title: "광고 상품에 맞는 인플루언서 추천", note: "상품 설명과 타깃으로 알맞은 크리에이터 찾기" },
] as const;

export async function creatorViewer() {
  const user = await currentUser();
  let role = "";
  if (user) {
    try {
      const { data } = await (await supabase()).from("profiles").select("role").eq("id", user.id).maybeSingle();
      role = data?.role ?? "";
    } catch { role = ""; }
  }
  return { signedIn: Boolean(user), isCreator: role === "creator" || role === "brand" };
}

/** Page frame shared by the four creator recommendation pages: title, AI note, and the tab bar. */
export function CreatorShell({ active, title, lead, children }: { active: (typeof creatorPages)[number]["key"]; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section className="figma-width ia-recommendations">
      <p className="figma-eyebrow">AD ME AI MATCHING</p>
      <h1 className="page-title">{title}</h1>
      <p>{lead}</p>
      <nav className="ia-mode-switch" aria-label="AI 추천 항목">
        {creatorPages.map((page, i) => (
          <Link key={page.key} href={page.href} aria-current={page.key === active ? "page" : undefined}>
            <strong>{i + 1}. {page.title}</strong>
            <span>{page.note}</span>
          </Link>
        ))}
      </nav>
      {children}
    </section>
  );
}
