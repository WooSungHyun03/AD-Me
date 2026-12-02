import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { isDemoMode } from "@/lib/mode";
import { privateActivityAllowed } from "@/lib/private-activity";
import { productName, passBalance } from "@/lib/billing";
import { CancelOrder } from "@/components/cancel-order";

export const metadata = { title: "결제·이용권", robots: { index: false, follow: false } };

// D068: TEST order states in Korean; only paid TEST orders offer the guarded cancel.
const ORDER_STATUS: Record<string, string> = {
  pending: "결제 대기",
  paid: "결제 완료",
  failed: "결제 실패",
  cancelled: "취소 완료",
};
const USAGE_STATUS: Record<string, string> = {
  grant: "지급",
  reserve: "이용 예약",
  consume: "이용 완료",
  release: "예약 반환",
  revoke: "회수",
};

export default async function WorkspaceBilling() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!(isDemoMode() || (await privateActivityAllowed()))) notFound();
  const db = await supabase();
  const [{ data: orders }, { data: entitlements }, { data: usage, error: usageError }] =
    await Promise.all([
      db
        .from("orders")
        .select("id,sku,amount,status,created_at")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false }),
      db
        .from("entitlements")
        .select("*")
        .eq("owner_id", user.id)
        .is("revoked_at", null) // D069: a revoked TEST pass is not shown as active
        .gt("expires_at", new Date().toISOString()),
      db
        .from("credit_ledger")
        .select("id,kind,delta,balance,created_at,entitlements(sku)")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
  const date = (v: string) =>
    new Date(v).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
  return (
    <>
      <div className="ws-head">
        <div>
          <span className="figma-eyebrow">이용권</span>
          <h1>결제·이용권</h1>
          <p>학교 프로젝트 시연 서비스라 실제 요금은 청구되지 않아요</p>
        </div>
        <Link className="button outline small" href="/pricing">
          요금제 보기
        </Link>
      </div>
      <section className="ws-section" aria-labelledby="ws-pass">
        <header>
          <h2 id="ws-pass">보유 이용권</h2>
        </header>
        {entitlements?.length ? (
          <ul className="ws-list">
            {entitlements.map((e) => (
              <li key={e.id}>
                <div>
                  <h3>{productName(e.sku)}</h3>
                  <p>
                    {passBalance(e.sku, e.credits)} · {date(e.expires_at)} 만료
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ws-notice">보유 중인 이용권이 없습니다</p>
        )}
      </section>
      <section className="ws-section" aria-labelledby="ws-orders">
        <header>
          <h2 id="ws-orders">결제 내역</h2>
        </header>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>상품</th>
                <th>금액</th>
                <th>상태</th>
                <th>주문일</th>
                <th>취소</th>
              </tr>
            </thead>
            <tbody>
              {orders?.map((o) => (
                <tr key={o.id}>
                  <td>{productName(o.sku)}</td>
                  <td>{o.amount.toLocaleString()}원</td>
                  <td>{ORDER_STATUS[o.status] ?? "상태 확인 중"}</td>
                  <td>{date(o.created_at)}</td>
                  <td>{o.status === "paid" && <CancelOrder orderId={o.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!orders?.length && <p className="empty">결제 내역이 없습니다</p>}
        </div>
      </section>
      <section className="ws-section" aria-labelledby="ws-usage">
        <header>
          <h2 id="ws-usage">최근 이용 내역</h2>
        </header>
        {usageError ? (
          <p role="alert">이용 내역을 불러오지 못했습니다</p>
        ) : usage?.length ? (
          <ul className="pass-usage">
            {usage.map((row) => {
              const item = row.entitlements as unknown as { sku: string } | null;
              return (
                <li key={row.id}>
                  <strong>{productName(item?.sku ?? "")}</strong>
                  <span>
                    {USAGE_STATUS[row.kind] ?? "이용권 변경"} · {row.delta > 0 ? "+" : ""}
                    {row.delta} · 잔여 {row.balance}
                  </span>
                  <time dateTime={row.created_at}>
                    {new Date(row.created_at).toLocaleString("ko-KR", {
                      timeZone: "Asia/Seoul",
                    })}
                  </time>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted">아직 이용 내역이 없습니다</p>
        )}
      </section>
    </>
  );
}
