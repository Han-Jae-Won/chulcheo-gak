#!/usr/bin/env node
/**
 * 검증 스냅샷 생성기 — 실제 GenRank API 응답을 같은 스키마 그대로 data/snapshot.json 에 저장합니다.
 * 업스트림 장애·한도 초과 때 화면이 이 파일로 버팁니다(화면에 "저장된 스냅샷" 배너와 측정 주 표시).
 *
 * 사용:  GENRANK_API_KEY=grk_... npm run snapshot
 *        (.env.local 에 키가 있으면 자동으로 읽습니다)
 * 호출 수: 카테고리·지역·runs 3건 + 프리셋 업종당 최대 5건. 기본 프리셋 3개(최대 9개 조합) ≈ 최대 48건.
 * 분당 한도를 지키려고 호출 사이에 2.2초씩 쉽니다.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const BASE = "https://www.genrank.com/api/v2";
if (!process.env.GENRANK_API_KEY && existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = /^\s*GENRANK_API_KEY\s*=\s*(.+)\s*$/.exec(line);
    if (m) process.env.GENRANK_API_KEY = m[1].replace(/^["']|["']$/g, "");
  }
}
const KEY = process.env.GENRANK_API_KEY;
if (!KEY) {
  console.error("GENRANK_API_KEY 가 없습니다. .env.local 에 넣거나 환경변수로 주세요.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0;
async function get(path, params = {}) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, String(v));
  await sleep(calls ? 2200 : 0);
  calls++;
  const res = await fetch(u, { headers: { Authorization: `Bearer ${KEY}`, Accept: "application/json" } });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const err = new Error(`${res.status} ${path} ${body.slice(0, 200)}`);
    err.code = (() => { try { return JSON.parse(body).code; } catch { return undefined; } })();
    throw err;
  }
  return res.json();
}

const cats = await get("/categories", { language: "ko", limit: 200 });
const regs = await get("/regions", { language: "ko" });
const runs = await get("/runs", { language: "ko", scope: "national", weeks: 2 }).catch(() => ({ runs: [] }));

const catByKey = new Map(cats.categories.map((c) => [c.key, c]));
const regionsWithLeaves = regs.regions
  .map((r) => ({ r, leaves: (r.leaves ?? []).filter((l) => l.published && catByKey.has(l.key)) }))
  .filter((x) => x.leaves.length >= 2)
  .sort((a, b) => b.leaves.length - a.leaves.length);

const N_PRESETS = Number(process.env.SNAPSHOT_PRESETS || 3);
const presets = [];
const usedRegions = new Set();
for (const { r, leaves } of regionsWithLeaves) {
  if (presets.length >= N_PRESETS) break;
  const parent = regs.regions.find((p) => p.id === r.parent_id);
  if (usedRegions.has(parent?.id ?? r.id)) continue;
  usedRegions.add(parent?.id ?? r.id);
  const offers = leaves.slice(0, 3).map((l) => ({ category: l.key, region: r.id }));
  const regionName = parent && r.level !== "sido" ? `${parent.name_ko} ${r.name_ko}` : r.name_ko;
  presets.push({ title: `${regionName}: ${offers.map((o) => catByKey.get(o.category).name_ko).join(" vs ")}`, offers });
}

const bundles = {};
const rankingsCache = new Map();
let week = null;
for (const p of presets) {
  for (const o of p.offers) {
    const c = encodeURIComponent(o.category);
    let rankings = rankingsCache.get(o.category);
    if (!rankings) {
      rankings = await get(`/categories/${c}/rankings`, { language: "ko", limit: 100 });
      rankingsCache.set(o.category, rankings);
    }
    week = week ?? rankings.week_start;
    const matrix = await get(`/categories/${c}/matrix`, { language: "ko", limit: 15 }).catch(() => null);
    const citations = await get(`/categories/${c}/citations`, { language: "ko", week: rankings.week_start, limit: 50, urls: 0 })
      .catch((e) => (e.code === "WEEK_NOT_MEASURED" ? get(`/categories/${c}/citations`, { language: "ko", limit: 50, urls: 0 }) : null))
      .catch(() => null);
    const questions = await get(`/categories/${c}/questions`, { language: "ko", region_id: o.region, limit: 50 }).catch(() => null);
    const q = (questions?.questions ?? [])
      .filter((x) => x.status !== "retired")
      .sort((a, b) => (b.rank?.score ?? 0) - (a.rank?.score ?? 0) || (b.weeks_measured ?? 0) - (a.weeks_measured ?? 0))[0];
    const results = q
      ? await get(`/questions/${encodeURIComponent(q.slug)}/results`, { language: "ko", region_id: o.region, week: rankings.week_start })
          .catch((e) => (e.code === "WEEK_NOT_MEASURED" ? get(`/questions/${encodeURIComponent(q.slug)}/results`, { language: "ko", region_id: o.region }) : null))
          .catch(() => null)
      : null;
    // 답변 원문은 판정에 쓰지 않으므로 저장하지 않습니다(용량·재배포 범위 최소화).
    if (results?.responses) for (const r of results.responses) delete r.response_text;
    bundles[`${o.category}|${o.region}`] = { rankings, matrix, citations, regionalQuestions: questions, regionalResults: results };
    console.log(`✓ ${o.category} @ ${o.region}`);
  }
}

const done = (runs.runs ?? []).filter((r) => r.status === "completed").map((r) => r.week_start).sort();
const snapshot = {
  kind: "verified",
  generated_at: new Date().toISOString(),
  week_start: done.at(-1) ?? week,
  note: "GenRank API 응답을 그대로 저장한 스냅샷입니다. 출처: GenRank.com",
  catalog: { categories: cats.categories, regions: regs.regions },
  presets,
  bundles,
};
writeFileSync("data/snapshot.json", JSON.stringify(snapshot));
console.log(`저장: data/snapshot.json (측정 주 ${snapshot.week_start}, 조합 ${Object.keys(bundles).length}개, 호출 ${calls}건)`);
