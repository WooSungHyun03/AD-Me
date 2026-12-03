"use client";
import { useActionState } from "react";
import { changeEmail, changePassword } from "@/app/actions";
import Link from "next/link";
import { REAUTH_MESSAGE } from "@/lib/auth-links";
function Result({
  state,
}: {
  state: { error?: string; message?: string } | null;
}) {
  if (state?.error)
    return (
      <p role="alert" className="error">
        {state.error}
      </p>
    );
  return state?.message ? <p role="status">{state.message}</p> : null;
}
export function EmailForm() {
  const [state, action, pending] = useActionState(changeEmail, null);
  return (
    <form action={action} className="form-stack" style={{ marginBottom: 40 }}>
      <label className="field">
        새 이메일
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
        />
      </label>
      <button className="button outline" disabled={pending}>
        {pending ? "처리 중…" : "이메일 변경 요청"}
      </button>
      <Result state={state} />
      {state?.error === REAUTH_MESSAGE && (
        <Link href="/login?next=/settings/security&reauth=1">다시 로그인하기 →</Link>
      )}
    </form>
  );
}
export function PasswordForm({ needsCode }: { needsCode: boolean }) {
  const [state, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="form-stack" aria-label="비밀번호 변경">
      <label className="field">
        현재 비밀번호
        <input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      <label className="field">
        새 비밀번호
        <input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={128}
        />
      </label>
      <label className="field">
        새 비밀번호 확인
        <input
          name="confirmation"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={128}
        />
      </label>
      {needsCode ? (
        <label className="field">
          인증 앱 코드
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
          />
        </label>
      ) : (
        <input type="hidden" name="code" value="" />
      )}
      <button className="button primary" disabled={pending}>
        {pending ? "변경 중…" : "비밀번호 변경"}
      </button>
      <Result state={state} />
    </form>
  );
}
