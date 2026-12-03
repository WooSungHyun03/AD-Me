import { z } from "zod";

export const freeFeatures = [
  "AI 크리에이터·파트너 탐색 각 3회",
  "AI 맞춤 추천(협업공고·광고주·캠페인) 3회와 일괄 지원 1회",
  "30일마다 캠페인 1건 공개",
  "30일마다 협업 모집 1건 등록",
  "채팅과 캠페인 지원은 무료",
] as const;

export const testSkus = [
  "brand_pro",
  "agency",
  "creator_hot",
  "ai_credits",
  "search_run",
  "job_post",
  "job_application",
  "chat_pass",
  "brand_ai",
  "bulk_message",
  "collab_post",
  "creator_ai",
  "campaign_match",
  "bulk_apply",
] as const;
export const testSkuSchema = z.enum(testSkus);
// Historical SKUs remain valid for order history/refunds and administrator recovery.
// New purchases require an implemented service benefit.
export const purchasableTestSkus = [
  "brand_ai",
  "bulk_message",
  "job_post",
  "collab_post",
  "creator_ai",
  "campaign_match",
  "bulk_apply",
] as const;
export function canPurchaseTestProduct(sku: string) {
  return (purchasableTestSkus as readonly string[]).includes(sku);
}
export const testProductSchema = z.object({
  sku: testSkuSchema,
  name: z.string().min(1),
  amount: z.number().int().positive(),
  role: z.enum(["brand", "creator"]),
  days: z.number().int().positive(),
  credits: z.number().int().nonnegative(),
});
export type TestProduct = z.infer<typeof testProductSchema>;

export const productNames: Record<TestProduct["sku"], string> = {
  brand_pro: "브랜드 Pro",
  agency: "에이전시",
  creator_hot: "HOT 부스트(판매 종료)",
  ai_credits: "AI 분석 크레딧",
  search_run: "고급 검색권",
  job_post: "캠페인 등록권",
  job_application: "캠페인 지원권",
  chat_pass: "대화 이용권",
  brand_ai: "AI 크리에이터 탐색권",
  bulk_message: "광고 메시지 발송권",
  collab_post: "협업 모집 등록권",
  creator_ai: "AI 파트너 탐색권",
  campaign_match: "AI 맞춤 추천권",
  bulk_apply: "캠페인 일괄 지원권",
};
export function productName(sku: string) {
  return Object.hasOwn(productNames, sku)
    ? productNames[sku as TestProduct["sku"]]
    : "이용권";
}
export function passBalance(sku: string, credits: number) {
  if (sku === "brand_ai" || sku === "creator_ai" || sku === "campaign_match" || sku === "bulk_apply") return "기간 동안 무제한 이용";
  if (sku === "bulk_message") return `메시지 ${credits}건 남음`;
  if (sku === "collab_post") return `협업 모집 ${credits}건 남음`;
  if (sku === "search_run") return `검색 ${credits}회 남음`;
  if (sku === "job_post") return `캠페인 게시 ${credits}회 남음`;
  if (sku === "job_application") return `캠페인 지원 ${credits}회 남음`;
  if (sku === "chat_pass") return `새 대화 ${credits}건 남음`;
  if (sku === "ai_credits") return `분석 ${credits}크레딧 남음`;
  return "기간형 이용권";
}

export const testProductDescriptions = {
  brand_pro: "브랜드 이용권 승인 흐름을 확인합니다",
  agency:
    "에이전시의 기간형 이용권입니다. 팀 공동 작업은 내 정보에서 관리합니다",
  creator_hot:
    "본인 확인을 마친 채널의 프로필과 탐색 카드에 30일 HOT 배지를 표시합니다",
  ai_credits: "크레딧 적립 상품입니다. 고급 분석은 준비 중입니다",
  search_run:
    "고급 탐색에서 결과가 있는 새 조건 검색 1회에 사용합니다. 같은 조건의 재시도와 결과가 없는 검색은 차감하지 않습니다",
  job_post:
    "캠페인 1건을 30일 공개할 때 사용합니다. 초안 작성과 수정에는 사용하지 않습니다",
  job_application:
    "소유권을 확인한 YouTube 채널로 캠페인 1건에 지원할 때 사용합니다. 같은 지원의 재시도는 다시 차감하지 않습니다",
  chat_pass:
    "무료 한도를 넘어 크리에이터에게 새 대화를 열 때 1건씩 사용합니다. 답장과 기존 대화, 중복 제안은 차감하지 않습니다",
  brand_ai: "광고주가 등록 채널을 AI로 탐색합니다. 총 3회 무료 이용 뒤에는 기간형 이용권으로 무제한 이용할 수 있습니다",
  bulk_message: "등록된 크리에이터에게 한 번에 메시지를 보냅니다. 실제 전달된 수신자마다 1건을 사용합니다",
  collab_post: "협업 모집 글 한 건을 등록하거나 다시 열 때 사용합니다. 30일마다 한 건은 무료입니다",
  creator_ai: "등록 크리에이터가 AI로 협업 파트너를 탐색합니다. 총 3회 무료 이용 뒤에는 기간형 이용권으로 무제한 이용할 수 있습니다",
  campaign_match: "내 YouTube 채널을 AI가 분석해 알맞은 협업공고·광고주·광고 캠페인을 추천합니다. 3회 무료 이용 뒤에는 기간형 이용권으로 무제한 이용할 수 있습니다",
  bulk_apply: "추천 결과에서 고른 캠페인(한 번에 최대 10건)에 지원서를 한꺼번에 보냅니다. 1회 무료 이용 뒤에는 기간형 이용권으로 무제한 이용할 수 있습니다",
} satisfies Record<TestProduct["sku"], string>;

