#!/usr/bin/env node
/**
 * 데모 스냅샷 생성기 — API 키가 없는 환경(로컬 첫 실행, 심사위원 클론)에서도 화면 흐름이 끝까지 돌도록
 * GenRank API v2 와 "같은 스키마"의 가상 데이터를 만듭니다.
 *
 * ⚠️ 여기서 만든 숫자와 가게 이름은 전부 가상입니다. kind: "demo" 로 표시되며 화면에 "데모 데이터" 배너가 뜹니다.
 *    실제 GenRank 데이터 스냅샷은 `GENRANK_API_KEY=... npm run snapshot` 으로 만듭니다.
 *
 * 사용: node scripts/make-demo-snapshot.mjs
 */
import { writeFileSync } from "node:fs";

let seed = 20261220;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

const WEEK = "2026-12-20";
const PREV = "2026-12-13";

const surfaces = [
  { model_id: "demo/chatgpt", name: "ChatGPT", role: "scored", weight: 0.25 },
  { model_id: "demo/gemini", name: "Gemini", role: "scored", weight: 0.2 },
  { model_id: "demo/claude", name: "Claude", role: "scored", weight: 0.15 },
  { model_id: "demo/perplexity", name: "Perplexity", role: "scored", weight: 0.15 },
  { model_id: "demo/naver", name: "네이버 AI", role: "observed", weight: 0.15 },
  { model_id: "demo/google", name: "구글 AI 개요", role: "observed", weight: 0.1 },
];

const sido = [
  { id: "demo-r-seoul", slug: "seoul", level: "sido", parent_id: null, name_ko: "서울" },
  { id: "demo-r-busan", slug: "busan", level: "sido", parent_id: null, name_ko: "부산" },
  { id: "demo-r-daejeon", slug: "daejeon", level: "sido", parent_id: null, name_ko: "대전" },
];
const sigungu = [
  { id: "demo-r-mapo", slug: "seoul-mapo", level: "sigungu", parent_id: "demo-r-seoul", name_ko: "마포구" },
  { id: "demo-r-seongdong", slug: "seoul-seongdong", level: "sigungu", parent_id: "demo-r-seoul", name_ko: "성동구" },
  { id: "demo-r-haeundae", slug: "busan-haeundae", level: "sigungu", parent_id: "demo-r-busan", name_ko: "해운대구" },
  { id: "demo-r-yuseong", slug: "daejeon-yuseong", level: "sigungu", parent_id: "demo-r-daejeon", name_ko: "유성구" },
];

// 업종별 "AI가 블로그를 얼마나 읽는가" 성향(가상)
const cats = [
  { key: "demo-cafe-dessert", name_ko: "디저트 카페", blog: 0.42, listing: 0.25, video: 0.08, churn: 0.5, words: ["달빛", "구름", "모카", "소금빵", "온도", "새벽"] , suffix: "카페" },
  { key: "demo-brunch", name_ko: "브런치 식당", blog: 0.27, listing: 0.38, video: 0.08, churn: 0.25, words: ["햇살", "아침", "포크", "토스트", "정원", "주말"], suffix: "브런치" },
  { key: "demo-hair-salon", name_ko: "미용실", blog: 0.2, listing: 0.48, video: 0.12, churn: 0.2, words: ["가위", "결", "살롱", "빗", "단발", "파마"], suffix: "헤어" },
  { key: "demo-pilates", name_ko: "필라테스", blog: 0.17, listing: 0.15, video: 0.4, churn: 0.55, words: ["코어", "리폼", "바른", "숨", "균형", "라인"], suffix: "필라테스" },
  { key: "demo-dental", name_ko: "치과", blog: 0.14, listing: 0.38, video: 0.05, churn: 0.2, words: ["미소", "하얀", "튼튼", "바른", "연세", "새봄"], suffix: "치과" },
];

const regionBias = { "demo-r-mapo": 0.1, "demo-r-seongdong": 0.04, "demo-r-haeundae": -0.03, "demo-r-yuseong": -0.08 };
const leavesByRegion = {
  "demo-r-mapo": ["demo-cafe-dessert", "demo-brunch", "demo-hair-salon", "demo-pilates", "demo-dental"],
  "demo-r-seongdong": ["demo-cafe-dessert", "demo-brunch", "demo-pilates"],
  "demo-r-haeundae": ["demo-cafe-dessert", "demo-brunch", "demo-hair-salon", "demo-dental"],
  "demo-r-yuseong": ["demo-cafe-dessert", "demo-dental", "demo-hair-salon"],
};

const blogDomains = ["blog.naver.com", "m.blog.naver.com", "dessertlog.tistory.com", "brunch.co.kr"];
const listingDomains = ["place.naver.com", "map.kakao.com", "diningcode.com", "catchtable.co.kr"];
const videoDomains = ["youtube.com"];
const otherDomains = [
  ["namu.wiki", "reference"],
  ["cafe.naver.com", "community"],
  ["news.example-local.kr", "media"],
  ["instagram.com", "social"],
];

