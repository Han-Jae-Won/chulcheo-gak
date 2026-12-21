/**
 * 출처각 판정 엔진 — GenRank API 응답(또는 같은 스키마의 스냅샷)만으로 계산하는 순수 함수 모음.
 *
 * 4개 데이터 축을 교차해 2차 지표를 만듭니다.
 *  1) 인용 출처   : /categories/{key}/citations → 블로그 인용 비중(B), AI가 출처를 다는 비율(S)
 *  2) AI 서비스별 : citations.by_model + matrix.surfaces → 엔진 편차(E), AI별 블로그 비중
 *  3) 순위 변화   : /categories/{key}/rankings previous_rank → 자리 유동성(V), 가게 역전 신호(Δ)
 *  4) 지역        : /categories/{key}/questions?region_id + /questions/{slug}/results → 동네 블로그 비중(Br), 지역 편차(D)
 *
 *  출처각 점수 = 100 × (0.35·B̂ + 0.15·S + 0.20·V̂ + 0.20·B̂r + 0.10·M)
 *   B̂  = min(1, B / 0.5)          B̂r = min(1, Br / 0.5) (지역 측정이 없으면 B̂ 로 대체하고 표시)
 *   V̂  = min(1, V / 0.6)          M  = 가게 순위 모멘텀(상승 1, 신규 0.8, 유지 0.6, 하락 0.3, 미입력·미발견 0.5)
 *
 * 이 점수는 "AI 답변이 블로그를 출처로 쓰는 정도"에 대한 판단 보조 지표입니다.
 * 가게의 품질·맛·판매 순위를 뜻하지 않습니다.
 */
import { BUCKET_LABEL, classifyDomain, type SourceBucket } from "./domains";
import { eulReul } from "./josa";
import type {
  CitationsResponse,
  MatrixResponse,
  QuestionResultsResponse,
  QuestionsResponse,
  RankingsResponse,
} from "./genrank/types";

export interface RawBundle {
  rankings: RankingsResponse;
  matrix: MatrixResponse | null;
  citations: CitationsResponse | null;
  regionalQuestions: QuestionsResponse | null;
  regionalResults: QuestionResultsResponse | null;
}

export interface OfferInput {
  category: string;
  region: string;
  brand?: string;
}

export interface SurfaceStat {
  modelId: string;
  name: string;
  blogShare: number | null;
  citeRate: number | null;
  brandMentionRate: number | null;
}

export interface Verdict {
  input: OfferInput;
  categoryName: string;
  regionName: string;
  weekStart: string;
  blogShare: number | null;
  citeRate: number | null;
  sourceMix: { bucket: SourceBucket; label: string; share: number }[];
  surfaces: SurfaceStat[];
  engineSpread: { top: SurfaceStat; bottom: SurfaceStat; gapPt: number } | null;
  churn: { moved: number; of: number; rate: number };
  brand: { query: string; found: boolean; name?: string; rank?: number; previousRank?: number | null; delta?: number | null } | null;
  regional: {
    measured: boolean;
    questionText?: string;
    blogShare?: number | null;
    gapPt?: number | null;
    brandNamed?: boolean | null;
    answers?: number;
  };
  score: number;
  grade: Grade;
  reasons: string[];
  tip: string;
  notes: string[];
}

export type Grade = "확실" | "있음" | "애매" | "없음";

export const W = { blog: 0.35, cite: 0.15, churn: 0.2, regional: 0.2, momentum: 0.1 } as const;
export const BLOG_FULL = 0.5;
export const CHURN_FULL = 0.6;

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
const pct = (n: number | null | undefined) => (n == null ? "-" : `${Math.round(n * 100)}%`);

export function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[\s·()\-_.,'"]/g, "");
}

