import Link from "next/link";
import { redirect } from "next/navigation";
import { context } from "@/lib/api";
import { hasRecentAdminMfa } from "@/lib/admin-security";
import { supportScopes } from "@/lib/admin-support";
import { AdminSearch } from "@/components/admin-search";
import { PageHeader } from "@/components/ws-ui";
import { AdminOperations } from "@/components/admin-operations";
export const dynamic = "force-dynamic";
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const requested = Number((await searchParams).days);
  const days = [7, 30, 90].includes(requested) ? requested : 30;
  const c = await context();
  if (!c) redirect("/login");
  const { data: claims, error: claimsError } = await c.db.auth.getClaims(),
    { data: role, error: roleError } = await c.db.rpc("ops_current_role");
  if (
    claimsError ||
    claims?.claims.sub !== c.user.id ||
    !hasRecentAdminMfa(claims?.claims) ||
    roleError ||
    typeof role !== "string" ||
    !supportScopes[role]
  ) {
    const { data: eligible } = await c.db.rpc("ops_enrollment_role");
    if (eligible) redirect("/admin/security");
    return (
      <PageHeader title="관리자 권한이 필요합니다" description="운영 데이터는 허가된 운영자에게만 공개됩니다" />
    );
  }
  return (
    <>
      <PageHeader
        title="서비스 운영 현황"
        description="권한이 있는 자료를 검색하고 검토할 수 있습니다"
        crumbs={[{ label: "운영 관리" }]}
        actions={
          <>
            {role === "super" && (
              <a className="button outline small" href="#admin-operations">
                운영 패널
              </a>
            )}
            <Link className="button outline small" href="/admin/security">
              OTP 다시 확인
            </Link>
          </>
        }
      />
      <div className="figma-workspace-panel" id="admin-overview">
        <AdminSearch role={role} />
      </div>
      {role === "super" && <AdminOperations db={c.db} days={days} />}
    </>
  );
}
