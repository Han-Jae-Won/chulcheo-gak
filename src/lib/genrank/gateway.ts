/**
 * 서버 게이트웨이: GenRank API(또는 같은 스키마의 스냅샷)에서 판정에 필요한 묶음을 모으고 출처각을 계산합니다.
 * 네트워크·키·한도 문제가 생겨도 예외를 화면까지 올리지 않고, 상태(status)와 이유(reason)를 붙여 돌려줍니다.
 */
import { computeVerdict, findBrand, type OfferInput, type RawBundle, type Verdict } from "../score";
import type {
  CategoriesResponse,
  CategoryListItem,
  CitationsResponse,
  MatrixResponse,
  Question,
  QuestionResultsResponse,
  QuestionsResponse,
  RankingsResponse,
  Region,
  RegionsResponse,
} from "./types";

export type DataStatus = "live" | "snapshot" | "demo";
export type FallbackReason = "no_key" | "guard" | "timeout" | "http" | "network" | "unknown";

export interface Preset {
  title: string;
  offers: OfferInput[];
}

export interface Snapshot {
  kind: "demo" | "verified";
  generated_at: string;
  week_start: string;
  note?: string;
  catalog: { categories: CategoryListItem[]; regions: Region[] };
  presets: Preset[];
  bundles: Record<string, RawBundle>;
}

export interface CatalogRegion {
  id: string;
  name: string;
  categories: string[];
}

export interface Catalog {
  status: DataStatus;
  reason?: FallbackReason;
  weekStart: string;
  categories: { key: string; name: string }[];
  regions: CatalogRegion[];
  presets: Preset[];
}

export interface VerdictResult {
  status: DataStatus | "unavailable";
  reason?: FallbackReason;
  verdict: Verdict | null;
  partial?: string[];
}

type Getter = <T>(path: string, params: Record<string, string | number | undefined>, ttlSec?: number) => Promise<T>;

export interface GatewayDeps {
  get: Getter;
  hasKey: () => boolean;
  snapshot: Snapshot;
}

export const bundleKey = (o: Pick<OfferInput, "category" | "region">) => `${o.category}|${o.region}`;

function reasonOf(e: unknown): FallbackReason {
  const k = (e as { kind?: string })?.kind;
  return k === "no_key" || k === "guard" || k === "timeout" || k === "http" || k === "network" ? k : "unknown";
}

function regionDisplayName(r: Region, byId: Map<string, Region>): string {
  const parent = r.parent_id ? byId.get(r.parent_id) : undefined;
  return parent && r.level !== "sido" ? `${parent.name_ko} ${r.name_ko}` : r.name_ko;
}

