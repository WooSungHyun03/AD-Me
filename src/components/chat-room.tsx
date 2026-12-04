"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { browserCookieOptions } from "@/lib/browser-auth-cookie";
import { messageClock, messageDay } from "@/lib/chat-format";
type Reply = { id: string; senderId: string; body: string; deleted: boolean };
type Message = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
  deleted?: boolean;
  replyTo?: Reply | null;
  attachments?: Attachment[];
};
type Attachment = { id: string; name: string; mime: string; size: number; url: string };
function highlight(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return parts.map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part));
}
function messageBody(body: string, query = "") {
  return body.split(/(\/jobs\/[0-9a-f-]{36})/g).map((part, index) =>
    /^\/jobs\/[0-9a-f-]{36}$/.test(part) ? <a key={`${part}-${index}`} href={part}>캠페인 보기 ↗</a> : <span key={index}>{highlight(part, query)}</span>,
  );
}
export function ChatRoom({
  threadId,
  initial,
  userId,
  otherReadAt,
  initialBlocked = false,
  initialPinned = false,
  otherName = "상대방",
  otherRole = "",
  contextTitle = "",
  links = [],
  partnerCard = null,
}: {
  otherName?: string;
  otherRole?: string;
  contextTitle?: string;
  links?: { href: string; label: string }[];
  partnerCard?: React.ReactNode;
  threadId: string;
  initial: Message[];
  userId: string;
  otherReadAt?: string | null;
  initialBlocked?: boolean;
  initialPinned?: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial),
    [body, setBody] = useState(""),
    [sending, setSending] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    bottom = useRef<HTMLDivElement>(null);
  const [blocked, setBlocked] = useState(initialBlocked),
    [reporting, setReporting] = useState(false),
    [pinned, setPinned] = useState(initialPinned),
    [readAt, setReadAt] = useState(otherReadAt ?? null);
  const [files, setFiles] = useState<Attachment[]>([]),
    [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null),
    [openId, setOpenId] = useState<string | null>(null),
    [confirmDelete, setConfirmDelete] = useState<string | null>(null),
    [confirmLeave, setConfirmLeave] = useState(false),
    [viewer, setViewer] = useState<Attachment | null>(null);
  const [searching, setSearching] = useState(false),
    [query, setQuery] = useState(""),
    [matchIndex, setMatchIndex] = useState(0);
  const lastOther = [...items].reverse().find((item) => item.senderId !== userId && !item.deleted);
  const matches = useMemo(
    () => (query.trim() ? items.filter((m) => !m.deleted && m.body.toLowerCase().includes(query.trim().toLowerCase())).map((m) => m.id) : []),
    [items, query],
  );
  useEffect(() => {
    if (!query.trim()) bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, query]);
  useEffect(() => {
    if (!matches.length) return;
    document.getElementById(`msg-${matches[Math.min(matchIndex, matches.length - 1)]}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [matches, matchIndex]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setViewer(null);
        setOpenId(null);
        setReplyTo(null);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/direct-threads/${threadId}`, { cache: "no-store" });
    if (r.ok) {
      const data = await r.json();
      setItems(data.items ?? []);
      setBlocked(Boolean(data.thread?.blocked));
      setReadAt(data.thread?.otherReadAt ?? null);
    }
  }, [threadId]);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const db = createBrowserClient(url, key, { cookieOptions: browserCookieOptions() });
    const channel = db
      .channel(`direct-${threadId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "adme_messaging", table: "direct_messages", filter: `thread_id=eq.${threadId}` },
        () => void refresh(),
      )
      .subscribe();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => {
      window.clearInterval(timer);
      void db.removeChannel(channel);
    };
  }, [refresh, threadId]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if ((!body.trim() && !files.length) || sending || blocked) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/direct-threads/${threadId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          body: body.trim(),
          attachmentIds: files.map((f) => f.id),
          clientKey: crypto.randomUUID(),
          ...(replyTo ? { replyTo: replyTo.id } : {}),
        }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw Error(data.error?.message ?? "메시지를 보내지 못했습니다");
      }
      setBody("");
      setFiles([]);
      setReplyTo(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "메시지를 보내지 못했습니다");
    } finally {
      setSending(false);
    }
  }
  async function attach(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []).slice(0, 5 - files.length);
    setUploading(true);
    setError("");
    try {
      for (const file of selected) {
        const form = new FormData();
        form.set("file", file);
        const response = await fetch(`/api/direct-threads/${threadId}/files`, { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) throw Error(data.error?.message ?? "파일을 올리지 못했습니다");
        setFiles((current) => [...current, data]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "파일을 올리지 못했습니다");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }
  async function post(path: string, init: RequestInit, failure: string) {
    const r = await fetch(`/api/direct-threads/${threadId}${path}`, init);
    if (!r.ok) setError(failure);
    return r.ok;
  }
  const json = (data: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  async function block() {
    if (await post("/safety", json({ action: "block" }), "상대방을 차단하지 못했습니다")) setBlocked(true);
  }
  async function report(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!lastOther) return;
    const data = new FormData(e.currentTarget);
    if (await post("/safety", json({ action: "report", messageId: lastOther.id, reason: data.get("reason") }), "신고를 접수하지 못했습니다")) {
      setReporting(false);
      setNotice("신고를 접수했습니다");
    }
  }
  async function togglePin() {
    if (await post("/prefs", json({ action: pinned ? "unpin" : "pin" }), "고정 설정을 저장하지 못했습니다")) {
      setPinned(!pinned);
      setNotice(pinned ? "고정을 해제했어요" : "대화를 맨 위에 고정했어요");
      router.refresh();
    }
  }
  async function leave() {
    if (await post("/prefs", json({ action: "leave" }), "대화에서 나가지 못했습니다")) router.push("/chats");
  }
  async function remove(id: string) {
    const r = await fetch(`/api/direct-threads/${threadId}/messages/${id}`, { method: "DELETE" });
    setConfirmDelete(null);
    setOpenId(null);
    if (r.ok) await refresh();
    else setError("메시지를 삭제하지 못했습니다");
  }
  async function copy(message: Message) {
    try {
      await navigator.clipboard.writeText(message.body);
      setNotice("메시지를 복사했어요");
    } catch {
      setError("복사하지 못했습니다. 직접 선택해 복사해주세요");
    }
    setOpenId(null);
  }
  const initialLetter = Array.from(otherName)[0] ?? "?";
  const nameOf = (senderId: string) => (senderId === userId ? "나" : otherName);
  return (
    <>
      <header className="kk-head">
        <Link className="kk-back" href="/chats" aria-label="대화 목록으로">‹</Link>
        <span className="kk-avatar small" aria-hidden="true">{initialLetter}</span>
        <div>
          <h1>{otherName}{pinned && <span className="kk-pin" title="고정된 대화"> 📌</span>}</h1>
          <p>{[otherRole, contextTitle].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="kk-head-links">
          {links.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
          <button type="button" onClick={() => { setSearching((v) => !v); setQuery(""); setMatchIndex(0); }} aria-pressed={searching}>대화 검색</button>
          <button type="button" onClick={togglePin}>{pinned ? "고정 해제" : "고정"}</button>
          <button type="button" onClick={block} disabled={blocked}>{blocked ? "차단됨" : "상대 차단"}</button>
          {lastOther && <button type="button" onClick={() => setReporting((v) => !v)}>메시지 신고</button>}
          {confirmLeave ? (
            <button type="button" className="danger" onClick={leave}>정말 나가기</button>
          ) : (
            <button type="button" onClick={() => setConfirmLeave(true)}>나가기</button>
          )}
        </div>
      </header>
      {partnerCard}
      {searching && (
        <div className="kk-search" role="search">
          <input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setMatchIndex(0); }} placeholder="대화 내용 검색" aria-label="대화 내용 검색" />
          <span>{query.trim() ? (matches.length ? `${Math.min(matchIndex, matches.length - 1) + 1}/${matches.length}` : "결과 없음") : ""}</span>
          <button type="button" aria-label="이전 결과" disabled={!matches.length} onClick={() => setMatchIndex((i) => (i - 1 + matches.length) % matches.length)}>▲</button>
          <button type="button" aria-label="다음 결과" disabled={!matches.length} onClick={() => setMatchIndex((i) => (i + 1) % matches.length)}>▼</button>
          <button type="button" onClick={() => { setSearching(false); setQuery(""); }}>닫기</button>
        </div>
      )}
      <section className="chat-room">
        <ol className="chat-messages" aria-live="polite">
          {items.map((m, index) => {
            const mine = m.senderId === userId;
            const newDay = !index || messageDay(m.createdAt) !== messageDay(items[index - 1].createdAt);
            const sameSender = index > 0 && items[index - 1].senderId === m.senderId && !newDay;
            const unread = mine && !m.deleted && !(readAt && Date.parse(readAt) >= Date.parse(m.createdAt));
            const active = matches[Math.min(matchIndex, matches.length - 1)] === m.id;
            return (
              <li key={m.id} id={`msg-${m.id}`} style={{ display: "contents" }}>
                {newDay && <span className="kk-day">{messageDay(m.createdAt)}</span>}
                <div className={`kk-row ${mine ? "mine" : "theirs"}${active ? " match" : ""}`} data-open={openId === m.id}>
                  {!mine && (sameSender ? <span className="kk-avatar small" style={{ visibility: "hidden" }} aria-hidden="true" /> : <span className="kk-avatar small" aria-hidden="true">{initialLetter}</span>)}
                  <div className="kk-stack">
                    {!mine && !sameSender && <span className="kk-name">{otherName}</span>}
                    <div className="kk-line">
                      <div className={`kk-bubble${m.deleted ? " deleted" : ""}`} onClick={() => !m.deleted && setOpenId(openId === m.id ? null : m.id)}>
                        {m.replyTo && !m.deleted && (
                          <blockquote className="kk-quote"><b>{nameOf(m.replyTo.senderId)}에게 답장</b><span>{m.replyTo.body}</span></blockquote>
                        )}
                        {m.body !== "파일을 첨부했습니다" && <p>{m.deleted ? m.body : messageBody(m.body, query)}</p>}
                        {!m.deleted && m.attachments?.length ? (
                          <div className="chat-attachments">
                            {m.attachments.map((file) => file.mime.startsWith("image/") ? (
                              <a key={file.id} href={file.url} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setViewer(file); }}>
                                <img src={file.url} alt={file.name} loading="lazy" /><span>{file.name}</span>
                              </a>
                            ) : (
                              <a className="chat-file-download" key={file.id} href={file.url} onClick={(e) => e.stopPropagation()}>{file.name}<small>{(file.size / 1024).toFixed(0)} KB · 다운로드</small></a>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <span className="kk-time">{unread && <b className="kk-unread" aria-label="상대가 아직 읽지 않음">1</b>}<time>{messageClock(m.createdAt)}</time></span>
                    </div>
                    {openId === m.id && !m.deleted && (
                      <div className="kk-actions" role="group" aria-label="메시지 기능">
                        <button type="button" onClick={() => { setReplyTo(m); setOpenId(null); document.getElementById("chat-body")?.focus(); }}>답장</button>
                        <button type="button" onClick={() => void copy(m)}>복사</button>
                        {mine && (confirmDelete === m.id ? (
                          <button type="button" className="danger" onClick={() => void remove(m.id)}>정말 삭제</button>
                        ) : (
                          <button type="button" onClick={() => setConfirmDelete(m.id)}>삭제</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
          {!items.length && <li className="kk-first">대화를 시작해보세요</li>}
          <div ref={bottom} />
        </ol>
        {notice && <p role="status" className="chat-notice">{notice}</p>}
        {reporting && lastOther && (
          <form className="chat-report" onSubmit={report}>
            <label>신고 사유<textarea name="reason" minLength={10} maxLength={2000} required /></label>
            <button className="button outline">신고 제출</button>
          </form>
        )}
        {replyTo && (
          <div className="kk-replybar">
            <span><b>{nameOf(replyTo.senderId)}에게 답장</b> {replyTo.body.slice(0, 80)}</span>
            <button type="button" aria-label="답장 취소" onClick={() => setReplyTo(null)}>×</button>
          </div>
        )}
        <form className="chat-composer" onSubmit={send}>
          <label className="kk-attach" title="사진·파일 보내기">+<input aria-label="파일 첨부" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" multiple disabled={blocked || uploading || files.length >= 5} onChange={attach} /></label>
          {files.map((file) => <span className="chat-pending-file" key={file.id}>{file.name}<button type="button" aria-label={`${file.name} 삭제`} onClick={() => setFiles((current) => current.filter((f) => f.id !== file.id))}>×</button></span>)}
          <label className="sr-only" htmlFor="chat-body">메시지</label>
          <textarea
            id="chat-body"
            value={body}
            rows={1}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            maxLength={3000}
            disabled={blocked}
            placeholder={blocked ? "차단한 상대와는 대화할 수 없습니다" : "메시지를 입력하세요"}
          />
          <button className="kk-send" disabled={blocked || sending || uploading || (!body.trim() && !files.length)}>전송</button>
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
      {viewer && (
        <div className="kk-viewer" role="dialog" aria-label="사진 보기" onClick={() => setViewer(null)}>
          <img src={viewer.url} alt={viewer.name} />
          <div><span>{viewer.name}</span><a href={viewer.url} download onClick={(e) => e.stopPropagation()}>저장</a><button type="button" onClick={() => setViewer(null)}>닫기</button></div>
        </div>
      )}
    </>
  );
}
