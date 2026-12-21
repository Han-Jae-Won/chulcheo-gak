import type { DataStatus, FallbackReason } from "@/lib/genrank/gateway";
import { shortDate, weekLabel } from "@/lib/week";

const REASON: Record<FallbackReason, string> = {
  no_key: "서버에 GenRank API 키가 설정되지 않았어요",
  guard: "호출 한도 보호 장치가 실시간 호출을 잠시 멈췄어요",
  timeout: "GenRank 응답이 늦어요",
  http: "GenRank가 오류를 돌려줬어요",
  network: "GenRank에 연결하지 못했어요",
  unknown: "실시간 자료를 받지 못했어요",
};

export function StatusBanner({ status, reason, weekStart }: { status: DataStatus | "mixed" | "unavailable"; reason?: FallbackReason; weekStart: string | null }) {
  const week = `${weekLabel(weekStart)}${weekStart ? ` · ${shortDate(weekStart)} 측정` : ""}`;
  if (status === "live") {
    return (
      <p role="status" className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-sm text-emerald-800 ring-1 ring-emerald-200">
        <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-500" />
        GenRank API 실시간 · 측정 주 {week}
      </p>
    );
  }
  if (status === "snapshot" || status === "mixed") {
    return (
      <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
        <strong>저장된 GenRank 스냅샷으로 보여 드려요.</strong> {reason ? `${REASON[reason]}. ` : ""}
        측정 주 {week} 자료라 실시간 값과 다를 수 있어요.
      </p>
    );
  }
  if (status === "demo") {
    return (
      <p role="status" className="rounded-xl bg-orange-50 px-4 py-3 text-sm leading-relaxed text-orange-900 ring-1 ring-orange-300">
        <strong>데모 데이터(가상)로 동작 중이에요.</strong> {reason ? `${REASON[reason]}. ` : ""}
        가게 이름과 숫자는 실제 GenRank 측정값이 아니고, 화면 흐름을 보여 주는 예시예요. 서버에 키를 넣으면 실제 데이터로 바뀌어요.
      </p>
    );
  }
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-200">
      지금은 GenRank 자료를 불러오지 못했어요. {reason ? `${REASON[reason]}.` : ""} 잠시 뒤 다시 시도하거나 예시 조합으로 먼저 보세요.
    </p>
  );
}

export function SourceStamp({ weekStart, className = "" }: { weekStart: string | null; className?: string }) {
  return (
    <p className={`text-xs text-gray-600 ${className}`}>
      측정 주: <strong>{weekLabel(weekStart)}</strong>
      {weekStart ? ` (${shortDate(weekStart)} 측정)` : ""} · 출처:{" "}
      <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">
        GenRank.com
      </a>
    </p>
  );
}
