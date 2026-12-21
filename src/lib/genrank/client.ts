import "server-only";
import { unstable_cache } from "next/cache";
import { QuotaGuard, TtlCache } from "./guard";

/**
 * GenRank API 서버 전용 클라이언트.
 * - GENRANK_API_KEY 는 이 파일(서버)에서만 읽습니다. "server-only" 덕분에 클라이언트 컴포넌트가 import하면 빌드가 실패합니다.
 * - 1차: 인스턴스 메모리 TTL 캐시 / 2차: Next Data Cache(unstable_cache, 배포 인스턴스 간 공유) / 3차: 실제 호출
 * - 실제 호출 직전에만 QuotaGuard 로 분당·일일 상한을 확인합니다.
 */

export const API_BASE = "https://www.genrank.com/api/v2";

export type GenRankErrorKind = "no_key" | "guard" | "timeout" | "http" | "network";

export class GenRankError extends Error {
  constructor(
    public kind: GenRankErrorKind,
    message: string,
    public status?: number,
    public code?: string,
    public retryAfter?: number,
  ) {
    super(message);
    this.name = "GenRankError";
  }
}

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

export const quota = new QuotaGuard(num(process.env.GENRANK_MAX_PER_MINUTE, 20), num(process.env.GENRANK_MAX_PER_DAY, 800));
const memory = new TtlCache<unknown>(400);

export function hasApiKey(): boolean {
  return typeof process.env.GENRANK_API_KEY === "string" && process.env.GENRANK_API_KEY.trim().length > 0;
}

export type Params = Record<string, string | number | undefined | null>;

export function buildUrl(path: string, params: Params): string {
  const u = new URL(API_BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, String(v));
  return u.toString();
}

/** 실제 네트워크 호출(캐시 없음). 오류는 모두 GenRankError 로 던집니다. */
export async function rawGet<T>(path: string, params: Params): Promise<T> {
  const key = process.env.GENRANK_API_KEY?.trim();
  if (!key) throw new GenRankError("no_key", "GENRANK_API_KEY 가 설정되지 않았습니다.");
  if (!quota.take()) throw new GenRankError("guard", "호출 한도 보호 장치가 호출을 멈췄습니다.");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), num(process.env.GENRANK_TIMEOUT_MS, 6000));
  let res: Response;
  try {
    res = await fetch(buildUrl(path, params), {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: ctrl.signal,
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    throw new GenRankError(aborted ? "timeout" : "network", aborted ? "GenRank 응답이 늦어요." : "GenRank에 연결하지 못했어요.");
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let code: string | undefined;
    try {
      code = ((await res.json()) as { code?: string }).code;
    } catch {
      /* 본문 없음 */
    }
    const retryAfter = Number(res.headers.get("retry-after")) || undefined;
    if (res.status === 429 || res.status === 503) quota.pause(retryAfter ?? 60);
    throw new GenRankError("http", `GenRank ${res.status}`, res.status, code, retryAfter);
  }
  return (await res.json()) as T;
}

/**
 * 캐시를 거치는 GET. revalidateSec 동안 같은 요청은 GenRank로 다시 나가지 않습니다.
 * 주간 데이터라 기본 6시간, 목록(카테고리·지역)은 12시간을 씁니다.
 */
export async function cachedGet<T>(path: string, params: Params, revalidateSec = 6 * 3600): Promise<T> {
  const k = buildUrl(path, params);
  const hit = memory.get(k) as T | undefined;
  if (hit !== undefined) return hit;
  const data = await unstable_cache(() => rawGet<T>(path, params), ["genrank-v2", k], {
    revalidate: revalidateSec,
    tags: ["genrank"],
  })();
  memory.set(k, data, Math.min(revalidateSec, 3600) * 1000);
  return data;
}

/** 오류 시 마지막으로 받았던 값(메모리)에서 찾기 */
export function staleGet<T>(path: string, params: Params): T | undefined {
  return memory.getStale(buildUrl(path, params)) as T | undefined;
}
