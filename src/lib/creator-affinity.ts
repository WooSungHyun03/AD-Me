export type AffinityProfile = {
  categories: string[];
  vibes: string[];
  formats: string[];
  followers?: number | null;
};

export type AffinityResult = {
  score: number;
  coverage: number;
  reasons: string[];
  idea: string;
};

const clean = (values: string[]) => [
  ...new Set(values.map((v) => v.trim()).filter(Boolean)),
];

/** Deterministic fit score. Unknown fields are excluded from coverage, never guessed. */
export function scoreCreatorAffinity(
  me: AffinityProfile,
  candidate: AffinityProfile,
): AffinityResult {
  const mine = {
    categories: clean(me.categories),
    vibes: clean(me.vibes),
    formats: clean(me.formats),
  };
  const theirs = {
    categories: clean(candidate.categories),
    vibes: clean(candidate.vibes),
    formats: clean(candidate.formats),
  };
  const intersections = {
    categories: mine.categories.filter((v) => theirs.categories.includes(v)),
    vibes: mine.vibes.filter((v) => theirs.vibes.includes(v)),
    formats: mine.formats.filter((v) => theirs.formats.includes(v)),
  };
  const factors: Array<{ weight: number; value: number | null }> = [
    {
      weight: 35,
      value:
        mine.categories.length && theirs.categories.length
          ? Math.min(
              1,
              (intersections.categories.length +
                (theirs.categories.length - intersections.categories.length) *
                  0.35) /
                Math.max(mine.categories.length, theirs.categories.length),
            )
          : null,
    },
    {
      weight: 25,
      value:
        mine.vibes.length && theirs.vibes.length
          ? intersections.vibes.length /
            Math.max(mine.vibes.length, theirs.vibes.length)
          : null,
    },
    {
      weight: 25,
      value:
        mine.formats.length && theirs.formats.length
          ? intersections.formats.length /
            Math.max(mine.formats.length, theirs.formats.length)
          : null,
    },
    {
      weight: 15,
      value:
        Number.isFinite(me.followers) &&
        Number.isFinite(candidate.followers) &&
        me.followers! > 0 &&
        candidate.followers! > 0
          ? Math.max(
              0,
              1 -
                Math.abs(
                  Math.log10(me.followers!) - Math.log10(candidate.followers!),
                ) /
                  3,
            )
          : null,
    },
  ];
  const coverage = factors.reduce(
    (sum, factor) => sum + (factor.value === null ? 0 : factor.weight),
    0,
  );
  const score = coverage
    ? Math.round(
        (factors.reduce(
          (sum, factor) => sum + (factor.value ?? 0) * factor.weight,
          0,
        ) /
          coverage) *
          100,
      )
    : 0;
  const reasons = [
    intersections.categories.length
      ? `함께 다루는 분야: ${intersections.categories.join("·")}`
      : theirs.categories.length
        ? `서로 다른 분야를 연결할 수 있어요: ${theirs.categories.slice(0, 2).join("·")}`
        : "분야 정보가 부족해요",
    intersections.vibes.length
      ? `분위기 공통점: ${intersections.vibes.join("·")}`
      : theirs.vibes.length
        ? "분위기가 달라 새로운 조합을 시도할 수 있어요"
        : "분위기 정보가 부족해요",
    intersections.formats.length
      ? `함께 만들기 좋은 형식: ${intersections.formats.join("·")}`
      : theirs.formats.length
        ? `상대의 형식(${theirs.formats.slice(0, 2).join("·")})을 교차해 볼 수 있어요`
        : "형식 정보가 부족해요",
  ];
  const idea = intersections.formats.length
    ? `${intersections.categories[0] ?? theirs.categories[0] ?? "관심 분야"} 주제로 각자의 ${intersections.formats[0]} 콘텐츠를 이어 공개하고 서로의 관점을 비교해보세요`
    : `서로의 ${theirs.formats[0] ?? "콘텐츠 형식"}과 ${mine.formats[0] ?? "주요 형식"}을 연결해 ${intersections.categories[0] ?? theirs.categories[0] ?? "공통 관심 분야"} 공동 콘텐츠를 기획해보세요`;
  return { score, coverage, reasons, idea };
}
