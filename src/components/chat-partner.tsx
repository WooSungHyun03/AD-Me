import Link from "next/link";
import { YoutubeImage } from "@/components/youtube-image";

export type PartnerProfile = {
  name: string;
  role: string;
  /** Small facts shown as chips: categories, industry, subscribers… */
  facts: string[];
  intro: string;
  profileUrl: string | null;
  context: string;
  linkLabel?: string;
  avatar?: string | null;
};

/** Who the conversation is with: avatar, name, role, short introduction and a link to the full profile. */
export function ChatPartner({ partner }: { partner: PartnerProfile }) {
  const initial = Array.from(partner.name)[0] ?? "?";
  return (
    <details className="kk-partner" open>
      <summary>대화 상대 프로필</summary>
      <div className="kk-partner-body">
        <span className="kk-avatar" aria-hidden="true">{partner.avatar ? <YoutubeImage src={partner.avatar} kind="avatar" /> : initial}</span>
        <div className="kk-partner-copy">
          <p className="kk-partner-name"><strong>{partner.name}</strong><span className="kk-role">{partner.role}</span></p>
          {partner.facts.length > 0 && <ul className="kk-chips">{partner.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>}
          <p className="kk-partner-intro">{partner.intro || "아직 소개가 등록되지 않았어요. 대화로 직접 알아보세요."}</p>
          {partner.context && <p className="kk-partner-context">대화 시작 계기 · {partner.context}</p>}
        </div>
        {partner.profileUrl && <Link className="kk-partner-link" href={partner.profileUrl}>{partner.linkLabel ?? "프로필 전체 보기"}</Link>}
      </div>
    </details>
  );
}