/** 블로그 인용 비중과 출처 갈래별 비중(인용 횟수 기준) */
export function sourceMix(c: CitationsResponse | null): { blogShare: number | null; mix: Verdict["sourceMix"] } {
  if (!c || !c.domains?.length) return { blogShare: null, mix: [] };
  const sums = new Map<SourceBucket, number>();
  let total = 0;
  for (const d of c.domains) {
    const n = Math.max(0, d.responses || 0);
    if (!n) continue;
    const b = classifyDomain(d.domain, d.type);
    sums.set(b, (sums.get(b) ?? 0) + n);
    total += n;
  }
  if (!total) return { blogShare: null, mix: [] };
  const mix = [...sums.entries()]
    .map(([bucket, n]) => ({ bucket, label: BUCKET_LABEL[bucket], share: n / total }))
    .sort((a, b) => b.share - a.share);
  return { blogShare: (sums.get("blog") ?? 0) / total, mix };
}

/** AI 서비스(서피스)별 블로그 비중·출처 표기율·가게 언급률 */
export function surfaceStats(bundle: RawBundle, brandId?: string): SurfaceStat[] {
  const names = new Map<string, string>();
  for (const s of bundle.matrix?.surfaces ?? []) names.set(s.model_id, s.name);
  for (const m of bundle.regionalResults?.models ?? []) if (!names.has(m.model_id)) names.set(m.model_id, m.name);

  const blogByModel = new Map<string, number>();
  const allByModel = new Map<string, number>();
  for (const d of bundle.citations?.domains ?? []) {
    const isBlog = classifyDomain(d.domain, d.type) === "blog";
    for (const bm of d.by_model ?? []) {
      const n = Math.max(0, bm.responses || 0);
      allByModel.set(bm.model_id, (allByModel.get(bm.model_id) ?? 0) + n);
      if (isBlog) blogByModel.set(bm.model_id, (blogByModel.get(bm.model_id) ?? 0) + n);
      if (!names.has(bm.model_id)) names.set(bm.model_id, bm.model_id);
    }
  }
  const citeByModel = new Map<string, number>();
  for (const a of bundle.citations?.answers ?? []) {
    if (a.answers > 0) citeByModel.set(a.model_id, a.cited_answers / a.answers);
    if (!names.has(a.model_id)) names.set(a.model_id, a.model_id);
  }
  const brandRow = brandId ? bundle.matrix?.rows.find((r) => r.id === brandId) : undefined;

  return [...names.entries()].map(([modelId, name]) => {
    const all = allByModel.get(modelId) ?? 0;
    const cell = brandRow?.cells.find((c) => c.model_id === modelId);
    return {
      modelId,
      name,
      blogShare: all > 0 ? (blogByModel.get(modelId) ?? 0) / all : null,
      citeRate: citeByModel.get(modelId) ?? null,
      brandMentionRate: cell && cell.trials > 0 ? cell.mentions / cell.trials : null,
    };
  });
}

export function overallCiteRate(c: CitationsResponse | null): number | null {
  const rows = c?.answers ?? [];
  const answers = rows.reduce((s, r) => s + (r.answers || 0), 0);
  const cited = rows.reduce((s, r) => s + (r.cited_answers || 0), 0);
  return answers > 0 ? cited / answers : null;
}

/** TOP10 중 2계단 이상 움직였거나 새로 들어온 곳의 비율 */
export function churn(r: RankingsResponse, top = 10): Verdict["churn"] {
  const rows = [...(r.rankings ?? [])].sort((a, b) => a.rank - b.rank).slice(0, top);
  const moved = rows.filter((x) => x.previous_rank == null || Math.abs(x.previous_rank - x.rank) >= 2).length;
  return { moved, of: rows.length, rate: rows.length ? moved / rows.length : 0 };
}

export function findBrand(r: RankingsResponse, query?: string) {
  if (!query?.trim()) return null;
  const q = normalizeName(query);
  if (q.length < 2) return { query, found: false as const };
  const row =
    r.rankings.find((x) => normalizeName(x.name) === q) ??
    r.rankings.find((x) => {
      const n = normalizeName(x.name);
      return n.length >= 2 && (n.includes(q) || q.includes(n));
    });
  if (!row) return { query, found: false as const };
  return {
    query,
    found: true as const,
    id: row.id,
    name: row.name,
    rank: row.rank,
    previousRank: row.previous_rank,
    delta: row.previous_rank == null ? null : row.previous_rank - row.rank,
  };
}

