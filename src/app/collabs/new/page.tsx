import { redirect } from "next/navigation";
import { currentUser, configured } from "@/lib/supabase";
import { categories } from "@/lib/catalog";
import { createCollab } from "./action";
import { PostingFields } from "@/components/posting-fields";
export default async function NewCollab({
  searchParams,
}: {
  searchParams: Promise<{ need?: string }>;
}) {
  const { need } = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!configured())
    return (
      <section className="figma-width collab-page">
        서비스 연결을 확인해주세요
      </section>
    );
  const db = await (await import("@/lib/supabase")).supabase();
  const { data } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (data?.role !== "creator")
    return (
      <section className="figma-width collab-page">
        <h1>크리에이터 협업 모집</h1>
        <p>크리에이터 계정에서 협업 모집을 작성할 수 있습니다</p>
      </section>
    );
  return (
    <section className="figma-width collab-page">
      <h1>크리에이터 협업 모집</h1>
      {need === "collab_post" && (
        <p role="alert" className="notice">
          이번 30일의 무료 협업 모집을 사용했습니다 ·{" "}
          <a href="/pricing#collab_post">협업 모집 등록권 보기</a>
        </p>
      )}
      <form action={createCollab} className="form-stack">
        <label className="field">
          제목
          <input required name="title" maxLength={80} />
        </label>
        <label className="field">
          소개
          <textarea required name="description" maxLength={2000} />
        </label>
        <fieldset className="collab-categories">
          <legend>분야 (1~3개)</legend>
          {categories.map((c) => (
            <label key={c}>
              <input type="checkbox" name="categories" value={c} />
              {c}
            </label>
          ))}
        </fieldset>
        <label className="field">
          콘텐츠 형식
          <input
            required
            name="format"
            maxLength={80}
            placeholder="예: 영상, 사진, 라이브"
          />
        </label>
        <label className="field">
          모집 마감
          <input
            required
            type="date"
            name="recruit_until"
            min={new Date().toISOString().slice(0, 10)}
          />
        </label>
        <PostingFields headcount />
        <button className="button primary">모집 올리기</button>
      </form>
    </section>
  );
}
