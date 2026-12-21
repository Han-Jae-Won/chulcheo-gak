import { NextResponse } from "next/server";
import { gateway } from "@/lib/genrank/server";

export const runtime = "nodejs";

export async function GET() {
  const catalog = await gateway.getCatalog();
  return NextResponse.json(catalog, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=43200" } });
}
