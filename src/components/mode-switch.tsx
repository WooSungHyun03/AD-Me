import { switchMode } from "@/app/actions";

const modes = [
  { value: "brand", label: "광고주" },
  { value: "creator", label: "크리에이터" },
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
