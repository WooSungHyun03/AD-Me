import { switchMode } from "@/app/actions";

const modes = [
  { value: "brand", label: "광고주" },
  { value: "creator", label: "인플루언서" },
] as const;

/** One account, two modes. The active mode is a static label; the other one is a submit button. Staff accounts see nothing. */
export function ModeSwitch({ role, className = "" }: { role: string; className?: string }) {
  if (role !== "brand" && role !== "creator") return null;
  return (
    <form action={switchMode} className={`mode-switch ${className}`.trim()} aria-label="이용 모드 전환">
      {modes.map((mode) =>
        role === mode.value ? (
          <span key={mode.value} className="mode-switch-active" aria-current="true">
            {mode.label}
          </span>
        ) : (
          <button key={mode.value} type="submit" name="mode" value={mode.value} title={`${mode.label} 모드로 전환`}>
            {mode.label} 모드로
          </button>
        ),
      )}
    </form>
  );
}

/** Shown where a screen needs the other mode: one click switches and returns here (next must be an allow-listed path). */
export function ModeRequired({
  need,
  next,
  title,
  description,
}: {
  need: "brand" | "creator";
  next: string;
  title: string;
  description?: string;
}) {
  const label = need === "brand" ? "광고주" : "인플루언서";
  return (
    <div className="mode-required" role="status">
      <h2 className="mode-required-title">{title}</h2>
      {description && <p>{description}</p>}
      <form action={switchMode}>
        <input type="hidden" name="mode" value={need} />
        <input type="hidden" name="next" value={next} />
        <button type="submit" className="button primary">
          {label} 모드로 전환하고 계속하기
        </button>
      </form>
    </div>
  );
}
