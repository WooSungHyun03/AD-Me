"use client";

import { useActionState } from "react";
import { jobAction, saveProduct } from "./actions";

export function ProductForm() {
  const [result, action, pending] = useActionState(saveProduct, "");
  return (
    <form className="form ops-form" action={action}>
      <label>
        상품 이름
        <input required name="name" minLength={2} maxLength={100} />
      </label>
      <label>
        상품 설명
        <textarea
          required
          name="description"
          minLength={5}
          maxLength={1200}
          rows={4}
        />
      </label>
      <button className="button primary" disabled={pending}>
        {pending ? "등록 중…" : "상품 등록"}
      </button>
      <p role="status">{result}</p>
    </form>
  );
}

export function JobForm({
  id,
  kind,
}: {
  id: string;
  kind: "publish" | "close" | "apply";
}) {
  const [result, action, pending] = useActionState(jobAction, "");
  return (
    <form className="form ops-form" action={action}>
      <input name="job" value={id} type="hidden" />
      <input name="action" value={kind} type="hidden" />
      {kind === "apply" && (
        <label>
          지원 메시지
          <textarea
            name="pitch"
            required
            minLength={10}
            maxLength={2000}
            rows={5}
          />
        </label>
      )}
      <button className="button primary" disabled={pending}>
        {pending
          ? "처리 중…"
          : {
              publish: "캠페인 공개",
              close: "캠페인 마감",
              apply: "지원서 제출",
            }[kind]}
      </button>
      <p role="status">{result}</p>
    </form>
  );
}

