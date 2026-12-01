"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
type Message = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
  attachments?: Attachment[];
};
type Attachment = { id: string; name: string; mime: string; size: number; url: string };
function messageBody(body: string) {
  return body.split(/(\/jobs\/[0-9a-f-]{36})/g).map((part, index) =>
    /^\/jobs\/[0-9a-f-]{36}$/.test(part) ? <a key={`${part}-${index}`} href={part}>캠페인 보기 ↗</a> : part,
  );
}
export function ChatRoom({
  threadId,
  initial,
  userId,
  otherReadAt,
  initialBlocked = false,
}: {
  threadId: string;
  initial: Message[];
  userId: string;
  otherReadAt?: string | null;
  initialBlocked?: boolean;
}) {
  const [items, setItems] = useState(initial),
    [body, setBody] = useState(""),
    [sending, setSending] = useState(false),
    [error, setError] = useState(""), [notice,setNotice]=useState(""), bottom = useRef<HTMLDivElement>(null);
  const [blocked, setBlocked] = useState(initialBlocked), [reporting, setReporting] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]), [uploading, setUploading] = useState(false);
  const lastOther = [...items].reverse().find((item) => item.senderId !== userId);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [items]);
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/direct-threads/${threadId}`, {
      cache: "no-store",
    });
    if (r.ok) {
      const data = await r.json();
      setItems(data.items ?? []);
      setBlocked(Boolean(data.thread?.blocked));
    }
  }, [threadId]);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const db = createBrowserClient(url, key);
    const channel = db
      .channel(`direct-${threadId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "adme_messaging",
          table: "direct_messages",
          filter: `thread_id=eq.${threadId}`,
        },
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
        body: JSON.stringify({ body: body.trim(), attachmentIds: files.map((f) => f.id), clientKey: crypto.randomUUID() }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw Error(data.error?.message ?? "메시지를 보내지 못했습니다");
      }
      setBody("");
      setFiles([]);
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "메시지를 보내지 못했습니다",
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <section className="chat-room">
      <ol className="chat-messages" aria-live="polite">
        {items.map((m, index) => {
          const day = new Intl.DateTimeFormat("ko-KR", { timeZone:"Asia/Seoul", year:"numeric", month:"long", day:"numeric" }).format(new Date(m.createdAt));
          const previousDay = index ? new Intl.DateTimeFormat("ko-KR", { timeZone:"Asia/Seoul", year:"numeric", month:"long", day:"numeric" }).format(new Date(items[index-1].createdAt)) : "";
          return <li key={m.id} className={`chat-message ${m.senderId === userId ? "mine" : "theirs"}`}>
            {day !== previousDay && <span className="chat-date-separator">{day}</span>}
            {m.body !== "파일을 첨부했습니다" && <p>{messageBody(m.body)}</p>}
            {m.attachments?.length ? <div className="chat-attachments">{m.attachments.map((file) => file.mime.startsWith("image/") ? <a key={file.id} href={file.url} target="_blank" rel="noreferrer"><img src={file.url} alt={file.name} loading="lazy" /><span>{file.name}</span></a> : <a className="chat-file-download" key={file.id} href={file.url}>{file.name}<small>{(file.size / 1024).toFixed(0)} KB · 다운로드</small></a>)}</div> : null}
            <time>{new Intl.DateTimeFormat("ko-KR", { timeZone:"Asia/Seoul", hour:"2-digit", minute:"2-digit" }).format(new Date(m.createdAt))}{m.senderId === userId && <span className="chat-read-state">{otherReadAt && Date.parse(otherReadAt)>=Date.parse(m.createdAt) ? "읽음" : "전송됨"}</span>}</time>
          </li>;
        })}
        {!items.length && <li className="chat-first-message">대화를 시작해보세요</li>}
        <div ref={bottom} />
      </ol>
      <form className="chat-composer" onSubmit={send}>
        <label className="chat-attach-button">첨부<input aria-label="파일 첨부" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" multiple disabled={blocked || uploading || files.length >= 5} onChange={async (e) => { const selected = Array.from(e.target.files ?? []).slice(0, 5 - files.length); setUploading(true); setError(""); try { for (const file of selected) { const form = new FormData(); form.set("file", file); const response = await fetch(`/api/direct-threads/${threadId}/files`, { method: "POST", body: form }); const data = await response.json(); if (!response.ok) throw Error(data.error?.message ?? "파일을 올리지 못했습니다"); setFiles((current) => [...current, data]); } } catch (err) { setError(err instanceof Error ? err.message : "파일을 올리지 못했습니다"); } finally { setUploading(false); e.target.value = ""; } }} /></label>
        {files.map((file) => <span className="chat-pending-file" key={file.id}>{file.name}<button type="button" aria-label={`${file.name} 삭제`} onClick={() => setFiles((current) => current.filter((f) => f.id !== file.id))}>×</button></span>)}
        <label className="sr-only" htmlFor="chat-body">
          메시지
        </label>
        <textarea
          id="chat-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          maxLength={3000}
          disabled={blocked}
          placeholder="메시지를 입력해주세요"
        />
        <button className="button primary" disabled={blocked || sending || uploading || (!body.trim() && !files.length)}>
          보내기
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
      <div className="chat-safety"><button type="button" onClick={async()=>{const r=await fetch(`/api/direct-threads/${threadId}/safety`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"block"})});if(r.ok)setBlocked(true);else setError("상대방을 차단하지 못했습니다");}} disabled={blocked}>{blocked?"차단됨":"상대 차단"}</button>{lastOther&&<button type="button" onClick={()=>setReporting((v)=>!v)}>메시지 신고</button>}</div>
      {notice&&<p role="status" className="chat-notice">{notice}</p>}
      {reporting&&lastOther&&<form className="chat-report" onSubmit={async(e)=>{e.preventDefault();const data=new FormData(e.currentTarget);const r=await fetch(`/api/direct-threads/${threadId}/safety`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"report",messageId:lastOther.id,reason:data.get("reason")})});if(r.ok){setReporting(false);setNotice("신고를 접수했습니다");}else setError("신고를 접수하지 못했습니다");}}><label>신고 사유<textarea name="reason" minLength={10} maxLength={2000} required /></label><button className="button outline">신고 제출</button></form>}
    </section>
  );
}
