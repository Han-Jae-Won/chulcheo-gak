"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Catalog } from "@/lib/genrank/gateway";
import type { JudgeResponse } from "@/lib/judge";
import type { OfferInput } from "@/lib/score";
import { GRADE_TEXT } from "@/lib/score";
import { LETTERS, MAX_OFFERS, buildQuery, sanitizeBrand } from "@/lib/share";
import { nextMeasureDate, shortDate, weekLabel } from "@/lib/week";
import { OfferReceipt, ScoreBar } from "./Receipt";
import { eulReul } from "@/lib/josa";
import { SourceStamp, StatusBanner } from "./StatusBanner";

type Phase = "start" | "build" | "loading" | "blind" | "reveal" | "error";

interface HistoryItem {
  key: string;
  week: string | null;
  at: string;
  scores: (number | null)[];
  labels: string[];
}

const HISTORY_KEY = "chulcheo-gak:history:v1";
const TIMEOUT_MS = 15000;

function offersKey(offers: OfferInput[]) {
  return buildQuery({ offers, guess: null });
}

function readHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr = raw ? (JSON.parse(raw) as HistoryItem[]) : [];
    return Array.isArray(arr) ? arr.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function writeHistory(items: HistoryItem[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    /* 저장 불가(사생활 모드 등) — 무시 */
  }
}

const btn = "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[15px] font-semibold transition active:scale-[0.98] disabled:opacity-50";
const btnPrimary = `${btn} bg-gray-900 text-white hover:bg-gray-800`;
const btnGhost = `${btn} bg-white text-gray-900 ring-1 ring-gray-300 hover:bg-gray-50`;

