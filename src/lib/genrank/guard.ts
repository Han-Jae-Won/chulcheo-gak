/**
 * 호출 한도 보호 장치.
 * - TtlCache: 서버 인스턴스 메모리 캐시(최대 N개, 만료 시간). Vercel Data Cache(fetch revalidate) 앞단의 1차 캐시입니다.
 * - QuotaGuard: GenRank로 나가는 호출을 분당·일일(KST 날짜) 상한 아래로 묶습니다. 상한에 닿으면 호출하지 않고
 *   스냅샷으로 넘어가게 false를 돌려줍니다. 업스트림이 429를 주면 Retry-After 동안 호출을 멈춥니다.
 * - ClientLimiter: 한 접속자(IP)가 /api 라우트를 과도하게 부르는 것을 막습니다.
 */

export class TtlCache<V> {
  private map = new Map<string, { v: V; exp: number }>();
  constructor(
    private max = 500,
    private now: () => number = Date.now,
  ) {}

  get(key: string): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.exp <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    // LRU: 최근 사용을 뒤로
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.v;
  }

  /** 만료됐어도 남아 있으면 돌려줍니다(업스트림 장애 시 마지막 값으로 버티기). */
  getStale(key: string): V | undefined {
    return this.map.get(key)?.v;
  }

  set(key: string, v: V, ttlMs: number): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { v, exp: this.now() + ttlMs });
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  get size(): number {
    return this.map.size;
  }
}

export function kstDay(ms: number): string {
  return new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
}

export class QuotaGuard {
  private minuteStart = 0;
  private minuteCount = 0;
  private day = "";
  private dayCount = 0;
  private pausedUntil = 0;

  constructor(
    private perMinute: number,
    private perDay: number,
    private now: () => number = Date.now,
  ) {}

  /** 호출 1건을 예약합니다. 상한이면 false. */
  take(): boolean {
    const t = this.now();
    if (t < this.pausedUntil) return false;
    if (t - this.minuteStart >= 60_000) {
      this.minuteStart = t;
      this.minuteCount = 0;
    }
    const d = kstDay(t);
    if (d !== this.day) {
      this.day = d;
      this.dayCount = 0;
    }
    if (this.minuteCount >= this.perMinute || this.dayCount >= this.perDay) return false;
    this.minuteCount += 1;
    this.dayCount += 1;
    return true;
  }

  pause(seconds: number): void {
    const s = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 3600) : 60;
    this.pausedUntil = Math.max(this.pausedUntil, this.now() + s * 1000);
  }

  stats() {
    return { minute: this.minuteCount, day: this.dayCount, perMinute: this.perMinute, perDay: this.perDay, paused: this.now() < this.pausedUntil };
  }
}

export class ClientLimiter {
  private hits = new Map<string, { start: number; n: number }>();
  constructor(
    private perMinute: number,
    private now: () => number = Date.now,
  ) {}

  allow(id: string): boolean {
    const t = this.now();
    const h = this.hits.get(id);
    if (!h || t - h.start >= 60_000) {
      this.hits.set(id, { start: t, n: 1 });
      if (this.hits.size > 5000) this.hits.clear();
      return true;
    }
    h.n += 1;
    return h.n <= this.perMinute;
  }
}
