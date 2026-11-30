import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { Checkout } from "@/components/checkout";
import {
  freeFeatures,
  testProductDescriptions,
  testProductTerms,
  type TestProduct,
} from "@/lib/billing";

type TestCatalog = { key: string; products: TestProduct[] } | null;

const plannedOffers = [
  {
    sku: "brand_pro",
    name: "브랜드 Pro",
    detail: "브랜드 1곳의 고급 후보 탐색과 캠페인 운영",
    included: "30일 이용권",
  },
  {
    sku: "agency",
    name: "에이전시",
    detail: "여러 캠페인을 운영하는 팀을 위한 공동 워크스페이스",
    included: "30일 이용권",
  },
  {
    sku: "creator_hot",
    name: "크리에이터 HOT",
    detail: "별도 스폰서 영역에 표시되며 일반 검색 순위에 영향이 없습니다.",
    included: "30일 노출 이용권",
  },
  {
    sku: "search_run",
    name: "고급 검색권",
    detail: "구독 없이 광고 조건에 맞는 후보를 탐색하는 데 사용합니다.",
    included: "검색 1회 · 30일",
  },
  {
    sku: "job_post",
    name: "캠페인 게시권",
    detail: "구독 없이 캠페인 1건을 공개 모집할 때 사용합니다.",
    included: "게시 1회 · 30일",
  },
  {
    sku: "ai_credits",
    name: "AI 분석 크레딧",
    detail: "상품과 캠페인의 협업 조건을 분석할 때 사용합니다.",
    included: "20크레딧 · 30일",
  },
] as const;

export function PricingPlans({
  test,
  catalog = [],
}: {
  test: TestCatalog;
  catalog?: Pick<TestProduct, "sku" | "amount">[];
}) {
  const prices = new Map(catalog.map(({ sku, amount }) => [sku, amount]));
  return (
    <>
      <section className="pricing-hero">
        <div className="wrap pricing-intro">
          <div>
            <h1>협업에 필요한 만큼.</h1>
            <p>크리에이터 탐색과 캠페인 초안은 무료로 시작하세요.</p>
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
      {test && test.products.length > 0 ? (
        <section
          className="wrap pricing-catalog"
          aria-labelledby="pricing-catalog-title"
        >
          <h2 id="pricing-catalog-title">검색·게시·지원 이용권</h2>
          <p className="pricing-mode">
            Toss TEST 결제를 이용하며 실제 요금은 청구되지 않습니다.
          </p>
          {(
            [
              { role: "brand", title: "광고사를 위한 상품" },
              { role: "creator", title: "인플루언서를 위한 상품" },
            ] as const
          ).map((group) => (
            <section key={group.role} className="pricing-role-group">
              <h2>{group.title}</h2>
              <div className="pricing-grid">
                {test.products
                  .filter((product) => product.role === group.role)
                  .map((product) => (
                    <article
                      key={product.sku}
                      id={product.sku}
                      className="pricing-product"
                      data-testid={`pricing-${product.sku}`}
                    >
                      <div>
                        <h3>{product.name}</h3>
                        <p className="pricing-amount">
                          {product.amount.toLocaleString("ko-KR")}
                          <small>원</small>
                        </p>
                        <p className="pricing-term">
                          {testProductTerms(product)}
                        </p>
                      </div>
                      <div className="pricing-product-action">
                        <p>{testProductDescriptions[product.sku]}</p>
                        <Checkout
                          sku={product.sku}
                          clientKey={test.key}
                          displayedAmount={product.amount}
                        />
                      </div>
                    </article>
                  ))}
              </div>
            </section>
          ))}
        </section>
      ) : (
        <section
          className="wrap pricing-catalog"
          aria-labelledby="pricing-available"
        >
          <h2 id="pricing-available">지금 이용할 수 있는 기능</h2>
          <div className="figma-actions">
            <Link className="button outline" href="/creators">
              크리에이터 탐색
            </Link>
            <Link className="button outline" href="/jobs/new">
              캠페인 초안 작성
            </Link>
          </div>
          {prices.size > 0 && (
            <>
              <h2>유료 이용권 출시 예정가</h2>
              <p className="pricing-mode">
                현재 판매를 준비 중입니다. 공개 탐색과 기본 기능은 무료이며
                크리에이터의 캠페인 지원에는 수수료를 받지 않습니다.
              </p>
              {(
                [
                  { role: "brand", title: "광고사를 위한 상품" },
                  { role: "creator", title: "인플루언서를 위한 상품" },
                ] as const
              ).map((group) => (
                <section key={group.role} className="pricing-role-group">
                  <h2>{group.title}</h2>
                  <div className="pricing-grid">
                    {plannedOffers
                      .filter(
                        (offer) =>
                          (offer.sku === "creator_hot"
                            ? "creator"
                            : "brand") === group.role,
                      )
                      .map((offer) => {
                        const amount = prices.get(offer.sku);
                        if (!amount) return null;
                        return (
                          <article className="pricing-product" key={offer.sku}>
                            <div>
                              <h3>{offer.name}</h3>
                              <p className="pricing-amount">
                                {amount.toLocaleString("ko-KR")}
                                <small>원</small>
                              </p>
                              <p className="pricing-term">{offer.included}</p>
                            </div>
                            <p>{offer.detail}</p>
                          </article>
                        );
                      })}
                  </div>
                </section>
              ))}
              <p>
                이용권은 구매 시점부터 30일 동안 유효하며 자동 갱신되지
                않습니다. 취소·환불 조건은 판매를 열기 전에 안내합니다.
              </p>
            </>
          )}
        </section>
      )}
    </>
  );
}
