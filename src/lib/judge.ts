import "server-only";
import { pickWinner } from "./score";
import type { OfferInput } from "./score";
import { gateway } from "./genrank/server";
import type { Catalog, DataStatus, VerdictResult } from "./genrank/gateway";

export interface JudgeResponse {
  catalog: Pick<Catalog, "status" | "reason" | "weekStart">;
  results: VerdictResult[];
  winner: number | null;
  status: DataStatus | "mixed" | "unavailable";
  weekStart: string | null;
}

/** 여러 제안을 한 번에 판정합니다. 하나라도 실패해도 나머지는 그대로 돌려줍니다. */
export async function judge(offers: OfferInput[]): Promise<JudgeResponse> {
  const catalog = await gateway.getCatalog();
  const results = await Promise.all(offers.map((o) => gateway.getVerdict(o, catalog)));
  const ok = results.filter((r) => r.verdict);
  const verdicts = ok.map((r) => r.verdict!);
  const wi = verdicts.length >= 2 ? pickWinner(verdicts) : verdicts.length === 1 ? 0 : -1;
  const winner = wi >= 0 ? results.indexOf(ok[wi]!) : null;
  const statuses = new Set(ok.map((r) => r.status));
  const status = statuses.size === 0 ? "unavailable" : statuses.size === 1 ? ([...statuses][0] as DataStatus) : "mixed";
  const weeks = verdicts.map((v) => v.weekStart).filter(Boolean).sort();
  return {
    catalog: { status: catalog.status, reason: catalog.reason, weekStart: catalog.weekStart },
    results,
    winner,
    status,
    weekStart: weeks.length ? weeks[weeks.length - 1]! : catalog.weekStart,
  };
}
