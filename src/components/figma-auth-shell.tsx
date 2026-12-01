import Image from "next/image";
import type { ReactNode } from "react";

export function FigmaAuthShell({ children }: { children: ReactNode }) {
  return (
    <section className="figma-width figma-auth-layout">
      <aside className="figma-auth-editorial" aria-label="AD Me 소개">
        <Image
          className="auth-editorial-photo"
          src="/photos/auth-studio.webp"
          alt="녹음 스튜디오의 콘덴서 마이크"
          width={1200}
          height={900}
          sizes="(max-width: 900px) 0px, 620px"
        />
        <h2>
          좋은 브랜드와 좋은 크리에이터,
          <br />
          다음 장면을 함께
        </h2>
        <p>AD Me에서 시작하는 새로운 연결</p>
      </aside>
      <div className="auth figma-auth-panel">{children}</div>
    </section>
  );
}