export default function App({
  catalog,
  initialOffers,
  initialData,
  sharedGuess,
  sharedNick,
}: {
  catalog: Catalog;
  initialOffers: OfferInput[];
  initialData: JudgeResponse | null;
  sharedGuess: number | null;
  sharedNick?: string;
}) {
  const fromShare = initialOffers.length > 0;
  const initialOk = initialData ? initialData.results.filter((r) => r.verdict).length : 0;
  const [phase, setPhase] = useState<Phase>(initialData ? (initialOk >= 2 ? "blind" : initialOk === 1 ? "reveal" : "error") : fromShare ? "loading" : "start");
  const [offers, setOffers] = useState<OfferInput[]>(initialOffers.length ? initialOffers : []);
  const [data, setData] = useState<JudgeResponse | null>(initialData);
  const [guess, setGuess] = useState<number | null>(null);
  const [nick, setNick] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialData && !initialOk ? "이 링크의 업종·동네 조합은 이번 주 자료가 없어요. 아래 예시 조합이나 내 제안으로 판정해 보세요." : null);
  const resultRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => setHistory(readHistory()), []);

  const regionById = useMemo(() => new Map(catalog.regions.map((r) => [r.id, r])), [catalog.regions]);
  const catName = useMemo(() => new Map(catalog.categories.map((c) => [c.key, c.name])), [catalog.categories]);
  const labelOf = useCallback((o: OfferInput) => `${catName.get(o.category) ?? o.category} · ${regionById.get(o.region)?.name ?? o.region}`, [catName, regionById]);

  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 2200);
  };

  const run = useCallback(
    async (list: OfferInput[]) => {
      const clean = list.filter((o) => o.category && o.region).slice(0, MAX_OFFERS);
      if (!clean.length) return;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      setOffers(clean);
      setGuess(null);
      setPhase("loading");
      setErrorMsg(null);
      const q = offersKey(clean);
      window.history.replaceState(null, "", `?${q}`);
      try {
        const res = await fetch(`/api/judge?${q}`, { signal: ctrl.signal });
        if (res.status === 429) throw new Error("요청이 잠시 몰렸어요. 1분 뒤 다시 눌러 주세요.");
        if (!res.ok) throw new Error("판정 서버가 응답하지 않았어요.");
        const json = (await res.json()) as JudgeResponse;
        setData(json);
        const okCount = json.results.filter((r) => r.verdict).length;
        if (!okCount) {
          setRetryable(false);
          setErrorMsg("이 조합은 이번 주 자료가 없어요. 다른 동네나 업종으로 바꿔 보세요.");
          setPhase("error");
          return;
        }
        setPhase(okCount >= 2 ? "blind" : "reveal");
      } catch (e) {
        const aborted = e instanceof Error && e.name === "AbortError";
        setRetryable(true);
        setErrorMsg(aborted ? "응답이 15초 넘게 늦어지고 있어요. 다시 시도하거나 예시 조합으로 먼저 보세요." : e instanceof Error ? e.message : "알 수 없는 오류가 났어요.");
        setPhase("error");
      } finally {
        window.clearTimeout(timer);
      }
    },
    [],
  );

  useEffect(() => {
    if (fromShare && !initialData) void run(initialOffers);
    // 최초 1회만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 결과가 나오면 기록 저장(다음 주 재방문 비교용)
  useEffect(() => {
    if (phase !== "reveal" || !data || !data.results.some((r) => r.verdict)) return;
    const key = offersKey(offers);
    const item: HistoryItem = {
      key,
      week: data.weekStart,
      at: new Date().toISOString(),
      scores: data.results.map((r) => r.verdict?.score ?? null),
      labels: offers.map(labelOf),
    };
    const prev = readHistory().filter((h) => !(h.key === key && h.week === item.week));
    const next = [item, ...prev];
    writeHistory(next);
    setHistory(next);
    resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [phase, data, offers, labelOf]);

  const previousForSame = useMemo(() => {
    if (!data) return null;
    const key = offersKey(offers);
    return history.find((h) => h.key === key && h.week && data.weekStart && h.week < data.weekStart) ?? null;
  }, [history, data, offers]);

  const winner = data?.winner ?? null;
  const week = data?.weekStart ?? catalog.weekStart;
  const next = nextMeasureDate(week);

  const shareUrl = (withGuess: boolean) => {
    const q = buildQuery({ offers, guess: withGuess ? guess : null, nick: withGuess ? nick || undefined : undefined });
    return `${window.location.origin}/?${q}`;
  };

  const shareText = () => {
    const w = winner != null ? data?.results[winner]?.verdict : null;
    const mine = guess != null ? `나는 ${LETTERS[guess]} 찍었는데 ${guess === winner ? "적중" : "빗나감"}.` : "";
    return `[출처각] 이번 주 체험단 ${offers.length}건 중 AI 답변의 출처가 될 각은 ${winner != null ? LETTERS[winner] : "-"}${w ? `(${w.categoryName}·${w.regionName}) ${w.score}점` : ""}. ${mine} 너도 맞혀 봐!\n측정 주 ${weekLabel(week)} · 출처: GenRank.com`;
  };

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      flash(done);
    } catch {
      window.prompt("복사해서 쓰세요", text);
    }
  }

  async function nativeShare() {
    const url = shareUrl(true);
    if (navigator.share) {
      try {
        await navigator.share({ title: "출처각 판정 영수증", text: shareText(), url });
        return;
      } catch {
        /* 취소 */
      }
    }
    await copy(`${shareText()}\n${url}`, "공유 문구와 링크를 복사했어요");
  }

  // ---------- 화면 ----------
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
      <header>
        <div className="flex items-center justify-between gap-3">
          <a href="/" className="inline-flex min-h-11 items-center gap-2" aria-label="출처각 처음으로">
            <span className="rounded-lg bg-gray-900 px-2.5 py-1 text-lg font-extrabold text-yellow-300">출처각</span>
            <span className="hidden text-sm text-gray-500 sm:inline">체험단 AI 출처각 판정소</span>
          </a>
          <a href="/how" className="inline-flex min-h-11 items-center px-2 text-sm text-gray-600 underline underline-offset-2">
            계산 방법
          </a>
        </div>
        <h1 className="mt-6 text-[26px] font-extrabold leading-tight sm:text-4xl">
          체험단 신청 전에,
          <br />
          <span className="bg-yellow-200 px-1">어느 가게 글이 AI 답변의 출처가 될지</span> 재 보세요
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-gray-700 sm:text-base">
          이번 주 받은 협찬 제안 2~3개를 넣으면, AI가 그 업종·동네 질문에 답할 때 <strong>블로그를 얼마나 출처로 쓰는지</strong> GenRank.com 측정값으로 비교해 판정 영수증을 드려요.
        </p>
        <div className="mt-4">
          <StatusBanner status={data && data.status !== "unavailable" ? data.status : catalog.status} reason={data?.catalog.reason ?? catalog.reason} weekStart={week} />
        </div>
      </header>

      {sharedNick && phase !== "reveal" ? (
        <p className="mt-5 rounded-xl bg-violet-50 px-4 py-3 text-[15px] text-violet-900 ring-1 ring-violet-200">
          <strong>{sharedNick}</strong>님이 {sharedGuess != null ? `${eulReul(LETTERS[sharedGuess] ?? "")} 골랐어요` : "판정을 보냈어요"}. 당신은 어디를 고르겠어요?
        </p>
      ) : null}

      {phase === "error" && errorMsg ? (
        <div role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-[15px] text-red-900 ring-1 ring-red-200">
          <p>{errorMsg}</p>
          {retryable ? (
            <button type="button" className={`${btnPrimary} mt-3`} onClick={() => run(offers)}>
              다시 시도
            </button>
          ) : null}
        </div>
      ) : null}

      {/* 시작: 원클릭 프리셋 */}
      {phase === "start" || phase === "build" || phase === "error" ? (
        <section className="mt-6" aria-labelledby="preset-h">
          <h2 id="preset-h" className="text-lg font-bold">
            한 번 눌러 바로 보기
          </h2>
          <div className="mt-3 grid gap-2.5">
            {catalog.presets.map((p) => (
              <button key={p.title} type="button" className={`${btnGhost} min-h-14 !justify-between text-left`} onClick={() => run(p.offers)}>
                <span className="py-2">{p.title}</span>
                <span aria-hidden className="ml-3 text-gray-400">→</span>
              </button>
            ))}
            {!catalog.presets.length ? <p className="text-sm text-gray-500">예시 조합을 만들 자료가 없어요. 아래에서 직접 골라 주세요.</p> : null}
          </div>
        </section>
      ) : null}

      {phase === "start" || phase === "build" || phase === "error" ? (
        <OfferBuilder catalog={catalog} initial={offers} onSubmit={run} expanded={phase === "build"} onExpand={() => setPhase("build")} />
      ) : null}

      {phase === "loading" ? <LoadingCards n={Math.max(2, offers.length)} /> : null}

      {/* 블라인드 대결 */}
      {phase === "blind" && data ? (
        <section className="mt-8" aria-labelledby="blind-h">
          <h2 id="blind-h" className="text-xl font-bold">
            먼저 맞혀 보세요: AI 출처각이 가장 큰 제안은?
          </h2>
          <p className="mt-1 text-sm text-gray-600">카드를 누르면 판정이 열려요.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {data.results.map((r, i) => (
              <button
                key={i}
                type="button"
                disabled={!r.verdict}
                onClick={() => {
                  setGuess(i);
                  setPhase("reveal");
                }}
                className="group flex min-h-32 flex-col items-start justify-between rounded-2xl bg-gray-900 p-4 text-left text-white shadow-md transition hover:-translate-y-0.5 disabled:opacity-40"
              >
                <span className="text-3xl font-extrabold text-yellow-300">{LETTERS[i]}</span>
                <span className="mt-3 text-[15px] font-semibold leading-snug">{offers[i] ? labelOf(offers[i]) : ""}</span>
                {offers[i]?.brand ? <span className="text-sm text-gray-300">{offers[i].brand}</span> : null}
                <span className="mt-2 text-sm text-yellow-200 group-hover:underline">이거다 →</span>
              </button>
            ))}
          </div>
          <button type="button" className={`${btnGhost} mt-3 w-full sm:w-auto`} onClick={() => setPhase("reveal")}>
            맞히기 건너뛰고 결과 보기
          </button>
        </section>
      ) : null}

      {/* 결과 */}
      {phase === "reveal" && data ? (
        <section ref={resultRef} className="mt-8 scroll-mt-4" aria-labelledby="result-h">
          <div className="rounded-2xl bg-gray-900 p-5 text-white">
            <p className="text-sm text-gray-300">이번 주 판정</p>
            <h2 id="result-h" className="mt-1 text-2xl font-extrabold leading-snug">
              {winner != null && data.results[winner]?.verdict ? (
                <>
                  <span className="text-yellow-300">{LETTERS[winner]}</span> {data.results[winner]!.verdict!.categoryName} · {data.results[winner]!.verdict!.regionName} 신청 각!
                </>
              ) : (
                "판정할 자료가 부족해요"
              )}
            </h2>
            {guess != null && winner != null ? (
              <p className="mt-2 text-[15px] text-gray-200">{guess === winner ? "맞혔어요! 감이 좋으시네요." : `${eulReul(LETTERS[guess] ?? "")} 고르셨는데, 데이터는 ${eulReul(LETTERS[winner] ?? "")} 가리켜요.`}</p>
            ) : null}
            {sharedNick && sharedGuess != null && winner != null ? (
              <p className="mt-1 text-sm text-violet-200">
                {sharedNick}님은 {LETTERS[sharedGuess]} 선택 · {sharedGuess === winner ? "적중" : "빗나감"}
              </p>
            ) : null}
            <ul className="mt-4 space-y-2.5">
              {data.results.map((r, i) =>
                r.verdict ? (
                  <li key={i} className="grid grid-cols-[1.5rem_1fr_2.5rem] items-center gap-2 text-sm">
                    <span className="font-bold text-yellow-300">{LETTERS[i]}</span>
                    <span className="min-w-0">
                      <span className="block truncate">{r.verdict.categoryName} · {r.verdict.regionName}</span>
                      <span className="mt-1 block">
                        <ScoreBar v={r.verdict} />
                      </span>
                    </span>
                    <span className="text-right text-lg font-bold tabular-nums">{r.verdict.score}</span>
                  </li>
                ) : (
                  <li key={i} className="text-sm text-gray-400">
                    {LETTERS[i]} 자료 없음
                  </li>
                ),
              )}
            </ul>
            <SourceStamp weekStart={week} className="mt-4 !text-gray-300 [&_a]:text-white" />
          </div>

          {previousForSame ? (
            <div className="mt-4 rounded-xl bg-blue-50 p-4 text-[15px] text-blue-950 ring-1 ring-blue-200">
              <p className="font-semibold">지난 판정({weekLabel(previousForSame.week)}) 대비</p>
              <ul className="mt-1 space-y-0.5 text-sm">
                {data.results.map((r, i) => {
                  const before = previousForSame.scores[i];
                  const now = r.verdict?.score;
                  if (before == null || now == null) return null;
                  const d = now - before;
                  return (
                    <li key={i}>
                      {LETTERS[i]} {before} → {now} ({d >= 0 ? "+" : ""}
                      {d})
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {/* 공유 */}
          <div className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-gray-200">
            <h3 className="font-bold">친구 블로거에게 맞혀 보라고 보내기</h3>
            <p className="mt-1 text-sm text-gray-600">링크를 연 사람은 결과를 가린 채 먼저 고르고, 이어서 자기 제안으로도 판정해 볼 수 있어요.</p>
            <label className="mt-3 block text-sm font-medium" htmlFor="nick">
              내 닉네임(선택, 링크에 표시)
            </label>
            <input
              id="nick"
              value={nick}
              maxLength={12}
              onChange={(e) => setNick(sanitizeBrand(e.target.value) ?? "")}
              placeholder="예: 마포먹보"
              className="mt-1 h-12 w-full rounded-xl border border-gray-300 px-3 text-base"
            />
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button type="button" className={btnPrimary} onClick={nativeShare}>
                공유하기
              </button>
              <button type="button" className={btnGhost} onClick={() => copy(shareUrl(true), "결과 가린 도전 링크를 복사했어요")}>
                도전 링크 복사
              </button>
              <a className={btnGhost} href={`/api/card?${buildQuery({ offers, guess, nick: nick || undefined })}`} download="chulcheo-gak.png" target="_blank" rel="noopener">
                카드 이미지 저장
              </a>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {data.results.map((r, i) => (
              <div key={i} className="flip-in" style={{ animationDelay: `${i * 90}ms` }}>
                <OfferReceipt r={r} index={i} isWinner={i === winner} />
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-gray-200">
            <h3 className="font-bold">다음 주에 다시 열어 보세요</h3>
            <p className="mt-1 text-[15px] text-gray-700">
              GenRank는 매주 일요일 다시 측정해요. {next ? <strong>{shortDate(next)}(일) 측정분</strong> : "다음 측정분"}이 올라오면, 이 기기에서 같은 조합을 열 때 점수가 얼마나 움직였는지 보여 드려요. 새 체험단 모집이 올라오는 날 다시 비교해 보세요.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  setPhase("build");
                  setGuess(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                내 제안으로 판정하기
              </button>
              <button type="button" className={btnGhost} onClick={() => copy(`${window.location.origin}/?${offersKey(offers)}`, "이 조합 링크를 복사했어요. 다음 주에 열어 보세요")}>
                이 조합 링크 저장
              </button>
            </div>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-gray-500">
            출처각 점수는 GenRank.com이 측정한 AI 답변의 인용·언급 데이터를 엮은 판단 보조 지표예요. 가게의 맛·품질·판매 순위를 뜻하지 않고, 글이 실제로 인용된다는 보장도 아니에요.
          </p>
        </section>
      ) : null}

      {history.length && phase !== "reveal" ? (
        <section className="mt-8" aria-labelledby="hist-h">
          <h2 id="hist-h" className="text-base font-bold">
            최근 판정
          </h2>
          <ul className="mt-2 space-y-2">
            {history.slice(0, 4).map((h) => {
              const isNew = h.week && catalog.weekStart && h.week < catalog.weekStart;
              return (
                <li key={`${h.key}-${h.week}`}>
                  <a href={`/?${h.key}`} className="flex min-h-12 items-center justify-between rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-gray-200">
                    <span className="min-w-0 truncate">{h.labels.join(" vs ")}</span>
                    <span className="ml-2 shrink-0 text-xs text-gray-500">{isNew ? <strong className="text-blue-700">새 측정</strong> : weekLabel(h.week)}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <footer className="mt-12 border-t border-gray-200 pt-4 text-xs leading-relaxed text-gray-500">
        <SourceStamp weekStart={week} />
        <p className="mt-1">
          데이터: GenRank API v2(인용 출처·AI별 언급·순위 변화·지역 질문). 등급: {Object.values(GRADE_TEXT).join(" / ")}.
        </p>
      </footer>

      {toast ? (
        <div role="status" className="fixed inset-x-4 bottom-5 z-50 mx-auto max-w-sm rounded-xl bg-gray-900 px-4 py-3 text-center text-sm text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </main>
  );
}

function LoadingCards({ n }: { n: number }) {
  return (
    <section className="mt-8" aria-busy="true" aria-live="polite">
      <p className="text-[15px] font-semibold">GenRank 측정값을 모으는 중이에요…</p>
      <p className="mt-1 text-sm text-gray-500">인용 출처 · AI별 차이 · 순위 변화 · 동네 질문을 차례로 엮고 있어요.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {Array.from({ length: n }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-gray-200" />
        ))}
      </div>
    </section>
  );
}

function OfferBuilder({ catalog, initial, onSubmit, expanded, onExpand }: { catalog: Catalog; initial: OfferInput[]; onSubmit: (o: OfferInput[]) => void; expanded: boolean; onExpand: () => void }) {
  const richest = [...catalog.regions].sort((a, b) => b.categories.length - a.categories.length)[0];
  const blank = (i: number): OfferInput => ({ region: richest?.id ?? "", category: richest?.categories[i % (richest?.categories.length || 1)] ?? "", brand: "" });
  const [rows, setRows] = useState<OfferInput[]>(() => (initial.length ? initial : [blank(0), blank(1)]));
  const catName = useMemo(() => new Map(catalog.categories.map((c) => [c.key, c.name])), [catalog.categories]);

  if (!catalog.regions.length) {
    return (
      <section className="mt-8 rounded-xl bg-white p-4 ring-1 ring-gray-200">
        <h2 className="text-lg font-bold">직접 넣기</h2>
        <p className="mt-1 text-sm text-gray-600">지금은 고를 수 있는 동네·업종 목록이 비어 있어요. 위 예시 조합을 먼저 써 보세요.</p>
      </section>
    );
  }

  if (!expanded) {
    return (
      <section className="mt-6">
        <button type="button" className={`${btnPrimary} w-full`} onClick={onExpand}>
          내 체험단 제안 직접 넣기
        </button>
      </section>
    );
  }

  const update = (i: number, patch: Partial<OfferInput>) =>
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        if (patch.region) {
          const cats = catalog.regions.find((x) => x.id === patch.region)?.categories ?? [];
          if (!cats.includes(next.category)) next.category = cats[0] ?? "";
        }
        return next;
      }),
    );

  return (
    <section className="mt-8 rounded-2xl bg-white p-4 ring-1 ring-gray-200 sm:p-5" aria-labelledby="build-h">
      <h2 id="build-h" className="text-lg font-bold">
        이번 주 받은 제안 넣기
      </h2>
      <p className="mt-1 text-sm text-gray-600">동네와 업종만 골라도 돼요. 가게 이름을 넣으면 그 가게의 순위 변화도 함께 봐요.</p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(rows.map((r) => ({ ...r, brand: sanitizeBrand(r.brand) })));
        }}
      >
        {rows.map((r, i) => {
          const cats = catalog.regions.find((x) => x.id === r.region)?.categories ?? [];
          return (
            <fieldset key={i} className="rounded-xl bg-gray-50 p-3 ring-1 ring-gray-200">
              <legend className="px-1 text-sm font-bold">제안 {LETTERS[i]}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="text-sm">
                  <span className="mb-1 block text-gray-600">동네</span>
                  <select className="h-12 w-full rounded-xl border border-gray-300 bg-white px-3 text-base" value={r.region} onChange={(e) => update(i, { region: e.target.value })}>
                    {catalog.regions.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block text-gray-600">업종</span>
                  <select className="h-12 w-full rounded-xl border border-gray-300 bg-white px-3 text-base" value={r.category} onChange={(e) => update(i, { category: e.target.value })}>
                    {cats.map((c) => (
                      <option key={c} value={c}>
                        {catName.get(c) ?? c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block text-gray-600">가게 이름(선택)</span>
                  <input className="h-12 w-full rounded-xl border border-gray-300 bg-white px-3 text-base" value={r.brand ?? ""} maxLength={30} placeholder="예: 구름카페" onChange={(e) => update(i, { brand: e.target.value })} />
                </label>
              </div>
              {rows.length > 1 ? (
                <button type="button" className="mt-2 min-h-11 text-sm text-gray-500 underline underline-offset-2" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                  제안 {LETTERS[i]} 빼기
                </button>
              ) : null}
            </fieldset>
          );
        })}
        <div className="flex flex-col gap-2 sm:flex-row">
          {rows.length < MAX_OFFERS ? (
            <button type="button" className={btnGhost} onClick={() => setRows((rs) => [...rs, blank(rs.length)])}>
              + 제안 추가
            </button>
          ) : null}
          <button type="submit" className={`${btnPrimary} sm:flex-1`}>
            출처각 판정 받기
          </button>
        </div>
      </form>
    </section>
  );
}
