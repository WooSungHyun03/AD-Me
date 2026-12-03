import { redirect } from "next/navigation";
import { context } from "@/lib/api";
import { PageHeader } from "@/components/ws-ui";
import { ReviewInbox } from "@/components/review-inbox";
export default async function Reviews({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const c = await context();
  if (!c) redirect("/login");
  if (c.role !== "admin")
    return (
      <PageHeader title="관리자 권한이 필요합니다" />
    );
  const { data: allowed, error } = await c.db.rpc("is_admin");
  if (error || allowed !== true) redirect("/admin/security");
  const { cursor } = await searchParams;
  return (
    <>
      <PageHeader
        title="근거 검토함"
        description="원본 주장·당사자 입장·확인된 사실을 구분하고 현재 버전을 검토합니다"
        crumbs={[{ label: "운영 관리", href: "/admin" }, { label: "근거 검토함" }]}
      />
      <ReviewInbox db={c.db} cursor={cursor} path="/admin/reviews" />
    </>
  );
}
