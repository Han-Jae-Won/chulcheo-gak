import { NextResponse, type NextRequest } from "next/server";
import { judge } from "@/lib/judge";
import { parseQuery } from "@/lib/share";
import { apiLimiter, clientIdFrom } from "@/lib/clientId";

export const runtime = "nodejs";

/** GET /api/judge?o=업종키~지역ID~가게이름 (최대 3개) */
export async function GET(req: NextRequest) {
  if (!apiLimiter.allow(clientIdFrom(req.headers))) {
    return NextResponse.json({ error: "요청이 너무 잦아요. 1분 뒤 다시 시도해 주세요.", code: "CLIENT_RATE_LIMITED" }, { status: 429, headers: { "Retry-After": "60" } });
  }
  const { offers } = parseQuery(req.nextUrl.searchParams);
  if (!offers.length) {
    return NextResponse.json({ error: "판정할 제안이 없어요.", code: "NO_OFFERS" }, { status: 400 });
  }
  const data = await judge(offers);
  // 같은 조합은 CDN에서 10분간 다시 계산하지 않습니다(주간 데이터).
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
  });
}
