import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { judge } from "@/lib/judge";
import { LETTERS, parseQuery } from "@/lib/share";
import { GRADE_TEXT } from "@/lib/score";
import { shortDate, weekLabel } from "@/lib/week";
import { apiLimiter, clientIdFrom } from "@/lib/clientId";

export const runtime = "nodejs";

let fonts: Promise<{ regular: Buffer; bold: Buffer }> | null = null;
function loadFonts() {
  fonts ??= (async () => {
    const dir = path.join(process.cwd(), "assets", "fonts");
    const [regular, bold] = await Promise.all([readFile(path.join(dir, "Pretendard-Regular.otf")), readFile(path.join(dir, "Pretendard-Bold.otf"))]);
    return { regular, bold };
  })();
  return fonts;
}

const GRADE_COLOR: Record<string, string> = { 확실: "#0f9d58", 있음: "#2563eb", 애매: "#d97706", 없음: "#9ca3af" };

/** 공유 카드 PNG (1200×630). 점수는 URL이 아니라 서버가 같은 측정 주 데이터로 다시 계산합니다. */
export async function GET(req: NextRequest) {
  if (!apiLimiter.allow(clientIdFrom(req.headers))) return new Response("Too Many Requests", { status: 429 });
  const state = parseQuery(req.nextUrl.searchParams);
  const { regular, bold } = await loadFonts();
  const data = state.offers.length ? await judge(state.offers) : null;
  const rows = data?.results ?? [];
  const w = data?.winner ?? null;
  const winner = w != null ? rows[w]?.verdict : null;
  const isDemo = data?.status === "demo" || data?.catalog.status === "demo";
  const week = data?.weekStart ?? null;
  const guessHit = state.guess != null && w != null ? state.guess === w : null;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#fffdf7", padding: "48px 64px", fontFamily: "Pretendard", color: "#111827" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ display: "flex", background: "#111827", color: "#fde047", fontWeight: 700, fontSize: 30, padding: "6px 14px", borderRadius: 12 }}>출처각</div>
            <div style={{ fontSize: 26, color: "#4b5563" }}>체험단 AI 출처각 판정 영수증</div>
          </div>
          {isDemo ? <div style={{ display: "flex", fontSize: 22, color: "#b45309", border: "2px solid #f59e0b", borderRadius: 10, padding: "4px 12px" }}>데모 데이터(가상)</div> : null}
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
          <div style={{ fontSize: 28, color: "#6b7280" }}>
            {state.nick ? `${state.nick}님의 예상: ${state.guess != null ? LETTERS[state.guess] : "-"}${guessHit == null ? "" : guessHit ? " · 적중!" : " · 빗나감"}` : "이번 주 체험단, AI 답변의 출처가 될 각은?"}
          </div>
          <div style={{ display: "flex", fontSize: 58, fontWeight: 700, marginTop: 8 }}>
            {winner ? `${LETTERS[w!]}  ${winner.categoryName} · ${winner.regionName}` : "판정할 제안을 넣어 보세요"}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 28, flexGrow: 1 }}>
          {rows.map((r, i) => {
            const v = r.verdict;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 18 }}>
                <div style={{ display: "flex", width: 48, height: 48, borderRadius: 24, background: i === w ? "#111827" : "#e5e7eb", color: i === w ? "#fde047" : "#374151", fontSize: 26, fontWeight: 700, alignItems: "center", justifyContent: "center" }}>{LETTERS[i]}</div>
                <div style={{ display: "flex", width: 430, fontSize: 28, whiteSpace: "nowrap", overflow: "hidden" }}>{v ? `${v.categoryName} · ${v.regionName}` : "자료 없음"}</div>
                <div style={{ display: "flex", width: 300, height: 22, background: "#f3f4f6", borderRadius: 11 }}>
                  <div style={{ display: "flex", width: `${v ? v.score : 0}%`, background: v ? GRADE_COLOR[v.grade] : "#e5e7eb", borderRadius: 11 }} />
                </div>
                <div style={{ display: "flex", fontSize: 30, fontWeight: 700, width: 70, justifyContent: "flex-end" }}>{v ? v.score : "-"}</div>
                <div style={{ display: "flex", fontSize: 22, color: "#6b7280", whiteSpace: "nowrap", width: 180 }}>{v ? GRADE_TEXT[v.grade] : ""}</div>
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "2px dashed #d1d5db", paddingTop: 16, fontSize: 24, color: "#374151" }}>
          <div style={{ display: "flex" }}>{`측정 주: ${weekLabel(week)}${week ? ` (${shortDate(week)} 측정)` : ""}`}</div>
          <div style={{ display: "flex", fontWeight: 700 }}>출처: GenRank.com</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Pretendard", data: regular, weight: 400, style: "normal" },
        { name: "Pretendard", data: bold, weight: 700, style: "normal" },
      ],
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    },
  );
}
