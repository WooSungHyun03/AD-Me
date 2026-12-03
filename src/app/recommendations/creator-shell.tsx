import Link from "next/link";
import { currentUser, supabase } from "@/lib/supabase";

export const creatorPages = [
  { href: "/recommendations/influencers", key: "influencers", title: "나와 잘 맞는 인플루언서", note: "협업 파트너 추천" },
  { href: "/recommendations/collabs", key: "collabs", title: "나와 잘 맞는 협업공고", note: "크리에이터 협업 모집" },
  { href: "/recommendations/brands", key: "brands", title: "나와 잘 맞는 광고주", note: "브랜드·업종 매칭" },
  { href: "/recommendations/campaigns", key: "campaigns", title: "나와 잘 맞는 캠페인 공고", note: "지원서 일괄 발송" },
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
  return { signedIn: Boolean(user), isCreator: role === "creator" };
}

/** Page frame shared by the four creator recommendation pages: title, AI note, and the tab bar. */
export function CreatorShell({ active, title, lead, children }: { active: (typeof creatorPages)[number]["key"]; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section className="figma-width ia-recommendations">
      <p className="figma-eyebrow">AD ME AI MATCHING</p>
      <h1 className="page-title">{title}</h1>
      <p>{lead}</p>
      <nav className="ia-mode-switch" aria-label="인플루언서 추천 항목">
        {creatorPages.map((page, i) => (
          <Link key={page.key} href={page.href} aria-current={page.key === active ? "page" : undefined}>
            <strong>{i + 1}. {page.title}</strong>
            <span>{page.note}</span>
          </Link>
        ))}
      </nav>
      {children}
      <p><Link href="/recommendations?mode=advertiser">광고주로 추천받기</Link></p>
    </section>
  );
}
