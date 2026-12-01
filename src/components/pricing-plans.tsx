import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { Checkout } from "@/components/checkout";
import {
  freeFeatures,
  testProductDescriptions,
  testProductTerms,
  productName,
  type TestProduct,
} from "@/lib/billing";

type TestCatalog = { key: string; products: TestProduct[] } | null;
type SaleSku = "chat_pass" | "search_run" | "job_post" | "job_application" | "creator_hot";

const audiences: {
  role: "brand" | "creator";
  title: string;
  lead: string;
  skus: SaleSku[];
}[] = [
  {
    role: "brand",
    title: "광고주 이용권",
    lead: "필요한 만큼만 구매하고, 30일 동안 사용하세요",
    skus: ["chat_pass", "job_post", "search_run"],
  },
  {
    role: "creator",
    title: "크리에이터 이용권",
    lead: "채널 인증을 마치면 구매할 수 있어요",
    skus: ["creator_hot", "job_application"],
  },
];
const benefits: Record<SaleSku, { unit: string; points: string[] }> = {
  chat_pass: {
    unit: "새 대화 100건 · 30일",
    points: ["크리에이터에게 새 협업 대화 열기", "답장과 기존 대화는 차감 없음", "중복 제안은 차감하지 않음"],
  },
  job_post: {
    unit: "게시 1회 · 30일",
    points: ["캠페인 1건을 30일간 공개 모집", "초안 작성과 수정은 무료", "지원자 검토와 메시지 포함"],
  },
  search_run: {
    unit: "조건 검색 1회 · 30일",
    points: ["인증 크리에이터를 세부 조건으로 검색", "같은 조건 다시 보기는 무료", "결과가 없으면 차감하지 않음"],
  },
  creator_hot: {
    unit: "30일 노출",
    points: ["크리에이터 탐색 상단 HOT 영역 노출", "프로필에 HOT 배지 표시", "일반 검색·AI 추천 순위에는 영향 없음"],
  },
  job_application: {
    unit: "지원 1회 · 30일",
    points: ["인증 채널로 유료 게시 캠페인에 지원", "같은 지원의 재시도는 차감 없음", "지원 상태를 워크스페이스에서 확인"],
  },
};

export function PricingPlans({
  test,
  catalog = [],
}: {
  test: TestCatalog;
  catalog?: Pick<TestProduct, "sku" | "amount">[];
}) {
  const selling = test && test.products.length > 0 ? test : null;
  const amounts = new Map(
    (selling?.products ?? catalog).map(({ sku, amount }) => [sku, amount]),
  );
  return (
    <>
      <section className="pricing-hero">
        <div className="wrap pricing-intro">
          <div>
            <h1>협업에 필요한 만큼</h1>
            <p>
              탐색과 AI 추천, 캠페인 초안은 무료예요. 더 많은 대화와 노출이
              필요할 때만 이용권을 더하세요
            </p>
            <p>모든 이용권은 30일 동안 유효하며 자동으로 갱신되지 않습니다</p>
          </div>
          <div className="pricing-free">
            <div>
              <h2>기본 이용</h2>
              <strong>0원</strong>
            </div>
            <ul>
              {freeFeatures.map((feature) => (
                <li key={feature}>
                  <Check aria-hidden="true" size={16} /> {feature}
                </li>
              ))}
            </ul>
            <Link className="button primary" href="/signup">
              무료로 시작하기 <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </div>
      </section>
      <section className="wrap pricing-catalog" aria-label="이용권">
        {audiences.map((group) => (
          <section key={group.role} className="pricing-role-group">
            <h2>{group.title}</h2>
            <p>{group.lead}</p>
            <div className="pricing-grid">
              {group.skus.map((sku) => {
                const amount = amounts.get(sku);
                if (!amount) return null;
                const product = selling?.products.find((p) => p.sku === sku);
                return (
                  <article
                    key={sku}
                    id={sku}
                    className="pricing-product"
                    data-testid={`pricing-${sku}`}
                  >
                    <div>
                      <h3>{productName(sku)}</h3>
                      <p className="pricing-amount">
                        {amount.toLocaleString("ko-KR")}
                        <small>원</small>
                      </p>
                      <p className="pricing-term">
                        {product ? testProductTerms(product) : benefits[sku].unit}
                      </p>
                    </div>
                    <ul className="pricing-benefits">
                      {benefits[sku].points.map((point) => (
                        <li key={point}>
                          <Check aria-hidden="true" size={16} /> {point}
                        </li>
                      ))}
                    </ul>
                    {selling && product ? (
                      <div className="pricing-product-action">
                        <p>{testProductDescriptions[product.sku]}</p>
                        <Checkout
                          sku={product.sku}
                          clientKey={selling.key}
                          displayedAmount={product.amount}
                        />
                      </div>
                    ) : (
                      <Link
                        className="button outline"
                        href="/login?next=/pricing"
                      >
                        로그인하고 구매하기
                      </Link>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
        <p className="pricing-mode">
          AD Me는 학교 프로젝트 시연 서비스라 결제를 진행해도 실제 요금은
          청구되지 않습니다
        </p>
      </section>
    </>
  );
}
