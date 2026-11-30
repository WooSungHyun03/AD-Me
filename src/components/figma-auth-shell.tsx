import type { ReactNode } from "react";

export function FigmaAuthShell({ children }: { children: ReactNode }) {
  return (
    <section className="figma-width figma-auth-layout">
      <aside className="figma-auth-editorial" aria-label="AD Me 소개">
        <div className="auth-editorial-mark" aria-hidden="true"><span>AD ME</span><i /><i /><i /></div>
        <h2>
          좋은 브랜드와 좋은 크리에이터,
          <br />
          다음 장면을 함께
        </h2>
        <p>AD Me에서 시작하는 새로운 연결.</p>
      </aside>
      <div className="auth figma-auth-panel">{children}</div>
    </section>
  );
}