/** 카테고리·지역 원자료 → 화면용 목록(지역별로 실제 측정·공개된 업종만) */
export function buildCatalogLists(categories: CategoryListItem[], regions: Region[]) {
  const byId = new Map(regions.map((r) => [r.id, r]));
  const catName = new Map(categories.map((c) => [c.key, c.name_ko]));
  const used = new Set<string>();
  const outRegions: CatalogRegion[] = [];
  for (const r of regions) {
    const cats = (r.leaves ?? []).filter((l) => l.published && catName.has(l.key)).map((l) => l.key);
    if (!cats.length) continue;
    cats.forEach((c) => used.add(c));
    outRegions.push({ id: r.id, name: regionDisplayName(r, byId), categories: cats });
  }
  outRegions.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const outCats = categories
    .filter((c) => used.has(c.key))
    .map((c) => ({ key: c.key, name: c.name_ko }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  return { categories: outCats, regions: outRegions };
}

function autoPresets(regions: CatalogRegion[], catName: Map<string, string>): Preset[] {
  const r = regions.find((x) => x.categories.length >= 3) ?? regions[0];
  if (!r) return [];
  const offers = r.categories.slice(0, 3).map((c) => ({ category: c, region: r.id }));
  return [{ title: `${r.name}: ${offers.map((o) => catName.get(o.category) ?? o.category).join(" vs ")}`, offers }];
}

export function createGateway(deps: GatewayDeps) {
  const snap = deps.snapshot;
  const snapStatus: DataStatus = snap.kind === "verified" ? "snapshot" : "demo";

  function snapshotCatalog(reason: FallbackReason): Catalog {
    const lists = buildCatalogLists(snap.catalog.categories, snap.catalog.regions);
    return { status: snapStatus, reason, weekStart: snap.week_start, ...lists, presets: snap.presets };
  }

  async function getCatalog(): Promise<Catalog> {
    if (!deps.hasKey()) return snapshotCatalog("no_key");
    try {
      const [cats, regs] = await Promise.all([
        deps.get<CategoriesResponse>("/categories", { language: "ko", limit: 200 }, 12 * 3600),
        deps.get<RegionsResponse>("/regions", { language: "ko" }, 12 * 3600),
      ]);
      const lists = buildCatalogLists(cats.categories ?? [], regs.regions ?? []);
      if (!lists.regions.length) return snapshotCatalog("unknown");
      let weekStart = snap.week_start;
      try {
        const runs = await deps.get<{ runs: { week_start: string; status: string; scope?: string }[] }>(
          "/runs",
          { language: "ko", scope: "national", weeks: 2 },
          3600,
        );
        const done = runs.runs?.filter((r) => r.status === "completed").map((r) => r.week_start).sort();
        if (done?.length) weekStart = done[done.length - 1]!;
      } catch {
        /* 측정 주는 판정 결과의 rankings.week_start 로도 표시되므로 넘어갑니다 */
      }
      const catName = new Map(lists.categories.map((c) => [c.key, c.name]));
      const valid = (o: OfferInput) => lists.regions.some((r) => r.id === o.region && r.categories.includes(o.category));
      const presets = snap.presets.filter((p) => p.offers.every(valid));
      return { status: "live", weekStart, ...lists, presets: presets.length ? presets : autoPresets(lists.regions, catName) };
    } catch (e) {
      return snapshotCatalog(reasonOf(e));
    }
  }

  function names(o: OfferInput, catalog?: Catalog) {
    const fromSnap = snap.catalog.categories.find((c) => c.key === o.category)?.name_ko;
    const cat = catalog?.categories.find((c) => c.key === o.category)?.name ?? fromSnap;
    const reg = catalog?.regions.find((r) => r.id === o.region)?.name ?? buildCatalogLists(snap.catalog.categories, snap.catalog.regions).regions.find((r) => r.id === o.region)?.name;
    return { categoryName: cat, regionName: reg };
  }

  function fromSnapshot(o: OfferInput, reason: FallbackReason, catalog?: Catalog): VerdictResult {
    const b = snap.bundles[bundleKey(o)];
    if (!b) return { status: "unavailable", reason, verdict: null };
    return { status: snapStatus, reason, verdict: computeVerdict(b, o, names(o, catalog)) };
  }

  async function liveBundle(o: OfferInput): Promise<{ bundle: RawBundle; partial: string[] }> {
    const partial: string[] = [];
    const rankings = await deps.get<RankingsResponse>(`/categories/${encodeURIComponent(o.category)}/rankings`, { language: "ko", limit: 100 });
    const week = rankings.week_start;
    const hit = findBrand(rankings, o.brand);
    const pinId = hit && hit.found ? hit.id : undefined;

    const soft = async <T>(label: string, p: Promise<T>): Promise<T | null> => {
      try {
        return await p;
      } catch {
        partial.push(label);
        return null;
      }
    };

    const [matrix, citations, questions] = await Promise.all([
      soft("AI별 언급", deps.get<MatrixResponse>(`/categories/${encodeURIComponent(o.category)}/matrix`, { language: "ko", limit: 15, pin: pinId })),
      soft(
        "인용 출처",
        deps.get<CitationsResponse>(`/categories/${encodeURIComponent(o.category)}/citations`, { language: "ko", week, limit: 50, urls: 0 }).catch((e) => {
          // 이 주에 인용 집계가 없으면 최신 인용 주로 다시 받습니다(화면에 주차를 따로 표시).
          if ((e as { code?: string })?.code === "WEEK_NOT_MEASURED")
            return deps.get<CitationsResponse>(`/categories/${encodeURIComponent(o.category)}/citations`, { language: "ko", limit: 50, urls: 0 });
          throw e;
        }),
      ),
      soft("동네 질문", deps.get<QuestionsResponse>(`/categories/${encodeURIComponent(o.category)}/questions`, { language: "ko", region_id: o.region, limit: 50 })),
    ]);

    let regionalResults: QuestionResultsResponse | null = null;
    const q = pickRegionalQuestion(questions?.questions ?? []);
    if (q) {
      regionalResults = await soft(
        "동네 답변",
        deps
          .get<QuestionResultsResponse>(`/questions/${encodeURIComponent(q.slug)}/results`, { language: "ko", region_id: o.region, week })
          .catch((e) => {
            if ((e as { code?: string })?.code === "WEEK_NOT_MEASURED")
              return deps.get<QuestionResultsResponse>(`/questions/${encodeURIComponent(q.slug)}/results`, { language: "ko", region_id: o.region });
            throw e;
          }),
      );
    }
    return { bundle: { rankings, matrix, citations, regionalQuestions: questions, regionalResults }, partial };
  }

  async function getVerdict(o: OfferInput, catalog?: Catalog): Promise<VerdictResult> {
    if (!deps.hasKey()) return fromSnapshot(o, "no_key", catalog);
    try {
      const { bundle, partial } = await liveBundle(o);
      if (!bundle.rankings?.rankings) return fromSnapshot(o, "unknown", catalog);
      return { status: "live", verdict: computeVerdict(bundle, o, names(o, catalog)), partial };
    } catch (e) {
      return fromSnapshot(o, reasonOf(e), catalog);
    }
  }

  return { getCatalog, getVerdict, snapshot: snap };
}

/** 지역 질문 중 활성 상태이면서 우선순위 점수가 가장 높은 질문 하나 */
export function pickRegionalQuestion(qs: Question[]): Question | undefined {
  return [...qs]
    .filter((q) => q.status !== "retired")
    .sort((a, b) => (b.rank?.score ?? 0) - (a.rank?.score ?? 0) || (b.weeks_measured ?? 0) - (a.weeks_measured ?? 0))[0];
}
