"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
export type ChatContext = "campaign" | "collab" | "creator";
export function StartChatButton({
  context,
  target,
  signedIn = true,
}: {
  context: ChatContext;
  target: string;
  signedIn?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  if (!signedIn)
    return (
      <Link className="button outline" href="/login">
        채팅 문의
      </Link>
    );
  async function start() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/direct-threads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ context, contextId: target }),
      });
      if (r.status === 401) {
        router.push("/login");
        return;
      }
      const data = await r.json();
      if (!r.ok)
        throw Error(
          data.error?.message || data.error || "채팅을 시작하지 못했습니다",
        );
      router.push(`/chats/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "채팅을 시작하지 못했습니다");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span>
      <button
        type="button"
        className="button outline"
        disabled={busy}
        onClick={start}
      >
        {busy ? "연결 중" : "채팅 문의"}
      </button>
      {error && <small role="alert">{error}</small>}
    </span>
  );
}