function brandNames(cat) {
  const out = [];
  for (const w of cat.words) out.push(`(가상) ${w}${cat.suffix}`);
  for (const w of cat.words) out.push(`(가상) ${w}${cat.suffix} 2호점`);
  return out.slice(0, 12);
}

function makeRankings(cat) {
  const names = brandNames(cat);
  const rows = names.map((name, i) => {
    const rank = i + 1;
    let previous_rank = rank;
    const r = rnd();
    if (r < cat.churn * 0.5) previous_rank = rank + int(2, 4);
    else if (r < cat.churn) previous_rank = Math.max(1, rank - int(2, 3));
    else if (r < cat.churn + 0.15) previous_rank = rank + 1;
    if (i === 11 && rnd() < 0.6) previous_rank = null;
    return { id: `demo-e-${cat.key}-${i}`, slug: `${cat.key}-${i}`, name, rank, score: Number((9.5 - i * 0.6).toFixed(2)), previous_rank };
  });
  return {
    meta: { methodology_version: "demo", generated_at: `${WEEK}T09:00:00.000Z` },
    category: { key: cat.key, name_ko: cat.name_ko, level: 2, geo_mode: "city" },
    week_start: WEEK,
    previous_week: PREV,
    methodology_version: "demo",
    total: rows.length,
    offset: 0,
    rankings: rows,
  };
}

function makeMatrix(cat, rankings) {
  return {
    meta: { methodology_version: "demo" },
    category: rankings.category,
    window: { from_week: "2026-11-29", to_week: WEEK },
    surfaces,
    rows: rankings.rankings.slice(0, 10).map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      rank: r.rank,
      pinned: false,
      cells: surfaces.map((s) => {
        const trials = 40;
        return { model_id: s.model_id, trials, mentions: Math.max(0, Math.round(trials * (0.7 - r.rank * 0.05 + (rnd() - 0.5) * 0.3))) };
      }),
      total: { trials: 40 * surfaces.length, mentions: 0 },
    })),
  };
}

// 엔진별 블로그 성향(가상): 네이버·Gemini 는 블로그를 많이, Claude·ChatGPT 는 적게
const engineBlog = { "demo/chatgpt": 0.7, "demo/gemini": 1.25, "demo/claude": 0.6, "demo/perplexity": 0.95, "demo/naver": 1.7, "demo/google": 1.05 };

function byModelSplit(total, bucket) {
  const ws = surfaces.map((s) => (bucket === "blog" ? engineBlog[s.model_id] : 2 - Math.min(1.6, engineBlog[s.model_id])) * (0.8 + rnd() * 0.4));
  const sum = ws.reduce((a, b) => a + b, 0);
  return surfaces.map((s, i) => ({ model_id: s.model_id, responses: Math.round((total * ws[i]) / sum), questions: int(3, 9), answers: 60 }));
}

function makeCitations(cat, rankings) {
  const total = 400;
  const parts = [
    ["blog", cat.blog, blogDomains],
    ["listing", cat.listing, listingDomains],
    ["video", cat.video, videoDomains],
  ];
  const domains = [];
  for (const [bucket, share, list] of parts) {
    let left = Math.round(total * share);
    list.forEach((d, i) => {
      const n = i === list.length - 1 ? left : Math.round(left * (0.45 + rnd() * 0.2));
      left -= n;
      if (n > 0) domains.push({ domain: d, type: bucket === "listing" ? "directory" : bucket === "video" ? "social" : "portal", responses: n, questions: int(3, 10), models: 6, by_model: byModelSplit(n, bucket) });
    });
  }
  let rest = total - domains.reduce((a, d) => a + d.responses, 0);
  otherDomains.forEach(([d, type], i) => {
    const n = i === otherDomains.length - 1 ? rest : Math.round(rest * 0.35);
    rest -= n;
    if (n > 0) domains.push({ domain: d, type, responses: n, questions: int(2, 6), models: 4, by_model: byModelSplit(n, "other") });
  });
  domains.sort((a, b) => b.responses - a.responses);
  return {
    meta: { methodology_version: "demo" },
    category: rankings.category,
    week_start: WEEK,
    weeks: [WEEK, PREV],
    answers: surfaces.map((s) => ({ model_id: s.model_id, asked: 60, answers: 58, cited_answers: Math.round(58 * (s.model_id === "demo/claude" ? 0.55 : 0.7 + rnd() * 0.25)) })),
    types: [],
    domains,
  };
}

