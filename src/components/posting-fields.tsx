import { detailText, type PostingDetails } from "@/lib/posting-details";

const lists = [
  ["requirements", "지원 자격", "한 줄에 하나씩\n예: 요리 콘텐츠를 직접 제작하는 채널"],
  ["preferred", "우대 사항", "한 줄에 하나씩"],
  ["process", "진행 방식", "한 줄에 하나씩\n예: 기획 통화 → 촬영 → 초안 확인"],
  ["deliverables", "산출물", "한 줄에 하나씩\n예: 영상 1편, 사진 3장"],
  ["benefits", "혜택·조건", "한 줄에 하나씩\n예: 제품 제공, 비용 분담 방식"],
] as const;

// Optional job-listing fields; plain inputs so server and client forms can share them.
export function PostingFields({ initial, headcount = false }: { initial?: PostingDetails; headcount?: boolean }) {
  return (
    <fieldset className="posting-fields">
      <legend>상세 모집 안내 (선택)</legend>
      <p>구직 공고처럼 자세히 적을수록 알맞은 지원자를 만날 수 있어요. 연락처는 적지 말고 채팅으로 받아주세요</p>
      <label className="field">
        상세 소개
        <textarea name="detail_intro" rows={4} maxLength={1500} defaultValue={initial?.intro} placeholder="어떤 협업인지, 왜 하는지 자유롭게 소개해주세요" />
      </label>
      {headcount && (
        <label className="field">
          모집 인원
          <input type="number" name="detail_headcount" min={1} max={100} defaultValue={initial?.headcount} placeholder="예: 1" />
        </label>
      )}
      {lists.map(([key, label, placeholder]) => (
        <label className="field" key={key}>
          {label}
          <textarea name={`detail_${key}`} rows={3} defaultValue={detailText(initial?.[key])} placeholder={placeholder} />
        </label>
      ))}
      <label className="field">
        일정
        <textarea name="detail_schedule" rows={2} maxLength={1500} defaultValue={initial?.schedule} placeholder="예: 12월 중 기획, 1월 첫째 주 업로드" />
      </label>
      <label className="field">
        지원 방법
        <textarea name="detail_apply" rows={2} maxLength={1500} defaultValue={initial?.apply} placeholder="예: 채팅 문의로 채널 링크와 아이디어를 보내주세요" />
      </label>
    </fieldset>
  );
}
