"use client";
import { useEffect, useState } from "react";

/** "관심 등록" toggle for advertisers and collaboration posts; only creator accounts see it. */
export function InterestButton({ kind, id, label }: { kind: "brand" | "collab"; id: string; label: string }) {
  const [state, setState] = useState<"hidden" | "off" | "on" | "busy">("hidden");
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    void fetch("/api/interests", { cache: "no-store" })
      .then(async (r) => {
        if (!live || !r.ok) return;
        const d = (await r.json()) as { items: { kind: string; ref: string }[] };
        setState(d.items.some((i) => i.kind === kind && i.ref === id) ? "on" : "off");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [kind, id]);
  if (state === "hidden") return null;
  async function toggle() {
    const before = state;
    setState("busy");
    setNote("");
    try {
      const r = await fetch("/api/interests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ref: id, label }) });
      const d = await r.json().catch(() => null);
      if (!r.ok) {
        setNote(d?.error?.message ?? "관심 등록에 실패했습니다");
        return setState(before);
      }
      setState(d.saved ? "on" : "off");
    } catch {
      setNote("네트워크 오류입니다");
      setState(before);
    }
  }
  return (
    <>
      <button type="button" className="button outline" aria-pressed={state === "on"} disabled={state === "busy"} onClick={toggle}>
        {state === "on" ? "★ 관심 등록됨" : "☆ 관심 등록"}
      </button>
      {note && <span role="alert">{note}</span>}
    </>
  );
}