function makeRegional(cat, region, rankings) {
  const parent = sido.find((s) => s.id === region.parent_id);
  const qs = [
    { id: `demo-q-${cat.key}-${region.id}-1`, slug: `${region.slug}-${cat.key}-best`, text: `${parent.name_ko} ${region.name_ko} ${cat.name_ko} 추천해 줘`, intent: "best", region_id: region.id, status: "active", rank: { score: 0.9 }, weeks_measured: 6 },
    { id: `demo-q-${cat.key}-${region.id}-2`, slug: `${region.slug}-${cat.key}-date`, text: `${region.name_ko}에서 분위기 좋은 ${cat.name_ko} 어디야?`, intent: "choose", region_id: region.id, status: "active", rank: { score: 0.6 }, weeks_measured: 3 },
  ];
  const localBlog = Math.max(0.03, Math.min(0.8, cat.blog + regionBias[region.id] + (rnd() - 0.5) * 0.1));
  const responses = surfaces.map((s) => {
    const n = int(2, 4);
    const citations = [];
    for (let i = 0; i < n; i++) {
      const p = rnd() * Math.min(1.6, engineBlog[s.model_id]);
      const d = p < localBlog ? pick(blogDomains) : rnd() < 0.6 ? pick(listingDomains) : pick(otherDomains)[0];
      citations.push({ url: `https://${d}/demo`, domain: d, title: "(가상) 인용 페이지", type: null });
    }
    const ents = rankings.rankings.slice(0, 10).filter(() => rnd() < 0.35).slice(0, 4).map((e, i) => ({ id: e.id, slug: e.slug, name: e.name, rank: i + 1, role: "answer" }));
    return { model_id: s.model_id, measured_at: `${WEEK}T03:00:00.000Z`, week_start: WEEK, route: "direct", search_location: null, response_text: "(데모) 답변 본문은 저장하지 않습니다.", entities: ents, citations, status: "ok" };
  });
  return {
    questions: { meta: {}, questions: qs, total: qs.length },
    results: {
      meta: {},
      question: { id: qs[0].id, slug: qs[0].slug, text: qs[0].text, status: "active", region_id: region.id, intent: "best", categories: [cat.key] },
      week_start: WEEK,
      methodology_version: "demo",
      models: surfaces.map((s) => ({ model_id: s.model_id, name: s.name, provider: "demo", weight: s.weight, web_search: true, collection: "api" })),
      responses,
    },
  };
}

const rankingsByCat = {};
const matrixByCat = {};
const citationsByCat = {};
for (const c of cats) {
  rankingsByCat[c.key] = makeRankings(c);
  matrixByCat[c.key] = makeMatrix(c, rankingsByCat[c.key]);
  citationsByCat[c.key] = makeCitations(c, rankingsByCat[c.key]);
}

const bundles = {};
for (const r of sigungu) {
  for (const key of leavesByRegion[r.id]) {
    const c = cats.find((x) => x.key === key);
    const reg = makeRegional(c, r, rankingsByCat[key]);
    bundles[`${key}|${r.id}`] = {
      rankings: rankingsByCat[key],
      matrix: matrixByCat[key],
      citations: citationsByCat[key],
      regionalQuestions: reg.questions,
      regionalResults: reg.results,
    };
  }
}

const regions = [...sido, ...sigungu].map((r) => ({
  ...r,
  aliases: [],
  leaves: (leavesByRegion[r.id] ?? []).map((k) => ({ key: k, published: true, weeks_measured: 6 })),
}));

const snapshot = {
  kind: "demo",
  generated_at: new Date(`${WEEK}T12:00:00Z`).toISOString(),
  week_start: WEEK,
  note: "가상 데이터입니다. 가게 이름과 숫자는 실제 GenRank 측정값이 아닙니다. 키를 넣으면 실제 데이터로 바뀝니다.",
  catalog: {
    categories: cats.map((c) => ({ key: c.key, name_ko: c.name_ko, level: 2, geo_mode: "city", parent_key: "demo-local", questions: 4, regional_questions: 8, brands: 12 })),
    regions,
  },
  presets: [
    {
      title: "마포구 이번 주 체험단 3건: 디저트 카페 vs 미용실 vs 치과",
      offers: [
        { category: "demo-cafe-dessert", region: "demo-r-mapo", brand: "(가상) 구름카페" },
        { category: "demo-hair-salon", region: "demo-r-mapo" },
        { category: "demo-dental", region: "demo-r-mapo" },
      ],
    },
    {
      title: "해운대 주말 체험단 2건: 브런치 vs 디저트 카페",
      offers: [
        { category: "demo-brunch", region: "demo-r-haeundae" },
        { category: "demo-cafe-dessert", region: "demo-r-haeundae" },
      ],
    },
    {
      title: "성동구 운동·카페 체험단: 필라테스 vs 브런치 vs 디저트 카페",
      offers: [
        { category: "demo-pilates", region: "demo-r-seongdong" },
        { category: "demo-brunch", region: "demo-r-seongdong" },
        { category: "demo-cafe-dessert", region: "demo-r-seongdong" },
      ],
    },
  ],
  bundles,
};

writeFileSync(new URL("../data/snapshot.demo.json", import.meta.url), JSON.stringify(snapshot));
console.log(`demo snapshot: ${Object.keys(bundles).length} bundles`);