export function momentum(b: ReturnType<typeof findBrand>): number {
  if (!b || !b.found) return 0.5;
  if (b.delta == null) return 0.8;
  if (b.delta > 0) return 1;
  if (b.delta === 0) return 0.6;
  return 0.3;
}

export function regionalStats(bundle: RawBundle, nationalBlog: number | null, brandName?: string): Verdict["regional"] {
  const res = bundle.regionalResults;
  if (!res || !res.responses?.length) return { measured: false };
  const ok = res.responses.filter((x) => x.status !== "failed");
  let blog = 0;
  let all = 0;
  for (const resp of ok) {
    for (const c of resp.citations ?? []) {
      all += 1;
      if (classifyDomain(c.domain, c.type) === "blog") blog += 1;
    }
  }
  const share = all > 0 ? blog / all : null;
  const q = brandName ? normalizeName(brandName) : null;
  const brandNamed = q ? ok.some((r) => (r.entities ?? []).some((e) => normalizeName(e.name) === q)) : null;
  return {
    measured: true,
    questionText: res.question?.text,
    blogShare: share,
    gapPt: share != null && nationalBlog != null ? Math.round((share - nationalBlog) * 100) : null,
    brandNamed,
    answers: ok.length,
  };
}

export function gradeOf(score: number): Grade {
  if (score >= 75) return "확실";
  if (score >= 55) return "있음";
  if (score >= 35) return "애매";
  return "없음";
}

export const GRADE_TEXT: Record<Grade, string> = {
  확실: "출처각 확실",
  있음: "출처각 있음",
  애매: "출처각 애매",
  없음: "출처각 안 나옴",
};

