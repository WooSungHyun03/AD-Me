import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { AccountForm, PreferencesForm } from "@/components/account-form";
import { ProfileForm } from "@/components/profile-form";
import { BrandAccountForm } from "@/components/brand-account-form";
import { ConsentSettings } from "@/components/consent-settings";
import { AccountDeletionForm } from "@/components/account-deletion-form";
import { EmailForm, PasswordForm } from "@/components/account-auth-forms";
import { PrivacyExport } from "@/components/privacy-panel";
import { getConfig } from "@/lib/config";
import { PortfolioFiles } from "@/components/portfolio-files";
import { UnblockButton } from "@/components/safety";
import { TeamPanel } from "@/components/team-panel";
import { categories } from "@/lib/catalog";
import { PURPOSES } from "@/lib/consent";
import { logout } from "@/app/actions";
import { CompanyInfoForm } from "@/components/company-info-form";
import { companyDetailsSchema } from "@/lib/company-info";
import { PageHeader } from "@/components/ws-ui";
import { AccountAvatar } from "@/components/account-avatar";

const titles = { account: "계정", security: "보안", notifications: "알림", privacy: "개인정보", creator: "인플루언서 설정", advertiser: "광고주 설정", team: "팀" } as const;
type Section = keyof typeof titles;
const links: [string,string][] = [["/settings/account","계정"],["/settings/security","보안"],["/settings/notifications","알림"],["/settings/privacy","개인정보"],["/settings/creator","인플루언서 설정"],["/settings/advertiser","광고주 설정"],["/settings/team","팀"]];
export function settingsLinks(role: string | undefined) { return links.filter(([href]) => href !== (role === "brand" ? "/settings/creator" : role === "creator" ? "/settings/advertiser" : "/settings/creator") && (href !== "/settings/team" || role === "brand") && (href !== "/settings/advertiser" || role === "brand" || role === "creator")); }
const actionText: Record<string,string> = { created:"내보내기 요청", downloaded:"내려받기 완료", expired:"만료된 링크 사용 거부", reused:"이미 사용한 링크 재사용 거부", denied:"접근 거부" };
export async function SettingsSection({ section }: { section: Section }) {
 const user=await currentUser(); if(!user) redirect("/login"); const db=await supabase();
 const [{data:profile},{data:creator},{data:files},{data:blocks},{data:access},{data:brand, error:brandError}, intake, avatar]=await Promise.all([
  db.from("profiles").select("name,role,analytics_opt_out,service_email,marketing_email,marketing_at,interests").eq("id",user.id).maybeSingle(),
  db.from("creators").select("profile,published,moderation_locked").eq("owner_id",user.id).maybeSingle(),
  db.from("uploads").select("id,original_name,mime,size_bytes,created_at").is("deleted_at",null).order("created_at",{ascending:false}),
  db.rpc("my_blocks"), db.from("privacy_access_log").select("id,action,created_at").eq("user_id",user.id).order("id",{ascending:false}).limit(10),
  profileRoleBrand(db, user.id), db.rpc("deletion_intake_status"), db.rpc("my_account_avatar")
 ]);
 const brandAccount=brand;
 const parsedCompany=brandAccount?.id?companyDetailsSchema.safeParse((await db.from("brand_profiles").select("details").eq("id",brandAccount.id).maybeSingle()).data?.details??{}):null;
 const companyInfo=parsedCompany?.success?parsedCompany.data:undefined;
 const nav=<nav className="ws-subnav" aria-label="설정 메뉴">{settingsLinks(profile?.role).map(([href,label])=><Link aria-current={href.endsWith("/"+section)?"page":undefined} key={href} href={href}>{label}</Link>)}</nav>;
 return <><PageHeader title={titles[section]} description={`${profile?.name ?? ""} · ${user.email}`} crumbs={[{label:"설정",href:"/settings/account"},{label:titles[section]}]} />{nav}<div className="ws-settings-body">
 {section==="account"&&<><section className="account-panel"><h2>기본 정보</h2>{avatar.error?<p role="alert">프로필 이미지를 불러오지 못했습니다. 다시 시도해주세요</p>:<AccountAvatar initial={typeof avatar.data==="string"?avatar.data:null}/>}<AccountForm name={profile?.name??""} optOut={profile?.analytics_opt_out??false}/></section><section className="account-panel"><h2>로그인 관리</h2><p>현재 계정에서 로그아웃할 수 있습니다</p><form action={logout}><button className="button outline">로그아웃</button></form></section></>}
 {section==="security"&&<><section className="account-panel account-security" aria-labelledby="password-heading"><h2 id="password-heading">비밀번호 변경</h2><p>새 비밀번호는 10자 이상이어야 합니다. 변경을 마치면 다시 로그인해주세요</p><PasswordForm needsCode={Boolean(user.factors?.some(f=>f.status==="verified"))}/></section><section className="account-panel"><h2>이메일 관리</h2><p>현재 이메일: {user.email} · {user.email_confirmed_at?"인증 완료":"인증 필요"}</p><p>확인 메일의 안내를 완료하기 전까지 기존 이메일로 로그인할 수 있습니다</p>{getConfig().features.mail==="enabled"?<EmailForm/>:<p role="status">이메일 변경 서비스 연결을 준비 중입니다</p>}</section></>}
 {section==="notifications"&&<section className="account-panel"><h2>알림과 관심 분야</h2><PreferencesForm serviceEmail={profile?.service_email??true} marketingEmail={profile?.marketing_email??false} marketingAt={profile?.marketing_at??null} interests={profile?.interests??[]} categories={categories} purposes={PURPOSES}/></section>}
 {section==="privacy"&&<><section className="account-panel"><h2>개인정보 동의</h2><ConsentSettings/></section><section className="account-panel"><h2>차단한 상대</h2>{blocks?.length?<ul className="ia-block-list">{blocks.map((b:{blocked_id:string;name:string})=><li key={b.blocked_id} data-testid="blocked-user"><span>{b.name}</span><UnblockButton userId={b.blocked_id}/></li>)}</ul>:<p>차단한 상대가 없습니다. 협업 화면에서 상대를 차단할 수 있습니다</p>}</section><section className="account-panel"><h2>내 데이터</h2><PrivacyExport/><h3>개인정보 접근 기록</h3>{access?.length?<ul data-testid="privacy-log">{access.map(a=><li key={a.id}>{new Date(a.created_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})} · {actionText[a.action]??a.action}</li>)}</ul>:<p>아직 기록이 없습니다</p>}</section><AccountDeletionForm enabled={!intake.error&&intake.data===true}/></>}
 {section==="creator"&&<section className="account-panel"><h2>채널과 공개 프로필</h2>{profile?.role!=="creator"?<p role="status">인플루언서 설정은 크리에이터 계정에서 이용할 수 있습니다</p>:<>{creator?.moderation_locked&&<p className="notice" role="status">운영 검토로 비공개 처리된 프로필입니다. 내용 수정은 가능하지만 공개 전환은 운영자 검토 후 가능합니다</p>}<p><Link className="button outline" href="/settings/youtube">YouTube 채널 연결</Link></p><ProfileForm initial={creator?{...creator.profile,published:creator.published}:undefined}/><PortfolioFiles files={files??[]}/></>}</section>}
 {section==="creator"&&profile?.role==="creator"&&<section className="account-panel"><ConsentSettings/></section>}
 {section==="advertiser"&&<section className="account-panel"><h2>공개 광고주 프로필</h2><p>브랜드 이름과 소개를 등록하고 공개 여부를 선택하세요</p>{profile?.role!=="brand"?<p role="status">광고주 계정에서 이용할 수 있는 설정입니다</p>:brandError?<p role="alert">광고주 정보를 불러오지 못했습니다. 기존 정보를 보호하기 위해 새로고침 후 다시 시도해주세요</p>:<BrandAccountForm name={profile?.name??""} brandId={brandAccount?.id} initial={brandAccount?{brandName:brandAccount.brand_name,industry:brandAccount.industry,introduction:brandAccount.introduction,published:brandAccount.published,contactName:brandAccount.contact_name??"",contactEmail:brandAccount.contact_email??"",contactVisibility:brandAccount.visibility==="collaborators"?"collaborators":"private"}:undefined}/>}</section>}
 {section==="advertiser"&&profile?.role==="brand"&&brandAccount?.id&&<section className="account-panel"><h2>기업 정보</h2><CompanyInfoForm initial={companyInfo}/></section>}
 {section==="advertiser"&&profile?.role==="brand"&&<section className="account-panel"><ConsentSettings/></section>}
 {section==="team"&&<TeamPanel/>}
 </div></>;
}
async function profileRoleBrand(db: Awaited<ReturnType<typeof supabase>>, userId:string) { const {data:profile}=await db.from("profiles").select("role").eq("id",userId).maybeSingle(); return profile?.role==="brand" ? await db.rpc("my_brand_account") : {data:null,error:null}; }
