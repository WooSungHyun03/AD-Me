import Image from "next/image";
import Link from "next/link";
import type { z } from "zod";
import type { jobsSchema } from "@/app/jobs/model";
import { campaignCover } from "@/lib/campaign-showcase";

export function CampaignShowcaseDetail({
  campaign,
  children,
}: {
  campaign: z.infer<typeof jobsSchema>[number];
  children?: React.ReactNode;
}) {
  const b = campaign.brief,
    story = campaign.story,
    cover = campaignCover(campaign.image_key);
  return (
    <>
      <Link className="discovery-text-link" href="/jobs">
        캠페인 목록
      </Link>
      <p className="notice">
        가상 브랜드의 시연 캠페인입니다. 실제 모집·계약·지급은 진행하지
        않습니다.
      </p>
      <div className="figma-campaign-layout">
        <article className="campaign-story">
          {cover && (
            <Image
              className="campaign-story-cover"
              src={cover}
              alt={`${b.product} 콘셉트 이미지 · AI 생성 시연 자료`}
              width={1280}
              height={800}
              priority
            />
          )}
          <p className="figma-eyebrow">
            {campaign.example_brand} · {b.category}
          </p>
          <h1 className="page-title">{b.title}</h1>
          <p className="campaign-story-product">{b.product}</p>
          <section>
            <h2>상품 소개</h2>
            <p>{story?.introduction ?? b.product}</p>
          </section>
          <section>
            <h2>광고 목적과 모집 대상</h2>
            <p>{b.goal}</p>
            <p>타깃 고객 · {b.target_audience}</p>
          </section>
          {story &&
            (
              [
                ["지원 조건", story.requirements],
                ["콘텐츠 제작 가이드", story.guide],
                ["필수 산출물", story.deliverables],
                ["모집 및 협업 일정", story.timeline],
              ] as const
            ).map(([title, rows]) => (
              <section key={title}>
                <h2>{title}</h2>
                <ul>
                  {rows.map((row) => (
                    <li key={row}>{row}</li>
                  ))}
                </ul>
              </section>
            ))}
          <section>
            <h2>지원 방법</h2>
            <p>
              {story?.application ??
                "가상 캠페인의 기획 예시이며 실제 지원서를 받지 않습니다."}
            </p>
          </section>
          <section>
            <h2>광고주 정보</h2>
            <p>
              {campaign.example_brand} · {b.category} 분야의 가상 브랜드
            </p>
            {campaign.brand_id && (
              <Link
                className="discovery-text-link"
                href={`/brands/${campaign.brand_id}`}
              >
                광고주 소개와 공개 캠페인 보기
              </Link>
            )}
          </section>
        </article>
        <aside className="figma-campaign-summary" aria-label="시연 캠페인 조건">
          <p className="tag">시연 캠페인</p>
          <h2>기획 예산</h2>
          <strong>{b.budget_krw.toLocaleString("ko-KR")}원</strong>
          <p>{b.format}</p>
          <p className="muted">가상 예산입니다. 실제 지급 약속이 아닙니다.</p>
          {children ?? (
            <Link className="button outline" href="/login">
              로그인하고 시연 지원 살펴보기
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
