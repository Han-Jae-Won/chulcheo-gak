import { describe, expect, it, vi } from "vitest";
import { createGateway, pickRegionalQuestion, type Snapshot } from "@/lib/genrank/gateway";
import demo from "../data/snapshot.demo.json";
import { fixtureBundle } from "./fixtures";

const snapshot = demo as unknown as Snapshot;
const offer = snapshot.presets[0]!.offers[0]!;

function liveGetter(overrides: Record<string, unknown> = {}) {
  const b = fixtureBundle();
  const calls: string[] = [];
  const get = vi.fn(async (path: string, params: Record<string, unknown>) => {
    calls.push(`${path} ${JSON.stringify(params)}`);
    for (const [k, v] of Object.entries(overrides)) if (path.includes(k)) { if (v instanceof Error) throw v; return v; }
    if (path === "/categories") return snapshot.catalog;
    if (path === "/regions") return { regions: snapshot.catalog.regions };
    if (path === "/runs") return { runs: [{ week_start: "2026-12-20", status: "completed" }] };
    if (path.endsWith("/rankings")) return b.rankings;
    if (path.endsWith("/matrix")) return b.matrix;
    if (path.endsWith("/citations")) return b.citations;
    if (path.endsWith("/questions")) return b.regionalQuestions;
    if (path.endsWith("/results")) return b.regionalResults;
    throw new Error("unexpected " + path);
  });
  return { get: get as never, raw: get, calls };
}

describe("서버 게이트웨이", () => {
  it("키가 없으면 데모 스냅샷으로 끝까지 판정한다", async () => {
    const gw = createGateway({ get: vi.fn() as never, hasKey: () => false, snapshot });
    const cat = await gw.getCatalog();
    expect(cat).toMatchObject({ status: "demo", reason: "no_key" });
    expect(cat.regions.length).toBeGreaterThan(0);
    const r = await gw.getVerdict(offer, cat);
    expect(r.status).toBe("demo");
    expect(r.verdict?.weekStart).toBe(snapshot.week_start);
  });

  it("키가 있으면 실제 API 경로를 같은 측정 주로 묶어 부른다", async () => {
    const { get, calls } = liveGetter();
    const gw = createGateway({ get, hasKey: () => true, snapshot });
    const r = await gw.getVerdict({ category: "cafe", region: "r1", brand: "다라카페" });
    expect(r.status).toBe("live");
    expect(r.verdict?.score).toBe(80);
    expect(calls.some((c) => c.startsWith("/categories/cafe/citations") && c.includes('"week":"2026-12-20"'))).toBe(true);
    expect(calls.some((c) => c.startsWith("/categories/cafe/matrix") && c.includes('"pin":"e2"'))).toBe(true);
    expect(calls.some((c) => c.startsWith("/questions/mapo-cafe/results") && c.includes('"region_id":"r1"'))).toBe(true);
  });

  it("보조 자료가 실패하면 빼고 계산하고 partial 로 알린다", async () => {
    const { get } = liveGetter({ "/matrix": Object.assign(new Error("x"), { kind: "timeout" }) });
    const gw = createGateway({ get, hasKey: () => true, snapshot });
    const r = await gw.getVerdict({ category: "cafe", region: "r1" });
    expect(r.status).toBe("live");
    expect(r.partial).toContain("AI별 언급");
  });

  it("측정되지 않은 주면 인용 출처를 최신 주로 다시 받는다", async () => {
    const b = fixtureBundle();
    let first = true;
    const get = vi.fn(async (path: string, params: Record<string, unknown>) => {
      if (path.endsWith("/citations")) {
        if (first && params.week) { first = false; throw Object.assign(new Error("404"), { kind: "http", code: "WEEK_NOT_MEASURED" }); }
        return { ...b.citations, week_start: "2026-12-13" };
      }
      return liveGetter().raw(path, params);
    });
    const gw = createGateway({ get: get as never, hasKey: () => true, snapshot });
    const r = await gw.getVerdict({ category: "cafe", region: "r1" });
    expect(r.verdict?.notes.some((n) => n.includes("2026-12-13"))).toBe(true);
  });

  it("핵심 호출(순위)이 실패하면 같은 조합의 스냅샷으로 폴백한다", async () => {
    const err = Object.assign(new Error("429"), { kind: "http", status: 429 });
    const gw = createGateway({ get: vi.fn(async () => { throw err; }) as never, hasKey: () => true, snapshot });
    const r = await gw.getVerdict(offer);
    expect(r).toMatchObject({ status: "demo", reason: "http" });
    const cat = await gw.getCatalog();
    expect(cat.status).toBe("demo");
    const missing = await gw.getVerdict({ category: "zzz", region: "nope" });
    expect(missing).toMatchObject({ status: "unavailable", verdict: null });
  });

  it("지역 질문은 활성 상태 중 우선순위가 가장 높은 것", () => {
    expect(pickRegionalQuestion([
      { id: "1", slug: "a", text: "", status: "retired", rank: { score: 1 } },
      { id: "2", slug: "b", text: "", status: "active", rank: { score: 0.2 } },
      { id: "3", slug: "c", text: "", status: "active", rank: { score: 0.7 } },
    ])?.slug).toBe("c");
    expect(pickRegionalQuestion([])).toBeUndefined();
  });
});

describe("데모 스냅샷 스키마", () => {
  it("모든 프리셋 조합이 스냅샷에 있고 판정이 나온다", async () => {
    const gw = createGateway({ get: vi.fn() as never, hasKey: () => false, snapshot });
    expect(snapshot.kind).toBe("demo");
    for (const p of snapshot.presets) {
      const scores: number[] = [];
      for (const o of p.offers) {
        const r = await gw.getVerdict(o);
        expect(r.verdict, `${o.category}|${o.region}`).not.toBeNull();
        scores.push(r.verdict!.score);
      }
      expect(new Set(scores).size).toBeGreaterThan(1); // 대결이 비기지 않게
    }
  });
});
