"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { categories as catalogCategories } from "@/lib/catalog";
import { PostingFields } from "./posting-fields";
import { detailsFromForm, type PostingDetails } from "@/lib/posting-details";
export function CollabOwnerControls({
  id,
  title,
  description,
  format,
  categories,
  recruitUntil,
  status,
  details = {},
}: {
  details?: PostingDetails;
  id: string;
  title: string;
  description: string;
  format: string;
  categories: string[];
  recruitUntil: string;
  status: "open" | "closed";
}) {
  const [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  async function update(data: Record<string, unknown>, closeForm = false) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/collabs/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!r.ok) {
        const b = await r.json();
        throw Error(b.error?.message ?? "저장하지 못했습니다");
      }
      if (closeForm) setEditing(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!confirm("모집 글을 삭제할까요?")) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/collabs/${id}`, { method: "DELETE" });
      if (!r.ok) throw Error("삭제하지 못했습니다");
      router.push("/collabs");
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제하지 못했습니다");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="collab-owner-controls">
      <div className="button-row">
        <button
          className="button outline"
          disabled={busy}
          onClick={() =>
            void update({ status: status === "open" ? "closed" : "open" })
          }
        >
          {status === "open" ? "모집 마감" : "모집 다시 열기"}
        </button>
        <button className="button outline" onClick={() => setEditing(!editing)}>
          수정
        </button>
        <button className="button outline" disabled={busy} onClick={remove}>
          삭제
        </button>
      </div>
      {editing && (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void update(
              {
                title: f.get("title"),
                description: f.get("description"),
                format: f.get("format"),
                recruit_until: f.get("recruit_until"),
                categories: String(f.get("categories") ?? "")
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
                details: detailsFromForm(f),
              },
              true,
            );
          }}
        >
          <label className="field">
            제목
            <input name="title" defaultValue={title} maxLength={80} />
          </label>
          <label className="field">
            소개
            <textarea
              name="description"
              defaultValue={description}
              maxLength={2000}
            />
          </label>
          <label className="field">
            분야
            <input
              name="categories"
              defaultValue={categories.join(", ")}
              list={`category-options-${id}`}
            />
            <datalist id={`category-options-${id}`}>
              {catalogCategories.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </label>
          <label className="field">
            콘텐츠 형식
            <input name="format" defaultValue={format} />
          </label>
          <PostingFields initial={details} headcount />
          <label className="field">
            모집 마감
            <input
              name="recruit_until"
              type="date"
              defaultValue={recruitUntil}
            />
          </label>
          <button className="button primary" disabled={busy}>
            저장
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
