export const metadata = {
  title: "오픈소스 고지",
  description: "AD Me에 포함된 오픈소스 소프트웨어의 저작권과 라이선스 고지입니다.",
  alternates: { canonical: "/licenses" },
};
export default function Licenses() {
  return (
    <section className="wrap prose">
      <span className="eyebrow">Open source</span>
      <h1>오픈소스 고지</h1>
      <p>
        서비스에 포함된 소프트웨어의 저작권과 라이선스 고지를 확인할 수
        있습니다.
      </p>
      <p>
        <a href="/legal/third-party-notices.txt">소프트웨어 고지 전체 보기</a>
      </p>
      <p>
        <a href="/legal/noto-sans-kr-OFL.txt">Noto Sans KR 글꼴 라이선스</a>
      </p>
      <p>
        <a href="/legal/third-party-supplement-20261122.txt">
          배포물의 보완 고지·구성요소 자료 보기
        </a>
      </p>
      <p>
        일부 배포물의 라이선스 설명과 구성요소 버전 목록을 추가로 제공합니다. 이
        자료에는 미확인 항목이 있으며, 설명·목록만으로 전체 이용 조건이
        확인되었다는 뜻은 아닙니다.
      </p>
      <p>
        소프트웨어 고지는 사용자 콘텐츠·로고·외부 자료에 대한 이용 허가를 뜻하지
        않습니다. 개별 콘텐츠의 권리와 공개 동의는 별도로 확인합니다.
      </p>
    </section>
  );
}
