import "../posting.css";
import Link from "next/link";
import { supabase, configured, currentUser } from "@/lib/supabase";
import { ExploreTabs } from "@/components/explore-tabs";
import { categories } from "@/lib/catalog";
import { CollabAuthorRow } from "@/components/collab-author";
import { loadCollabAuthors, pickCollabAuthor } from "@/lib/collab-authors";

const dday = (date: string) => {
  const days = Math.ceil((Date.parse(date + "T23:59:59+09:00") - Date.now()) / 86400000);
  return days <= 0 ? "오늘 마감" : `D-${days}`;
};

export const metadata = {
  title: "크리에이터 협업",
  description:
    "함께 영상을 만들 YouTube 크리에이터를 찾고 협업을 제안해보세요.",
};
export default async function Collabs({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams,
    q = typeof sp.q === "string" ? sp.q.trim().slice(0, 120) : "",
    category = typeof sp.category === "string" ? sp.category : "",
    page = Math.max(
      1,
      Math.min(100, Number(typeof sp.page === "string" ? sp.page : 1) || 1),
    );
  let rows: {
      id: string;
      title: string;
      description: string;
      categories: string[];
      format: string;
      recruit_until: string;
    }[] = [],
    hasNext = false;
  if (configured()) {
    let query = (await supabase())
      .from("creator_collabs")
      .select(
        "id,title,description,categories,format,recruit_until,status,created_at",
        { count: "exact" },
      )
      .eq("status", "open")
      .gte("recruit_until", new Date().toISOString().slice(0, 10))
      .order("created_at", { ascending: false });
    if (q)
      query = query.or(
        `title.ilike.%${q.replace(/[%_,()]/g, " ")}%,description.ilike.%${q.replace(/[%_,()]/g, " ")}%`,
      );
    if (category) query = query.contains("categories", [category]);
    const r = await query.range((page - 1) * 12, page * 12 - 1);
    rows = r.data ?? [];
    hasNext = (r.count ?? 0) > page * 12;
  }
  const authors = rows.length ? await loadCollabAuthors() : [];
  const user = await currentUser();
  let isCreator = false;
  if (user && configured()) {
    const { data } = await (
      await supabase()
    )
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    isCreator = data?.role === "creator";
  }
  return (
    <section className="figma-width collab-page">
      <ExploreTabs active="collabs" />
      <header className="figma-section-head">
        <div>
          <p className="figma-eyebrow">CREATOR COLLABORATION</p>
          <h1>크리에이터끼리 함께 만들어요</h1>
          <p>함께할 크리에이터를 찾고 협업을 제안해보세요</p>
        </div>
        {isCreator && (
          <Link className="button primary" href="/collabs/new">
            협업 모집 올리기
          </Link>
        )}
      </header>
      <form method="get" className="directory-search-form">
        <input
          aria-label="협업 검색"
          name="q"
          defaultValue={q}
          placeholder="제목과 소개 검색"
        />
        <select aria-label="분야" name="category" defaultValue={category}>
          <option value="">모든 분야</option>
          {categories.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button className="button outline">검색</button>
      </form>
      <section className="collab-grid">
        {rows.map((row) => {
          const author = pickCollabAuthor(row, authors);
          return (
            <Link className="collab-card" key={row.id} href={`/collabs/${row.id}`}>
              {author && <CollabAuthorRow author={author} />}
              <strong className="collab-card-title">{row.title}</strong>
              <p>{row.description}</p>
              <ul className="collab-card-meta">
                {row.categories.slice(0, 3).map((c) => (
                  <li key={c}>{c}</li>
                ))}
                <li>{row.format}</li>
                <li className="due">{dday(row.recruit_until)}</li>
              </ul>
            </Link>
          );
        })}
        {!rows.length && (
          <p>
            {q || category
              ? "조건에 맞는 협업 모집이 없어요. 검색어나 분야를 바꿔보세요"
              : page > 1
                ? "이 페이지에는 협업 모집이 없어요"
                : "현재 모집 중인 크리에이터 협업이 없습니다"}
            {(q || category || page > 1) && (
              <>
                {" "}
                <Link href="/collabs">전체 보기</Link>
              </>
            )}
          </p>
        )}
      </section>
      <nav
        aria-label="협업 모집 페이지"
        className="button-row"
        hidden={page === 1 && !hasNext}
      >
        {page > 1 && (
          <Link
            className="button outline"
            href={`/collabs?${new URLSearchParams({ q, category, page: String(page - 1) })}`}
          >
            이전
          </Link>
        )}
        {hasNext && (
          <Link
            className="button outline"
            href={`/collabs?${new URLSearchParams({ q, category, page: String(page + 1) })}`}
          >
            다음
          </Link>
        )}
      </nav>
    </section>
  );
}
