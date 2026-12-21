/**
 * 딥링크 공유 URL 인코딩.
 * ?o=업종키~지역ID~가게이름 (최대 3개, 반복 파라미터) &g=친구가 고른 번호(0~2) &n=친구 닉네임
 * 점수는 URL에 넣지 않습니다. 링크를 연 사람의 화면에서 서버가 같은 측정 주 데이터로 다시 계산합니다.
 */
import type { OfferInput } from "./score";

export const MAX_OFFERS = 3;
const SEP = "~";
const KEY_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;
const REGION_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function sanitizeBrand(s: string | undefined | null): string | undefined {
  if (!s) return undefined;
  const t = s.replace(/[~<>"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
  return t.length ? t : undefined;
}

export function isValidOffer(o: Partial<OfferInput>): o is OfferInput {
  return !!o.category && KEY_RE.test(o.category) && !!o.region && REGION_RE.test(o.region);
}

export function encodeOffer(o: OfferInput): string {
  const b = sanitizeBrand(o.brand);
  return [o.category, o.region, b].filter(Boolean).join(SEP);
}

export function decodeOffer(s: string): OfferInput | null {
  const [category, region, brand] = s.split(SEP);
  const o = { category: category?.trim(), region: region?.trim(), brand: sanitizeBrand(brand) };
  return isValidOffer(o) ? o : null;
}

export interface SharedState {
  offers: OfferInput[];
  guess: number | null;
  nick?: string;
}

export function buildQuery(state: SharedState): string {
  const p = new URLSearchParams();
  for (const o of state.offers.slice(0, MAX_OFFERS)) p.append("o", encodeOffer(o));
  if (state.guess != null && state.guess >= 0 && state.guess < MAX_OFFERS) p.set("g", String(state.guess));
  const nick = sanitizeBrand(state.nick)?.slice(0, 12);
  if (nick) p.set("n", nick);
  return p.toString();
}

type ParamSource = URLSearchParams | Record<string, string | string[] | undefined>;

function getAll(src: ParamSource, key: string): string[] {
  if (src instanceof URLSearchParams) return src.getAll(key);
  const v = src[key];
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

export function parseQuery(src: ParamSource): SharedState {
  const offers: OfferInput[] = [];
  const seen = new Set<string>();
  for (const raw of getAll(src, "o")) {
    const o = decodeOffer(raw);
    if (!o) continue;
    const k = encodeOffer(o);
    if (seen.has(k)) continue;
    seen.add(k);
    offers.push(o);
    if (offers.length >= MAX_OFFERS) break;
  }
  const g = Number(getAll(src, "g")[0]);
  const guess = Number.isInteger(g) && g >= 0 && g < offers.length ? g : null;
  const nick = sanitizeBrand(getAll(src, "n")[0])?.slice(0, 12);
  return { offers, guess, nick };
}

export const LETTERS = ["A", "B", "C"] as const;
