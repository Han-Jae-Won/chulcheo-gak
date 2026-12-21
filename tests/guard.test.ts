import { describe, expect, it } from "vitest";
import { ClientLimiter, QuotaGuard, TtlCache, kstDay } from "@/lib/genrank/guard";

describe("TTL 캐시", () => {
  it("만료·LRU·stale 값", () => {
    let t = 0;
    const c = new TtlCache<number>(2, () => t);
    c.set("a", 1, 1000);
    c.set("b", 2, 1000);
    expect(c.get("a")).toBe(1); // a 최근 사용
    c.set("c", 3, 1000); // b 밀려남
    expect(c.get("b")).toBeUndefined();
    t = 2000;
    expect(c.get("a")).toBeUndefined();
    expect(c.getStale("c")).toBe(3);
  });
});

describe("호출 한도 보호", () => {
  it("분당·일일 상한을 넘기지 않는다", () => {
    let t = Date.UTC(2026, 11, 21, 0, 0, 0);
    const g = new QuotaGuard(3, 5, () => t);
    expect([g.take(), g.take(), g.take(), g.take()]).toEqual([true, true, true, false]);
    t += 61_000;
    expect([g.take(), g.take(), g.take()]).toEqual([true, true, false]); // 일일 5건
    t += 24 * 3600_000; // 다음 KST 날짜
    expect(g.take()).toBe(true);
  });
  it("429 뒤에는 Retry-After 동안 멈춘다", () => {
    let t = 0;
    const g = new QuotaGuard(100, 1000, () => t);
    g.pause(30);
    expect(g.take()).toBe(false);
    t = 31_000;
    expect(g.take()).toBe(true);
  });
  it("KST 날짜 경계", () => {
    expect(kstDay(Date.UTC(2026, 11, 20, 14, 59))).toBe("2026-12-20");
    expect(kstDay(Date.UTC(2026, 11, 20, 15, 0))).toBe("2026-12-21");
  });
  it("접속자별 제한", () => {
    let t = 0;
    const l = new ClientLimiter(2, () => t);
    expect([l.allow("ip"), l.allow("ip"), l.allow("ip"), l.allow("other")]).toEqual([true, true, false, true]);
    t = 60_001;
    expect(l.allow("ip")).toBe(true);
  });
});
