"use client";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import type { PolicyStatus } from "@/lib/consent";
import { authAction } from "@/app/actions";
import {
  passwordStrength,
  validateAuth,
  PASSWORD_MIN,
  type AuthFieldErrors,
} from "@/lib/form-validation";
import { Button } from "./ui/button";
import { FormField, InlineStatus } from "./ui/form-field";

const roles = [
  { value: "brand", label: "브랜드", desc: "캠페인을 만들고 크리에이터에게 제안합니다" },
  { value: "creator", label: "크리에이터", desc: "채널을 등록하고 캠페인에 지원합니다" },
] as const;

export function AuthForm({
  mode,
  policy,
  next,
}: {
  mode: "login" | "signup";
  policy?: PolicyStatus;
  next?: string;
}) {
  const [state, action, pending] = useActionState(authAction, null);
  const statusId = useId();
  const errorRef = useRef<HTMLDivElement>(null);
  // Server actions reset uncontrolled inputs after every submit, so keep the typed values ourselves.
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [role, setRole] = useState<"brand" | "creator">("brand");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  useEffect(() => {
    if (state?.error)
      (
        errorRef.current?.querySelector<HTMLElement>('[role="alert"]') ??
        errorRef.current
      )?.focus();
  }, [state]);
  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
  };
  const strength = passwordStrength(values.password);
  return (
    <form
      action={action}
      noValidate
      className="auth-form"
      aria-busy={pending}
      onSubmit={(e) => {
        const found = validateAuth(mode, values);
        if (Object.keys(found).length) {
          e.preventDefault();
          setErrors(found);
          const first = (["name", "email", "password"] as const).find((k) => found[k]);
          const el = first && e.currentTarget.elements.namedItem(first);
          if (el instanceof HTMLElement) el.focus();
        }
      }}
    >
      {next && <input type="hidden" name="next" value={next} />}
      <input type="hidden" name="mode" value={mode} />
      {mode === "login" ? (
        <input type="hidden" name="name" value="로그인" />
      ) : (
        <FormField label="이름" required error={errors.name}>
          {(aria) => (
            <input
              {...aria}
              name="name"
              value={values.name}
              onChange={set("name")}
              maxLength={80}
              autoComplete="name"
            />
          )}
        </FormField>
      )}
      <FormField label="이메일" required error={errors.email}>
        {(aria) => (
          <input
            {...aria}
            name="email"
            type="email"
            inputMode="email"
            value={values.email}
            onChange={set("email")}
            autoComplete="email"
            placeholder="name@example.com"
          />
        )}
      </FormField>
      <FormField
        label="비밀번호"
        required
        error={errors.password}
        hint={
          mode === "signup"
            ? `${PASSWORD_MIN}자 이상. 영문 대소문자·숫자·기호를 섞으면 더 안전합니다`
            : undefined
        }
      >
        {(aria) => (
          <div className="ui-password">
            <input
              {...aria}
              name="password"
              type={show ? "text" : "password"}
              value={values.password}
              onChange={set("password")}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
            />
            <button
              type="button"
              className="ui-password-toggle"
              onClick={() => setShow((s) => !s)}
              aria-pressed={show}
              aria-label={show ? "비밀번호 숨기기" : "비밀번호 보기"}
            >
              {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        )}
      </FormField>
      {mode === "signup" && values.password && (
        <div className="ui-strength" data-score={strength.score} aria-live="polite">
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <em>비밀번호 강도: {strength.label}</em>
        </div>
      )}
      {mode === "login" ? (
        <input type="hidden" name="role" value="brand" />
      ) : (
        <fieldset className="ui-roles">
          <legend>이용 역할</legend>
          {roles.map((r) => (
            <label key={r.value} className="ui-role" data-checked={role === r.value}>
              <input
                type="radio"
                name="role"
                value={r.value}
                checked={role === r.value}
                onChange={() => setRole(r.value)}
              />
              <span>
                <strong>{r.label}</strong>
                <small>{r.desc}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {mode === "signup" && policy && (
        <fieldset className="consent-fields">
          <legend>가입에 필요한 확인</legend>
          <input type="hidden" name="policyVersion" value={policy.version} />
          <input type="hidden" name="policyHash" value={policy.documentHash} />
          <label>
            <input type="checkbox" name="termsAccepted" required /> 이용약관에
            동의합니다 (필수){" "}
            <Link href="/terms" target="_blank" rel="noopener noreferrer">
              약관 읽기 ↗
            </Link>
          </label>
          <label>
            <input type="checkbox" name="privacyAccepted" required /> 개인정보
            처리 안내를 확인했습니다 (필수){" "}
            <Link href="/privacy" target="_blank" rel="noopener noreferrer">
              처리 안내 읽기 ↗
            </Link>
          </label>
          <label>
            <input type="checkbox" name="adultConfirmed" required /> 만 19세
            이상 성인임을 확인합니다 (필수)
          </label>
          <p>
            프로필·SNS 링크 공개는 가입과 별개의 선택이며 설정에서 철회할 수
            있습니다. 필수 확인은 미리 선택하지 않습니다
          </p>
        </fieldset>
      )}
      <div ref={errorRef} tabIndex={-1} className="ui-status-slot">
        {state?.error && (
          <InlineStatus tone="error" id={statusId}>
            {state.error}
          </InlineStatus>
        )}
        {state?.message && (
          <InlineStatus tone="success" id={statusId}>
            {state.message}
          </InlineStatus>
        )}
      </div>
      <Button disabled={pending} className="ui-submit">
        {pending ? "처리 중…" : mode === "signup" ? "계정 만들기" : "로그인"}
      </Button>
      {mode === "signup" && (
        <p className="ui-fineprint">
          관리자 권한은 운영자가 별도 부여합니다. 이메일 인증이 끝나기 전에는
          계정을 사용할 수 없습니다
        </p>
      )}
    </form>
  );
}
