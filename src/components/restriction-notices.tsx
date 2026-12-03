import type { supabase } from "@/lib/supabase";
import { RestrictionAppeal } from "@/components/safety";

// Active contact restrictions (D062) with the appeal form; rendered where messaging happens.
export async function RestrictionNotices({
  userId,
  db,
}: {
  userId: string;
  db: Awaited<ReturnType<typeof supabase>>;
}) {
  const { data } = await db
    .from("contact_restrictions")
    .select("id,reason,ends_at,appeal,lifted_at")
    .eq("user_id", userId)
    .is("lifted_at", null)
    .gt("ends_at", new Date().toISOString());
  return (
    <>
      {data?.map((r) => (
        <div className="ws-notice" role="status" key={r.id} data-testid="restriction">
          <strong>운영 검토로 새 제안·메시지 보내기가 일시 제한되었습니다</strong>
          <p>
            사유: {r.reason} · 해제 예정{" "}
            {new Date(r.ends_at).toLocaleString("ko-KR", {
              timeZone: "Asia/Seoul",
            })}
          </p>
          {r.appeal ? (
            <p>이의신청 접수됨 — 운영자가 검토 중입니다</p>
          ) : (
            <RestrictionAppeal restrictionId={r.id} />
          )}
        </div>
      ))}
    </>
  );
}
