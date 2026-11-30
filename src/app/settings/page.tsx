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
// D074: privacy access log labels (restored after merge a5f3326).
const actionText: Record<string, string> = {
  created: "내보내기 요청",
  downloaded: "내려받기 완료",
  expired: "만료된 링크 사용 거부",
  reused: "이미 사용한 링크 재사용 거부",
  denied: "접근 거부",
};
import { categories } from "@/lib/catalog";
import { PURPOSES } from "@/lib/consent";
import { logout } from "@/app/actions";
import { AccountAvatar } from "@/components/account-avatar";
export const metadata = {
  title: "내 정보",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function Settings() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await supabase();
  const intake = await db.rpc("deletion_intake_status");
  const { data: profile } = await db
    .from("profiles")
    .select(
      "name,role,analytics_opt_out,service_email,marketing_email,marketing_at,interests",
    )
    .eq("id", user.id)
    .single();
  const { data: creator } = await db
    .from("creators")
    .select("profile,published,moderation_locked")
    .eq("owner_id", user.id)
    .maybeSingle();
  // D027 private files, D062 blocks, D074 access log — all owner-scoped by RLS/RPC.
  const [{ data: files }, { data: blocks }, { data: access }] =
    await Promise.all([
      db
        .from("uploads")
        .select("id,original_name,mime,size_bytes,created_at")
        .is("deleted_at", null)
        .order("created_at", { ascending: false }),
      db.rpc("my_blocks"),
      db
        .from("privacy_access_log")
        .select("id,action,created_at")
        .eq("user_id", user.id)
        .order("id", { ascending: false })
        .limit(10),
    ]);
  const { data: brand, error: brandError } =
    profile?.role === "brand"
      ? await db.rpc("my_brand_account")
      : { data: null, error: null };
  const avatar = await db.rpc("my_account_avatar");
  return (
    <section className="figma-width account-settings">
      <span className="figma-eyebrow">ACCOUNT SETTINGS</span>
      <h1 className="page-title">내 정보</h1>
      <p>프로필부터 보안까지, 내 계정을 한곳에서 관리하세요</p>
      <p>
        {profile?.name} ·{" "}
        {profile?.role === "brand"
          ? "광고주"
          : profile?.role === "creator"
            ? "크리에이터"
            : "관리자"}{" "}
        · {user.email}
      </p>
      <nav className="account-settings-links" aria-label="내 정보 메뉴">
        <a href="#account-basics">기본 정보</a>
        <a href="#public-profile">공개 프로필</a>
        <a href="#account-preferences">알림 설정</a>
        <a href="#account-security">비밀번호 변경</a>
        <a href="#account-email">이메일 관리</a>
        <a href="#privacy">개인정보 관리</a>
        <a href="#account-deletion">회원탈퇴</a>
      </nav>
      <section className="account-panel" id="account-basics">
        <h2>기본 정보</h2>
        {avatar.error ? (
          <p role="alert">
            프로필 이미지를 불러오지 못했습니다. 다시 시도해주세요.
          </p>
        ) : (
          <AccountAvatar
            initial={typeof avatar.data === "string" ? avatar.data : null}
          />
        )}
        <AccountForm
          name={profile?.name ?? ""}
          optOut={profile?.analytics_opt_out ?? false}
        />
      </section>
      <section className="account-panel" id="public-profile">
        <h2>
          {profile?.role === "creator" ? "채널과 공개 프로필" : "브랜드 프로필"}
        </h2>
        {creator?.moderation_locked && (
          <p className="notice" role="status">
            운영 검토로 비공개 처리된 프로필입니다. 내용 수정은 가능하지만 공개
            전환은 운영자 검토 후 가능합니다.
          </p>
        )}
        {profile?.role === "creator" ? (
          <>
            <p>
              <Link className="button outline" href="/settings/youtube">
                크리에이터 등록하기
              </Link>
            </p>
            <ProfileForm
              initial={
                creator
                  ? { ...creator.profile, published: creator.published }
                  : undefined
              }
            />
            <PortfolioFiles files={files ?? []} />
          </>
        ) : profile?.role === "brand" ? (
          brandError ? (
            <p role="alert">
              브랜드 정보를 불러오지 못했습니다. 기존 정보를 보호하기 위해
              새로고침 후 다시 시도해주세요.
            </p>
          ) : (
            <BrandAccountForm
              name={profile.name}
              brandId={brand?.id}
              initial={
                brand
                  ? {
                      brandName: brand.brand_name,
                      industry: brand.industry,
                      introduction: brand.introduction,
                      published: brand.published,
                      contactName: brand.contact_name ?? "",
                      contactEmail: brand.contact_email ?? "",
                      contactVisibility:
                        brand.visibility === "collaborators"
                          ? "collaborators"
                          : "private",
                    }
                  : undefined
              }
            />
          )
        ) : null}
      </section>
      {profile?.role === "brand" ? (
        <section className="account-panel">
          <TeamPanel />
        </section>
      ) : null}
      <section className="account-panel" id="account-preferences">
        <h2>알림 설정</h2>
        <PreferencesForm
          serviceEmail={profile?.service_email ?? true}
          marketingEmail={profile?.marketing_email ?? false}
          marketingAt={profile?.marketing_at ?? null}
          interests={profile?.interests ?? []}
          categories={categories}
          purposes={PURPOSES}
        />
      </section>
      <section
        className="account-panel account-security"
        aria-labelledby="account-security"
      >
        <h2 id="account-security">비밀번호 변경</h2>
        <p>
          새 비밀번호는 10자 이상이어야 합니다. 변경을 마치면 다시
          로그인해주세요.
        </p>
        <PasswordForm
          needsCode={Boolean(
            user.factors?.some((factor) => factor.status === "verified"),
          )}
        />
      </section>
      <section className="account-panel" id="account-email">
        <h2>이메일 관리</h2>
        <p>
          현재 이메일: {user.email} ·{" "}
          {user.email_confirmed_at ? "인증 완료" : "인증 필요"}
        </p>
        <p>
          확인 메일의 안내를 완료하기 전까지 기존 이메일로 로그인할 수 있습니다.
        </p>
        {getConfig().features.mail === "enabled" ? (
          <EmailForm />
        ) : (
          <p role="status">이메일 변경 서비스 연결을 준비 중입니다.</p>
        )}
      </section>
      <section className="account-panel" id="privacy">
        <h2>개인정보 관리</h2>
        <ConsentSettings />
        <h2 id="blocks" style={{ marginTop: 55 }}>
          차단한 상대
        </h2>
        {blocks?.length ? (
          <ul style={{ display: "grid", gap: 12 }}>
            {blocks.map((b: { blocked_id: string; name: string }) => (
              <li
                key={b.blocked_id}
                data-testid="blocked-user"
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <span>{b.name}</span>
                <UnblockButton userId={b.blocked_id} />
              </li>
            ))}
          </ul>
        ) : (
          <p>
            차단한 상대가 없습니다. 협업 화면에서 상대를 차단할 수 있습니다.
          </p>
        )}
        <h3>내 데이터</h3>
        <PrivacyExport />
        <h3 style={{ marginTop: 36 }}>개인정보 접근 기록</h3>
        {access?.length ? (
          <ul data-testid="privacy-log">
            {access.map((a) => (
              <li key={a.id}>
                {new Date(a.created_at).toLocaleString("ko-KR", {
                  timeZone: "Asia/Seoul",
                })}{" "}
                · {actionText[a.action] ?? a.action}
              </li>
            ))}
          </ul>
        ) : (
          <p>아직 기록이 없습니다.</p>
        )}
      </section>
      <AccountDeletionForm enabled={!intake.error && intake.data === true} />
      <section
        className="account-panel account-security"
        aria-labelledby="account-session"
      >
        <h2 id="account-session">로그인 관리</h2>
        <p>다른 계정으로 이용하려면 현재 계정에서 로그아웃해주세요.</p>
        <form action={logout}>
          <button className="button outline">로그아웃</button>
        </form>
      </section>
    </section>
  );
}
