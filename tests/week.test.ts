import { describe, expect, it } from "vitest";
import { nextMeasureDate, shortDate, weekLabel } from "@/lib/week";

describe("측정 주 표기", () => {
  it("일요일 시작 주를 ISO 주차로 바꾼다", () => {
    expect(weekLabel("2026-12-20")).toBe("2026-W52");
    expect(weekLabel("2026-12-13")).toBe("2026-W51");
    expect(weekLabel("2026-12-27")).toBe("2026-W53");
    expect(weekLabel("2027-01-03")).toBe("2027-W01");
  });
  it("값이 없거나 이상하면 깨지지 않는다", () => {
    expect(weekLabel(null)).toBe("측정 주 확인 불가");
    expect(weekLabel("not-a-date")).toBe("not-a-date");
    expect(shortDate(undefined)).toBe("");
  });
  it("다음 측정일과 짧은 날짜", () => {
    expect(nextMeasureDate("2026-12-20")).toBe("2026-12-27");
    expect(shortDate("2026-12-20")).toBe("12.20");
  });
});
