"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";

const STORE = "adme-team-invite";
// The token travels in the URL fragment (never sent to servers or in Referer); kept only for one sign-in round trip.
function readToken() {
  const fromHash = location.hash.slice(1);
  if (/^[a-f0-9]{64}$/.test(fromHash)) {
    try {
      sessionStorage.setItem(STORE, fromHash);
    } catch {
      /* Private mode: the link must be reopened after sign-in. */
    }
    history.replaceState(null, "", location.pathname);
    return fromHash;
  }
  try {
    return sessionStorage.getItem(STORE);
  } catch {
    return null;
  }
}
export function TeamJoin() {
  const token = useRef<string | null>(null),
    [state, setState] = useState<"idle" | "login" | "done" | "missing">("idle"),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  useEffect(() => {
    token.current = readToken();
    if (!token.current) setState("missing");
  }, []);
  async function accept() {
    setPending(true);
    setError("");
    try {
      const r = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept", token: token.current }),
      });
      const data = await r.json().catch(() => null);
      if (r.status === 401) return setState("login");
      if (!r.ok)
        throw Error(data?.error?.message ?? "초대를 수락하지 못했습니다.");
      try {
        sessionStorage.removeItem(STORE);
      } catch {
        /* Nothing stored. */
      }
      setState("done");
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "처리 결과를 확인하지 못했습니다. 다시 누르면 중복 없이 처리됩니다."
          : e instanceof Error
            ? e.message
            : "초대를 수락하지 못했습니다.",
      );
    } finally {
      setPending(false);
    }
  }
  if (state === "missing")
    return (
      <p role="alert">
        초대 링크가 올바르지 않습니다. 받은 링크 전체를 다시 열어주세요.
      </p>
    );
  if (state === "done")
    return (
      <p role="status">
        팀에 참여했습니다.{" "}
        <Link href="/settings#team-heading">설정에서 팀 보기</Link>
      </p>
    );
  return (
    <div className="form-stack" aria-busy={pending}>
      <p>초대받은 이메일로 로그인한 브랜드 계정에서만 수락할 수 있습니다.</p>
      {state === "login" ? (
        <p role="alert">
          먼저 <Link href="/login?next=/team/join">로그인</Link>한 뒤 이
          페이지로 돌아오면 이어서 수락할 수 있습니다.
        </p>
      ) : null}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Button type="button" disabled={pending} onClick={accept}>
        {pending ? "처리 중…" : "팀 초대 수락"}
      </Button>
    </div>
  );
}