export function testProductTerms(product: TestProduct) {
  const cost = `${product.amount.toLocaleString("ko-KR")}원`;
  const units: Partial<Record<TestProduct["sku"], string>> = {
    brand_ai: "AI 탐색 무제한",
    creator_ai: "AI 탐색 무제한",
    campaign_match: "AI 맞춤 추천 무제한",
    bulk_apply: "일괄 지원 무제한",
    bulk_message: "발송",
    collab_post: "협업 모집 등록",
    search_run: "조건 검색",
    job_post: "캠페인 게시",
    job_application: "캠페인 지원",
    chat_pass: "새 대화",
  };
  const unit = units[product.sku];
  if (product.sku === "brand_ai" || product.sku === "creator_ai" || product.sku === "campaign_match" || product.sku === "bulk_apply") return `무제한 / ${cost} · ${product.days}일`;
  const count = product.sku === "chat_pass" || product.sku === "bulk_message" || product.sku === "collab_post" ? "건" : "회";
  if (unit)
    return `${unit} ${product.credits}${count} / ${cost} · ${product.days}일`;
  return product.credits
    ? `${product.credits} 크레딧 / ${cost} · ${product.days}일`
    : `${cost} / ${product.days}일`;
}
export function assertTestClient(key: string | undefined) {
  if (!key || !/^test_ck_/.test(key))
    throw new Error(
      "Toss TEST 클라이언트 키(API 개별 연동 test_ck_) 연결이 필요합니다",
    );
  return key;
}
export function assertTestSecret(key: string | undefined) {
  if (!key || !/^test_sk_/.test(key))
    throw new Error("Toss TEST 시크릿 키 연결이 필요합니다");
  return key;
}
export function activeEntitlement(
  e: { starts_at: string; expires_at: string },
  now = new Date(),
) {
  return new Date(e.starts_at) <= now && new Date(e.expires_at) > now;
}
export function validateConfirmation(
  order: {
    owner_id: string;
    amount: number;
    status: string;
    payment_key?: string | null;
  },
  userId: string,
  amount: number,
  paymentKey: string,
) {
  if (order.owner_id !== userId) throw new Error("주문 소유자가 다릅니다");
  if (order.amount !== amount || !Number.isSafeInteger(amount) || amount <= 0)
    throw new Error("주문 금액이 다릅니다");
  if (!paymentKey || paymentKey.length > 300)
    throw new Error("결제 정보가 올바르지 않습니다");
  if (order.status === "paid" && order.payment_key !== paymentKey)
    throw new Error("이미 처리된 다른 결제입니다");
  if (!["pending", "paid"].includes(order.status))
    throw new Error("승인할 수 없는 주문입니다");
}
// D068: Edge Function / DB cancel codes → user messages. Unknown codes fall back to a generic message.
export const cancelErrors: Record<string, string> = {
  invalid_request: "취소 사유(2~200자)를 확인해주세요",
  secret_missing: "결제 취소 연결이 준비되지 않았습니다",
  not_found: "취소할 수 있는 주문을 찾을 수 없습니다",
  already_cancelled: "이미 취소된 주문입니다",
  not_cancellable: "결제가 완료된 주문만 취소할 수 있습니다",
  cancel_in_progress: "이미 취소를 처리하는 중입니다",
  credits_in_use: "크레딧 사용이 진행 중입니다. 잠시 후 다시 시도해주세요",
  credits_used: "크레딧을 사용한 이용권은 취소할 수 없습니다",
  idempotency_conflict: "요청이 중복되었습니다. 새로고침 후 다시 시도해주세요",
  provider_refused: "결제 취소가 거절되었습니다. 이용권은 유지됩니다",
  provider_retry:
    "취소 결과를 확인하지 못했습니다. 같은 요청으로 다시 시도해주세요",
  provider_mismatch: "취소 결과가 주문과 일치하지 않습니다",
  function_unavailable:
    "결제 취소 서버에 연결하지 못했습니다. 주문은 그대로 유지됩니다",
};
export const cancelMessage = (code: unknown) =>
  (typeof code === "string" && cancelErrors[code]) ||
  "결제 취소를 처리하지 못했습니다";
