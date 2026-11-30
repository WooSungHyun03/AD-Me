import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import {
  brandDirectoryPage,
  campaignDirectoryPage,
} from "@/lib/marketplace-directory";
export const metadata = {
  title: "광고주 프로필",
  robots: { index: false, follow: false },
};
export default async function Brand({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await supabase();
  const r = await db.rpc("brand_directory_page", {
    p_filters: { id },
    p_limit: 1,
  });
  const data = brandDirectoryPage.safeParse(r.data);
  if (r.error || !data.success || !data.data.items.length) notFound();
  const b = data.data.items[0];
  const result = await db.rpc("campaign_directory_page", {
    p_filters: { brand: id },
    p_limit: 6,
  });
  const campaigns = campaignDirectoryPage.safeParse(result.data);
  return (
    <section className="figma-width brand-directory">
      <Link href="/brands">광고주 탐색으로 돌아가기</Link>
      <header className="account-panel">
        {b.logoAvailable && (
          <Image
            unoptimized
            src={"/api/brands/" + id + "/logo"}
            width={88}
            height={88}
            alt={b.brandName + " 로고"}
          />
        )}
        <p className="figma-eyebrow">{b.industry}</p>
        <h1 className="page-title">{b.brandName}</h1>
        {b.isExample && (
          <p className="notice">
            서비스 시연을 위한 가상 브랜드입니다. 실제 기업 또는 모집이
            아닙니다.
          </p>
        )}
        <p className="brand-introduction">
          {b.introduction || "공개된 브랜드 소개가 없습니다"}
        </p>
      </header>
      <section className="account-panel">
        <h2>공개 상품</h2>
        {b.products.length ? (
          <ul>
            {b.products.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : (
          <p className="muted">아직 공개 캠페인에 등록한 상품이 없습니다</p>
        )}
      </section>
      <section className="account-panel">
        <div className="section-heading">
          <h2>등록 캠페인</h2>
          <Link href={"/jobs?brand=" + id} className="button outline">
            전체 캠페인 보기
          </Link>
        </div>
        {result.error || !campaigns.success ? (
          <p role="alert">캠페인을 불러오지 못했습니다</p>
        ) : campaigns.data.items.length ? (
          <ul className="brand-campaign-list">
            {campaigns.data.items.map((c) => (
              <li key={c.id}>
                <Link href={"/jobs/" + c.id}>
                  <strong>{c.brief.title}</strong>
                  <span>
                    {c.brief.product} ·{" "}
                    {c.brief.budget_krw.toLocaleString("ko-KR")}원
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">현재 공개된 캠페인이 없습니다</p>
        )}
      </section>
    </section>
  );
}
