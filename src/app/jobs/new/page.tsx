import Link from "next/link";
import { redirect } from "next/navigation";
import { context } from "@/lib/api";
import { JobDraftForm, ProductForm } from "../forms";

export default async function NewJob() {
  const c = await context();
  if (!c) redirect("/login");
  if (c.role !== "brand")
    return (
      <section className="wrap">
        <h1>브랜드 계정으로 캠페인을 작성할 수 있습니다.</h1>
      </section>
    );
  const { data, error } = await c.db
    .from("brand_products")
    .select("id,name")
    .order("created_at", { ascending: false })
    .limit(60);
  return (
    <section className="figma-width figma-campaign-detail">
      <Link href="/jobs">캠페인 목록</Link>
      <p className="figma-eyebrow">CREATE A CAMPAIGN</p>
      <h1 className="page-title">좋은 협업의 시작, 명확한 제안.</h1>
      <p>
        광고할 상품을 선택하고 캠페인 조건을 작성해주세요. 초안은 결제 없이
        저장할 수 있습니다.
      </p>
      {error ? (
        <p role="alert">상품 목록을 불러오지 못했습니다.</p>
      ) : data.length ? (
        <JobDraftForm products={data} />
      ) : (
        <section className="panel">
          <h2>먼저 광고할 상품을 등록해주세요</h2>
          <p>이름과 설명을 저장하면 캠페인 작성을 이어갈 수 있습니다.</p>
          <ProductForm />
        </section>
      )}
    </section>
  );
}
