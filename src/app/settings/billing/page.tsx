import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { isDemoMode } from "@/lib/mode";
import { privateActivityAllowed } from "@/lib/private-activity";
import { productName, passBalance } from "@/lib/billing";
import { CancelOrder } from "@/components/cancel-order";
import { groupPasses, splitOrders } from "@/lib/workspace-overview";
import { Chip, EmptyState, ErrorState, PageHeader, krDate, type Tone } from "@/components/ws-ui";

export const metadata = { title: "결제·이용권", robots: { index: false, follow: false } };

// D068: TEST order states in Korean; only paid TEST orders offer the guarded cancel.
const ORDER_STATUS: Record<string, string> = {
  pending: "결제 대기",
  paid: "결제 완료",
  failed: "결제 실패",
  cancelled: "취소 완료",
};
const ORDER_TONE: Record<string, Tone> = {
  pending: "warn",
  paid: "success",
  failed: "danger",
  cancelled: "neutral",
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
  const passes = groupPasses(entitlements ?? []);
  const { main, stale } = splitOrders(orders ?? []);
  const orderRows = (rows: NonNullable<typeof orders>) => (
    <div className="ws-table-wrap">
      <table className="ws-table is-stack">
        <thead>
          <tr>
            <th>상품</th>
            <th className="num">금액</th>
            <th>상태</th>
            <th>주문일</th>
            <th><span className="sr-only">작업</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.id}>
              <td>
                {productName(o.sku)}
                <Chip>TEST</Chip>
              </td>
              <td className="num" data-label="금액">{o.amount.toLocaleString()}원</td>
              <td data-label="상태">
                <Chip tone={ORDER_TONE[o.status]}>{ORDER_STATUS[o.status] ?? "상태 확인 중"}</Chip>
              </td>
              <td data-label="주문일">{krDate(o.created_at)}</td>
              <td className="actions">
                {o.status === "paid" && (
                  <details>
                    <summary className="button outline small">결제 취소</summary>
                    <CancelOrder orderId={o.id} />
                  </details>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      <PageHeader
        title="이용권과 주문 내역"
        description="보유 이용권과 주문 내역을 확인합니다"
        actions={
          <Link className="button outline small" href="/pricing">
            요금제 보기
          </Link>
        }
      />
      <p className="ws-notice is-test">
        TEST 환경입니다. 학교 프로젝트 시연 서비스라 실제 요금은 청구되지 않습니다.
      </p>
      <section className="ws-section" aria-labelledby="ws-pass">
        <header>
          <h2 id="ws-pass">보유 이용권</h2>
        </header>
        {passes.length ? (
          <div className="ws-table-wrap">
            <table className="ws-table is-stack">
              <thead>
                <tr>
                  <th>이용권</th>
                  <th>잔여</th>
                  <th className="num">보유 수</th>
                  <th>만료일</th>
                </tr>
              </thead>
              <tbody>
                {passes.map((e) => (
                  <tr key={e.sku + e.expires_at}>
                    <td>{productName(e.sku)}</td>
                    <td data-label="잔여">{passBalance(e.sku, e.credits)}</td>
                    <td className="num" data-label="보유 수">{e.count}</td>
                    <td data-label="만료일">{krDate(e.expires_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="보유 중인 이용권이 없습니다"
            action={
              <Link className="button primary small" href="/pricing">
                요금제 보기
              </Link>
            }
          />
        )}
      </section>
      <section className="ws-section" aria-labelledby="ws-orders">
        <header>
          <h2 id="ws-orders">결제 내역</h2>
        </header>
        {main.length ? (
          orderRows(main)
        ) : (
          <EmptyState title="결제 내역이 없습니다" />
        )}
        {stale.length > 0 && (
          <details className="ws-details">
            <summary>하루 넘게 결제 대기 중인 주문 {stale.length}건 (완료되지 않은 TEST 주문)</summary>
            {orderRows(stale)}
          </details>
        )}
      </section>
      <section className="ws-section" aria-labelledby="ws-usage">
        <header>
          <h2 id="ws-usage">최근 이용 내역</h2>
        </header>
        {usageError ? (
          <ErrorState>이용 내역을 불러오지 못했습니다</ErrorState>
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
          <p className="ws-meta">아직 이용 내역이 없습니다</p>
        )}
      </section>
    </>
  );
}
