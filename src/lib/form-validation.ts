// Client-side hints for the auth forms. The server action stays the source of truth;
// these only give field-level messages before a round trip.
export type AuthFields = {
  name?: string;
  email?: string;
  password?: string;
};
export type AuthFieldErrors = Partial<
  Record<"name" | "email" | "password", string>
>;

const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PASSWORD_MIN = 10;

export function passwordStrength(password: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
} {
  if (!password) return { score: 0, label: "" };
  if (password.length < PASSWORD_MIN) return { score: 1, label: "너무 짧음" };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) =>
    r.test(password),
  ).length;
  return kinds >= 3 || password.length >= 16
    ? { score: 3, label: "좋음" }
    : { score: 2, label: "보통" };
}

export function validateAuth(
  mode: "login" | "signup",
  values: AuthFields,
): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const email = (values.email ?? "").trim();
  if (!email) errors.email = "이메일을 입력해주세요";
  else if (!emailShape.test(email))
    errors.email = "이메일 형식을 확인해주세요 (예: name@example.com)";
  const password = values.password ?? "";
  if (!password) errors.password = "비밀번호를 입력해주세요";
  else if (mode === "signup" && password.length < PASSWORD_MIN)
    errors.password = `비밀번호는 ${PASSWORD_MIN}자 이상이어야 합니다`;
  if (mode === "signup") {
    const name = (values.name ?? "").trim();
    if (name.length < 2) errors.name = "이름을 2자 이상 입력해주세요";
  }
  return errors;
}
