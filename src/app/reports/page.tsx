import Link from "next/link";
import { redirect } from "next/navigation";
import { context } from "@/lib/api";
import { ReviewInbox } from "@/components/review-inbox";
import { PageHeader } from "@/components/ws-ui";
import { MyRequests } from "@/components/my-requests";
export const metadata = { title: "신고·자료 요청", robots: { index: false } };
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const c = await context();
  if (!c) redirect("/login?next=/reports");
  const { cursor } = await searchParams;
  return (
    <>
      <PageHeader
        title="자료 검토와 당사자 입장"
        description="내가 제출했거나 내 프로필에 관한 비공개 자료를 확인합니다"
        crumbs={[{ label: "신고·자료 요청" }]}
        actions={
          <Link className="button primary small" href="/reports/new">
            정정·신고 요청하기
          </Link>
        }
      />
      <MyRequests db={c.db} userId={c.user.id} />
      <ReviewInbox db={c.db} cursor={cursor} path="/reports" />
    </>
  );
}
