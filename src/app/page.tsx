import type { Metadata } from "next";
import App from "@/components/App";
import { gateway } from "@/lib/genrank/server";
import { judge } from "@/lib/judge";
import { buildQuery, parseQuery } from "@/lib/share";
import { SITE_DESC, SITE_TITLE } from "@/lib/site";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const state = parseQuery(await searchParams);
  const q = buildQuery(state);
  const image = `/api/card${q ? `?${q}` : ""}`;
  const title = state.offers.length ? `${state.nick ? `${state.nick}님의 ` : ""}체험단 출처각 대결 — 당신의 선택은?` : SITE_TITLE;
  return {
    title,
    openGraph: { title, description: SITE_DESC, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

export default async function Page({ searchParams }: { searchParams: SP }) {
  const state = parseQuery(await searchParams);
  const [catalog, initialData] = await Promise.all([gateway.getCatalog(), state.offers.length ? judge(state.offers) : Promise.resolve(null)]);
  return <App catalog={catalog} initialOffers={state.offers} initialData={initialData} sharedGuess={state.guess} sharedNick={state.nick} />;
}
