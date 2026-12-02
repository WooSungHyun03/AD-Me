"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { companyFromForm, companySizes, type CompanyDetails } from "@/lib/company-info";

const text = (rows?: string[]) => (rows ?? []).join("\n");

// Job-site style company information shown on the public advertiser profile.
export function CompanyInfoForm({ initial }: { initial?: CompanyDetails }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/brands/company", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(companyFromForm(new FormData(event.currentTarget))),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(data.error?.message ?? "저장하지 못했습니다");
      setMessage("기업 정보를 저장했어요");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했습니다");
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="form-stack company-form" onSubmit={save} aria-label="기업 정보">
      <p>구직 사이트의 기업 정보처럼, 크리에이터가 광고주를 이해하는 데 도움이 되는 내용을 적어주세요. 연락처는 적지 마세요</p>
      <label className="field">한 줄 소개<input name="tagline" maxLength={80} defaultValue={initial?.tagline} placeholder="예: 집에서도 카페처럼, 약배전 원두 브랜드" /></label>
      <div className="form-grid">
        <label className="field">설립 연도<input name="founded" type="number" min={1900} max={2100} defaultValue={initial?.founded} placeholder="예: 2018" /></label>
        <label className="field">기업 규모
          <select name="size" defaultValue={initial?.size ?? ""}>
            <option value="">선택 안 함</option>
            {companySizes.map((size) => <option key={size}>{size}</option>)}
          </select>
        </label>
        <label className="field">위치<input name="location" maxLength={80} defaultValue={initial?.location} placeholder="예: 서울 성수동" /></label>
        <label className="field">홈페이지<input name="website" type="url" maxLength={200} defaultValue={initial?.website} placeholder="https://" /></label>
      </div>
      <label className="field">브랜드가 중요하게 생각하는 것 (한 줄에 하나)<textarea name="values" rows={3} defaultValue={text(initial?.values)} /></label>
      <label className="field">함께하고 싶은 크리에이터 (한 줄에 하나)<textarea name="wanted" rows={3} defaultValue={text(initial?.wanted)} /></label>
      <label className="field">협업 혜택 (한 줄에 하나)<textarea name="benefits" rows={3} defaultValue={text(initial?.benefits)} /></label>
      <button className="button primary" disabled={pending}>{pending ? "저장 중…" : "기업 정보 저장"}</button>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
