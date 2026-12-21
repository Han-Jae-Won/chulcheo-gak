/**
 * GenRank 측정 주(week_start, 일요일 00:00 KST 시작, YYYY-MM-DD)를 사람이 읽는 표기로 바꿉니다.
 * 주차 번호는 측정 주 다음 날(월요일)의 ISO 주차입니다. 예: 2026-12-20(일) → 2026-W52.
 */

function parseYmd(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isoWeekOf(date: Date): { year: number; week: number } {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7; // 월=1 … 일=7
  d.setUTCDate(d.getUTCDate() + 4 - day); // 그 주의 목요일
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: d.getUTCFullYear(), week };
}

/** "2026-12-20" → "2026-W52" */
export function weekLabel(weekStart: string | null | undefined): string {
  if (!weekStart) return "측정 주 확인 불가";
  const d = parseYmd(weekStart);
  if (!d) return weekStart;
  d.setUTCDate(d.getUTCDate() + 1);
  const { year, week } = isoWeekOf(d);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** "2026-12-20" → "12.20" */
export function shortDate(ymd: string | null | undefined): string {
  const d = ymd ? parseYmd(ymd) : null;
  if (!d) return "";
  return `${d.getUTCMonth() + 1}.${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** 측정 주 다음 일요일(다음 측정일) "YYYY-MM-DD" */
export function nextMeasureDate(weekStart: string | null | undefined): string | null {
  const d = weekStart ? parseYmd(weekStart) : null;
  if (!d) return null;
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}