export function computeVerdict(
  bundle: RawBundle,
  input: OfferInput,
  names: { categoryName?: string; regionName?: string } = {},
): Verdict {
  const notes: string[] = [];
  const { blogShare, mix } = sourceMix(bundle.citations);
  const citeRate = overallCiteRate(bundle.citations);
  const brandHit = findBrand(bundle.rankings, input.brand);
  const surfaces = surfaceStats(bundle, brandHit && brandHit.found ? brandHit.id : undefined);
  const ch = churn(bundle.rankings);
  const regional = regionalStats(bundle, blogShare, brandHit && brandHit.found ? brandHit.name : input.brand);

  if (bundle.citations?.week_start && bundle.citations.week_start !== bundle.rankings.week_start) {
    notes.push(`인용 출처는 ${bundle.citations.week_start} 주 자료예요(이 업종의 최신 인용 주).`);
  }
  if (bundle.regionalResults?.week_start && bundle.regionalResults.week_start !== bundle.rankings.week_start) {
    notes.push(`동네 질문 답변은 ${bundle.regionalResults.week_start} 주 자료예요.`);
  }
  if (bundle.matrix?.window && surfaces.some((x) => x.brandMentionRate != null)) {
    notes.push(`AI별 가게 언급률은 최근 4주(${bundle.matrix.window.from_week}~${bundle.matrix.window.to_week}) 합계예요.`);
  }

  const withBlog = surfaces.filter((s) => s.blogShare != null) as (SurfaceStat & { blogShare: number })[];
  let engineSpread: Verdict["engineSpread"] = null;
  if (withBlog.length >= 2) {
    const sorted = [...withBlog].sort((a, b) => b.blogShare - a.blogShare);
    const top = sorted[0]!;
    const bottom = sorted[sorted.length - 1]!;
    engineSpread = { top, bottom, gapPt: Math.round((top.blogShare - bottom.blogShare) * 100) };
  }

  const bHat = clamp01((blogShare ?? 0) / BLOG_FULL);
  const s = clamp01(citeRate ?? 0);
  const vHat = clamp01(ch.rate / CHURN_FULL);
  let brHat: number;
  if (regional.measured && regional.blogShare != null) {
    brHat = clamp01(regional.blogShare / BLOG_FULL);
  } else {
    brHat = bHat;
    notes.push("이 동네는 이번 주 지역 질문 측정이 없어 전국 값으로 대신 계산했어요.");
  }
  const m = momentum(brandHit);
  const score = Math.round(100 * (W.blog * bHat + W.cite * s + W.churn * vHat + W.regional * brHat + W.momentum * m));
  const grade = gradeOf(score);

  const regionName = names.regionName ?? input.region;
  const reasons: string[] = [];
  if (blogShare != null) reasons.push(`AI 답변 인용 중 블로그 ${pct(blogShare)}`);
  if (citeRate != null) reasons.push(`출처를 다는 답변 ${pct(citeRate)}`);
  if (engineSpread) reasons.push(`블로그 많이 읽는 AI: ${engineSpread.top.name} ${pct(engineSpread.top.blogShare)}`);
  reasons.push(`TOP${ch.of} 중 ${ch.moved}곳 자리 이동`);
  if (regional.measured && regional.blogShare != null) {
    const g = regional.gapPt ?? 0;
    reasons.push(`${regionName} 질문 블로그 ${pct(regional.blogShare)}(전국 대비 ${g >= 0 ? "+" : ""}${g}%p)`);
  }

  let tip: string;
  const topBucket = mix[0];
  if (blogShare == null) {
    tip = "이번 주엔 이 업종의 인용 출처가 잡히지 않았어요. 다른 제안과 비교해 보세요.";
  } else if (topBucket && topBucket.bucket !== "blog" && topBucket.share >= 0.35) {
    tip = `이 업종은 AI가 ${eulReul(topBucket.label)} 주로 인용해요(${pct(topBucket.share)}). 블로그 글 하나로는 출처각이 작아요.`;
  } else if (regional.measured && (regional.gapPt ?? 0) >= 5) {
    tip = `${regionName} 질문에선 전국보다 블로그 인용이 많아요. 글 제목과 첫 문단에 동네 이름과 업종을 함께 써 보세요.`;
  } else if (engineSpread && engineSpread.gapPt >= 15) {
    tip = `${engineSpread.top.name} 답변이 블로그를 가장 많이 인용해요. 그 AI에 자주 묻는 질문 표현을 소제목으로 써 보세요.`;
  } else if (ch.rate >= 0.4) {
    tip = "이 업종은 AI 추천 자리가 자주 바뀌어요. 새 글이 들어갈 틈이 있는 편이에요.";
  } else {
    tip = "AI 추천 자리가 잘 안 바뀌는 업종이에요. 가게 정보(메뉴·가격·위치)를 꼼꼼히 정리한 글이 유리해요.";
  }

  const brand = brandHit
    ? brandHit.found
      ? { query: brandHit.query, found: true, name: brandHit.name, rank: brandHit.rank, previousRank: brandHit.previousRank, delta: brandHit.delta }
      : { query: brandHit.query, found: false }
    : null;
  if (brand && !brand.found) notes.push(`'${brand.query}'는 이 업종 순위에 없어 업종·동네 값으로만 판정했어요.`);

  return {
    input,
    categoryName: names.categoryName ?? bundle.rankings.category?.name_ko ?? input.category,
    regionName,
    weekStart: bundle.rankings.week_start,
    blogShare,
    citeRate,
    sourceMix: mix.slice(0, 5),
    surfaces,
    engineSpread,
    churn: ch,
    brand,
    regional,
    score,
    grade,
    reasons,
    tip,
    notes,
  };
}

/** 블라인드 대결 승자: 점수 → 블로그 비중 → 입력 순서 */
export function pickWinner(vs: Verdict[]): number {
  let best = -1;
  vs.forEach((v, i) => {
    if (best < 0) {
      best = i;
      return;
    }
    const b = vs[best]!;
    if (v.score > b.score || (v.score === b.score && (v.blogShare ?? 0) > (b.blogShare ?? 0))) best = i;
  });
  return best;
}
