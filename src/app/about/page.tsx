import { testProductTerms } from "@/lib/billing";
import { getTestProducts } from "@/lib/test-products";
import {
  marketplacePlatforms,
  matchingFactors,
  platformLabels,
} from "@/lib/service-catalog";

export const metadata = {
  title: "서비스·데이터 안내",
  description: "AD Me가 사용하는 데이터의 출처와 추천 기준, 서비스 범위를 안내합니다.",
  alternates: { canonical: "/about" },
};
export const dynamic = "force-dynamic";

export default async function About() {
  const test = await getTestProducts();
  return (
    <section className="wrap prose">
      <h1 className="page-title">AD Me 서비스·데이터 안내</h1>
      <p>
        AD Me는 브랜드와 크리에이터의 탐색·추천·협업을 연결하는 대학
        프로젝트입니다
      </p>
      <h2>채널 데이터와 출처</h2>
      <p>
        공개 채널의 이름, 구독자 수, 최근 영상은 YouTube Data API에서
        가져옵니다. 공개 채널의 AD Me 등록과 협업 가능 여부는 채널별로 확인할 수
        있습니다
      </p>
      <h2>SNS 플랫폼</h2>
      <p>
        {marketplacePlatforms
          .map((platform) => platformLabels[platform])
          .join(", ")}{" "}
        채널을 대상으로 탐색·추천·캠페인을 제공합니다. 공개 채널 정보는 공식
        YouTube API를 사용하며, 본인 등록 프로필과 협업 가능 여부는 별도로
        확인합니다. 다른 SNS의 신규 계정 연동은 지원하지 않습니다
      </p>
      <h2>추천 점수</h2>
      <p>
        {Object.values(matchingFactors)
          .map(({ factor, weight }) => `${factor} ${weight}%`)
          .join(", ")}
        를 기본 가중치로 사용합니다. 미확보 데이터는 제외하고 가중치를
        재정규화하며 데이터 충족률을 함께 표시합니다. 협업 불가·비공개 프로필은
        추천에서 제외합니다
      </p>
      <h2>브랜드 안전성</h2>
      <p>
        자료 부재는 안전 보증이 아닙니다. 확인 가능한 출처에 기반한 관리자
        검토를 원칙으로 하며 미확인 논란을 자동 생성하지 않습니다. 정정·신고는
        각 프로필에서 접수합니다
      </p>
      {test && test.products.length > 0 && (
        <>
          <h2>이용권 안내</h2>
          <p>
            AD Me는 학교 프로젝트 시연 서비스입니다. 이용권 결제는 실제 요금이
            청구되지 않는 결제 환경에서 진행됩니다
          </p>
          <ul>
            {test.products.map((product) => (
              <li key={product.sku}>
                {product.name} · {testProductTerms(product)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
