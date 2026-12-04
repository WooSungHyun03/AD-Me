"use client";

import { useEffect, useRef } from "react";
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

/**
 * Shown where a screen needs the other mode. There is no choice for the user to make, so it switches by itself and
 * returns here; the button only appears if that automatic switch already ran a moment ago and did not stick
 * (for example staff accounts), which also prevents a redirect loop.
 */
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
  const form = useRef<HTMLFormElement>(null);
  const stuck = useRef(false);
  useEffect(() => {
    const key = `adme:auto-mode:${next}`;
    let last = 0;
    try { last = Number(sessionStorage.getItem(key) ?? 0); } catch { /* optional */ }
    if (Date.now() - last < 30_000) { stuck.current = true; return; }
    try { sessionStorage.setItem(key, String(Date.now())); } catch { /* optional */ }
    form.current?.requestSubmit();
  }, [next]);
  return (
    <div className="mode-required" role="status">
      <h2 className="mode-required-title">{title}</h2>
      {description && <p>{description}</p>}
      <form action={switchMode} ref={form}>
        <input type="hidden" name="mode" value={need} />
        <input type="hidden" name="next" value={next} />
        <p>계정 설정을 맞추는 중이에요. 잠시만 기다려 주세요</p>
        <button type="submit" className="button outline">바로 이어서 하기</button>
      </form>
    </div>
  );
}
