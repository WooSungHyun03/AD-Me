"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { confirmTestPayment } from "@/lib/billing-confirmation";
export function PaymentConfirm({
  orderId,
  paymentKey,
  amount,
}: {
  orderId: string;
  paymentKey: string;
  amount: number;
}) {
  const [state, setState] = useState(""),
    [pending, setPending] = useState(true),
    [confirmed, setConfirmed] = useState(false),
    started = useRef(false);
  async function confirm() {
    setPending(true);
    try {
      const result = await confirmTestPayment({ orderId, paymentKey, amount });
      setConfirmed(result.state === "confirmed");
      setState(result.message);
    } catch {
      setState("네트워크 오류입니다. 다시 시도해주세요");
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void confirm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      {pending && <p role="status">결제를 확인하고 있어요…</p>}
      {!pending && !confirmed && (
        <Button onClick={() => void confirm()}>다시 확인</Button>
      )}
      {!pending && (
        <p role="status" style={{ marginTop: 20 }}>
          {state}
        </p>
      )}
    </div>
  );
}
