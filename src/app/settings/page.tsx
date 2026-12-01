import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import Image from "next/image";
import { UserRound } from "lucide-react";
import { SettingsLegacyHash } from "./settings-legacy-hash";
export const metadata = { title: "설정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const links = [
  ["/settings/account", "계정", "이름과 프로필 이미지"],
  ["/settings/security", "보안", "비밀번호와 이메일"],
  ["/settings/notifications", "알림", "수신 설정과 관심 분야"],
  ["/settings/privacy", "개인정보", "동의와 데이터 관리"],
  ["/settings/creator", "인플루언서 설정", "채널과 포트폴리오"],
  ["/settings/advertiser", "광고주 설정", "광고주 공개 프로필"],
];
export default async function Settings() {
  const user = await currentUser(); if (!user) redirect("/login");
  const db = await supabase(); const [{data: profile}, avatar] = await Promise.all([
    db.from("profiles").select("name,role").eq("id", user.id).maybeSingle(), db.rpc("my_account_avatar"),
  ]);
  const hidden = profile?.role === "brand" ? "/settings/creator" : "/settings/advertiser";
  const shown = links.filter(([href]) => href !== hidden);
  return <section className="figma-width ia-settings"><SettingsLegacyHash /><aside className="ia-settings-nav"><p className="figma-eyebrow">MY AD ME</p><h1>설정</h1><p>계정과 프로필을 필요한 항목별로 관리하세요</p><nav aria-label="설정 메뉴">{shown.map(([href,label])=><Link key={href} href={href}>{label}</Link>)}</nav></aside><div className="ia-settings-overview"><section className="ia-settings-profile"><div className="account-avatar-preview">{!avatar.error && typeof avatar.data === "string" ? <Image unoptimized src={"/api/images/" + avatar.data} width={88} height={88} alt="내 프로필 이미지" /> : <UserRound size={36} aria-hidden="true" />}</div><div><span className="figma-eyebrow">내 계정</span><h2>{profile?.name ?? user.email}</h2><p>{user.email} · {profile?.role === "brand" ? "광고주" : profile?.role === "creator" ? "인플루언서" : "관리자"}</p></div></section><div className="ia-settings-cards">{shown.map(([href,label,hint],i)=><Link key={href} href={href}><span>0{i+1}</span><strong>{label}</strong><small>{hint}</small></Link>)}</div></div></section>;
}
