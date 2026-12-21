import { describe, expect, it } from "vitest";
import { churn, computeVerdict, findBrand, gradeOf, pickWinner, sourceMix } from "@/lib/score";
import { fixtureBundle } from "./fixtures";

describe("출처각 판정 엔진", () => {
  it("블로그 비중과 출처 갈래 비중을 인용 횟수로 계산한다", () => {
    const { blogShare, mix } = sourceMix(fixtureBundle().citations);
    expect(blogShare).toBeCloseTo(0.3);
    expect(mix[0]).toMatchObject({ bucket: "listing", share: 0.5 });
  });

  it("TOP10 자리 유동성: 2계단 이상 이동 + 신규", () => {
    expect(churn(fixtureBundle().rankings)).toEqual({ moved: 2, of: 4, rate: 0.5 });
  });

  it("가게 이름은 띄어쓰기·부분 일치까지 찾는다", () => {
    const b = findBrand(fixtureBundle().rankings, "다라 카페");
    expect(b).toMatchObject({ found: true, rank: 2, delta: 3 });
    expect(findBrand(fixtureBundle().rankings, "없는집")).toMatchObject({ found: false });
    expect(findBrand(fixtureBundle().rankings, undefined)).toBeNull();
  });

  it("4축을 교차해 점수·편차·지역 차이를 낸다(손 계산과 일치)", () => {
    const v = computeVerdict(fixtureBundle(), { category: "cafe", region: "r1", brand: "다라카페" }, { regionName: "서울 마포구" });
    // B=0.30 → B̂=0.6, S=16/20=0.8, V=0.5 → V̂=0.833, Br=3/4=0.75 → 1, M=1(상승)
    // 100×(0.35×0.6+0.15×0.8+0.2×0.833+0.2×1+0.1×1)=79.7 → 80
    expect(v.score).toBe(80);
    expect(v.grade).toBe("확실");
    expect(v.engineSpread).toMatchObject({ gapPt: 40 }); // 네이버 AI 25/50=50%, ChatGPT 5/50=10%
    expect(v.engineSpread!.top.name).toBe("네이버 AI");
    expect(v.regional).toMatchObject({ measured: true, blogShare: 0.75, gapPt: 45, brandNamed: true, answers: 2 });
    const naver = v.surfaces.find((s) => s.modelId === "m2")!;
    expect(naver.brandMentionRate).toBeCloseTo(0.8);
    expect(v.weekStart).toBe("2026-12-20");
    expect(v.reasons.join(" ")).toContain("서울 마포구");
  });

  it("지역 측정이 없으면 전국 값으로 대체하고 알린다", () => {
    const b = fixtureBundle();
    b.regionalResults = null;
    const v = computeVerdict(b, { category: "cafe", region: "r9" });
    expect(v.regional.measured).toBe(false);
    expect(v.notes.some((n) => n.includes("전국 값"))).toBe(true);
  });

  it("빈 결과에도 깨지지 않는다", () => {
    const v = computeVerdict(
      { rankings: { category: { key: "x", name_ko: "x" }, week_start: "2026-12-20", rankings: [] }, matrix: null, citations: null, regionalQuestions: null, regionalResults: null },
      { category: "x", region: "r" },
    );
    expect(v.blogShare).toBeNull();
    expect(v.score).toBeGreaterThanOrEqual(0);
    expect(v.tip).toContain("잡히지 않았어요");
  });

  it("등급 경계와 승자 선택", () => {
    expect([gradeOf(75), gradeOf(74), gradeOf(55), gradeOf(35), gradeOf(34)]).toEqual(["확실", "있음", "있음", "애매", "없음"]);
    const base = computeVerdict(fixtureBundle(), { category: "cafe", region: "r1" });
    expect(pickWinner([{ ...base, score: 40 }, { ...base, score: 70 }, { ...base, score: 70, blogShare: 0.1 }])).toBe(1);
  });
});
