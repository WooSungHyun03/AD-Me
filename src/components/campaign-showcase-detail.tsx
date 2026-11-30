import Image from "next/image";
import Link from "next/link";
import type { z } from "zod";
import type { jobsSchema } from "@/app/jobs/model";
import { campaignCover, campaignPhotoCredit } from "@/lib/campaign-showcase";

export function CampaignShowcaseDetail({
  campaign,
  children,
}: {
  campaign: z.infer<typeof jobsSchema>[number];
  children?: React.ReactNode;
}) {
  const b = campaign.brief,
    story = campaign.story,
    cover = campaignCover(campaign.image_key),
    credit = campaignPhotoCredit(campaign.image_key);
  return (
    <>
      <Link className="discovery-text-link" href="/jobs">
        캠페인 목록
      </Link>
      <p className="notice">기획 검토를 위한 예시 캠페인입니다. 실제 모집·계약·지급은 진행하지 않습니다.</p>
      <div className="figma-campaign-layout">
        <article className="campaign-story">
          {cover && (
            <Image
              className="campaign-story-cover"
              src={cover}
              alt={`${b.category} 분야 참고 이미지`}
              width={1280}
              height={800}
              priority
            />
          )}
          {cover && credit && <p className="campaign-photo-credit">참고 이미지 · <a href={credit.href} target="_blank" rel="noreferrer">Unsplash · {credit.author}</a></p>}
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
              {story?.application ?? "기획 검토용 예시이며 현재 지원을 받지 않습니다."}
            </p>
          </section>
          <section>
            <h2>광고주 정보</h2>
            <p>
              {campaign.example_brand} · {b.category} 분야 기획 예시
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
        <aside className="figma-campaign-summary" aria-label="캠페인 기획 조건">
          <p className="tag">기획 예시 · 모집 종료</p>
          <h2>기획 예산</h2>
          <strong>{b.budget_krw.toLocaleString("ko-KR")}원</strong>
          <p>{b.format}</p>
          <p className="muted">예산 구성 참고용이며 실제 지급 약정은 아닙니다.</p>
          {children ?? (
            <div className="campaign-example-action">
              <p>현재 지원을 받고 있지 않습니다.</p>
              <Link className="button outline" href="/jobs">
                모집 중 캠페인 살펴보기
              </Link>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
