import type { RawBundle } from "@/lib/score";

/** 손으로 만든 작은 응답 묶음(GenRank API v2 스키마). 숫자는 계산을 손으로 검증하기 쉽게 골랐습니다. */
export function fixtureBundle(): RawBundle {
  return {
    rankings: {
      category: { key: "cafe", name_ko: "카페", geo_mode: "city" },
      week_start: "2026-12-20",
      previous_week: "2026-12-13",
      rankings: [
        { id: "e1", name: "가나 카페", rank: 1, previous_rank: 1 },
        { id: "e2", name: "다라카페", rank: 2, previous_rank: 5 }, // 이동
        { id: "e3", name: "마바", rank: 3, previous_rank: null }, // 신규
        { id: "e4", name: "사아", rank: 4, previous_rank: 3 },
      ],
    },
    matrix: {
      category: { key: "cafe", name_ko: "카페" },
      window: { from_week: "2026-11-29", to_week: "2026-12-20" },
      surfaces: [
        { model_id: "m1", name: "ChatGPT" },
        { model_id: "m2", name: "네이버 AI" },
      ],
      rows: [{ id: "e2", name: "다라카페", rank: 2, cells: [{ model_id: "m1", trials: 10, mentions: 2 }, { model_id: "m2", trials: 10, mentions: 8 }] }],
    },
    citations: {
      category: { key: "cafe", name_ko: "카페" },
      week_start: "2026-12-20",
      answers: [
        { model_id: "m1", answers: 10, cited_answers: 6 },
        { model_id: "m2", answers: 10, cited_answers: 10 },
      ],
      domains: [
        { domain: "blog.naver.com", type: "portal", responses: 30, by_model: [{ model_id: "m1", responses: 5 }, { model_id: "m2", responses: 25 }] },
        { domain: "place.naver.com", type: "directory", responses: 50, by_model: [{ model_id: "m1", responses: 30 }, { model_id: "m2", responses: 20 }] },
        { domain: "youtube.com", type: "social", responses: 20, by_model: [{ model_id: "m1", responses: 15 }, { model_id: "m2", responses: 5 }] },
      ],
    },
    regionalQuestions: { questions: [{ id: "q1", slug: "mapo-cafe", text: "마포구 카페 추천", status: "active", rank: { score: 0.9 } }] },
    regionalResults: {
      question: { slug: "mapo-cafe", text: "마포구 카페 추천" },
      week_start: "2026-12-20",
      models: [{ model_id: "m1", name: "ChatGPT" }],
      responses: [
        { model_id: "m1", status: "ok", entities: [{ id: "e2", name: "다라카페" }], citations: [{ domain: "blog.naver.com" }, { domain: "foo.tistory.com" }] },
        { model_id: "m2", status: "ok", entities: [], citations: [{ domain: "place.naver.com" }, { domain: "blog.naver.com" }] },
        { model_id: "m3", status: "failed", citations: [{ domain: "blog.naver.com" }] },
      ],
    },
  };
}
