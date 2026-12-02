import type { ReactNode } from "react";

const points = [
  ["브랜드", "캠페인 브리프를 올리고 공개 지표가 확인된 채널에 제안합니다"],
  ["크리에이터", "YouTube 채널을 인증하고 모집 중인 캠페인에 지원합니다"],
  ["투명한 데이터", "모든 수치에 출처와 기준 시점을 표시하고, 예시 데이터는 따로 표시합니다"],
];

export function FigmaAuthShell({ children }: { children: ReactNode }) {
  return (
    <section className="figma-width figma-auth-layout">
      <aside className="figma-auth-editorial" aria-label="AD Me 소개">
        <p className="ui-state-eyebrow">AD Me</p>
        <h2>좋은 브랜드와 좋은 크리에이터, 다음 장면을 함께</h2>
        <ul className="auth-points">
          {points.map(([title, body]) => (
            <li key={title}>
              <strong>{title}</strong>
              <span>{body}</span>
            </li>
          ))}
        </ul>
      </aside>
      <div className="auth figma-auth-panel">{children}</div>
    </section>
  );
}
