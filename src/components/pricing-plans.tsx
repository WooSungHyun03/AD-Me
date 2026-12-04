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
type SaleSku = "brand_ai" | "bulk_message" | "job_post" | "collab_post" | "creator_ai" | "campaign_match" | "bulk_apply";

const audiences: {
  role: "brand" | "creator";
  title: string;
  lead: string;
  skus: SaleSku[];
}[] = [
  {
    role: "brand",
    title: "광고주 이용권",
    lead: "채널 탐색, 일괄 메시지, 캠페인 등록을 필요한 만큼 이용하세요",
    skus: ["brand_ai", "bulk_message", "job_post"],
  },
  {
    role: "creator",
    title: "크리에이터 이용권",
    lead: "협업 모집, 파트너 탐색, 맞춤 캠페인 찾기와 일괄 지원을 한곳에서 관리하세요",
    skus: ["collab_post", "creator_ai", "campaign_match", "bulk_apply"],
  },
];
const benefits: Record<SaleSku, { unit: string; points: string[] }> = {
  brand_ai: {
    unit: "무제한 · 30일",
    points: ["등록된 크리에이터를 AI로 탐색", "이용권이 있어야 사용할 수 있어요", "AI가 검토한 후보만 추천으로 표시"],
  },
  bulk_message: {
    unit: "수신자 50명 · 30일",
    points: ["한 번에 최대 50명에게 발송", "실제 전달된 메시지만 건별 차감", "중복·차단·연락 불가 대상은 건너뜀"],
  },
  job_post: {
    unit: "게시 1회 · 30일",
    points: ["캠페인 한 건 등록", "등록마다 이용권이 필요해요", "초안 작성과 수정은 무료"],
  },
  collab_post: {
    unit: "모집 글 1건",
    points: ["협업 모집 글 한 건 등록 또는 재개", "등록마다 이용권이 필요해요", "지원 관리와 채팅은 무료"],
  },
  creator_ai: {
    unit: "무제한 · 30일",
    points: ["등록된 파트너 후보를 AI로 탐색", "이용권이 있어야 사용할 수 있어요", "AI가 검토한 후보만 추천으로 표시"],
  },
  campaign_match: {
    unit: "무제한 · 30일",
    points: ["AI가 내 채널을 분석해 협업공고·광고주·캠페인 추천", "AI 적합도 점수와 추천 이유 제공", "이용권이 있어야 사용할 수 있어요"],
  },
  bulk_apply: {
    unit: "무제한 · 30일",
    points: ["추천 결과에서 고른 캠페인에 한 번에 지원", "한 번에 최대 10건, 캠페인별 지원 메시지 자동 작성", "이용권이 있어야 사용할 수 있어요"],
  },
};

export function PricingPlans({
  test,
  catalog = [],
  billingOpen = false,
}: {
  billingOpen?: boolean;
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
              AI 탐색·AI 맞춤 추천·일괄 발송과 캠페인·협업 글 등록은 모두 이용권을 구매해야 사용할 수 있어요
            </p>
            <p>기간형 이용권은 30일 동안 유효하며 자동 갱신되지 않습니다</p>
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
              시작하기 <ArrowUpRight aria-hidden="true" size={16} />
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
                    ) : billingOpen ? (
                      <Link className="button outline" href="/login?next=/pricing">
                        로그인하고 구매하기
                      </Link>
                    ) : (
                      <p className="pricing-closed">지금은 결제 없이 이용할 수 있어요</p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
        <p className="pricing-mode">{selling || billingOpen ? "실제 금액은 청구되지 않습니다" : "이용권 결제는 아직 열지 않았어요. 지금은 횟수 제한 없이 이용할 수 있고 요금은 청구되지 않습니다"}</p>
      </section>
    </>
  );
}
