import type { VerdictResult } from "@/lib/genrank/gateway";
import { GRADE_TEXT, type Verdict } from "@/lib/score";
import { LETTERS } from "@/lib/share";
import { iGa } from "@/lib/josa";

const GRADE_STYLE: Record<Verdict["grade"], string> = {
  확실: "bg-emerald-600 text-white",
  있음: "bg-blue-600 text-white",
  애매: "bg-amber-500 text-gray-900",
  없음: "bg-gray-300 text-gray-800",
};
const BAR: Record<Verdict["grade"], string> = { 확실: "bg-emerald-500", 있음: "bg-blue-500", 애매: "bg-amber-400", 없음: "bg-gray-300" };
const MIX_COLORS = ["bg-gray-900", "bg-sky-500", "bg-rose-400", "bg-amber-400", "bg-emerald-400"];

const pct = (n: number | null | undefined) => (n == null ? "-" : `${Math.round(n * 100)}%`);

function Arrow({ delta }: { delta: number | null | undefined }) {
  if (delta == null) return <span className="text-violet-700">새로 진입</span>;
  if (delta > 0) return <span className="text-emerald-700">▲{delta}</span>;
  if (delta < 0) return <span className="text-red-600">▼{-delta}</span>;
  return <span className="text-gray-500">유지</span>;
}

function Row({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-dashed border-gray-300 py-3">
      <p className="mb-1 text-xs font-semibold tracking-wide text-gray-500">
        {n} · {title}
      </p>
      <div className="text-[15px] leading-relaxed">{children}</div>
    </div>
  );
}

export function ScoreBar({ v }: { v: Verdict }) {
  return (
    <div className="h-3 w-full rounded-full bg-gray-100" aria-hidden>
      <div className={`h-3 rounded-full ${BAR[v.grade]}`} style={{ width: `${Math.max(3, v.score)}%` }} />
    </div>
  );
}

export function OfferReceipt({ r, index, isWinner }: { r: VerdictResult; index: number; isWinner: boolean }) {
  const v = r.verdict;
  const letter = LETTERS[index];
  if (!v) {
    return (
      <article className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-200">
        <h3 className="text-lg font-bold">{letter} · 자료 없음</h3>
        <p className="mt-2 text-sm text-gray-600">이 업종·동네 조합은 이번 주 자료를 받지 못했어요. 다른 동네나 업종으로 바꿔 보세요.</p>
      </article>
    );
  }
  const maxBlog = Math.max(0.01, ...v.surfaces.map((s) => s.blogShare ?? 0));
  return (
    <article className={`receipt-edge rounded-t-2xl bg-white px-5 pb-7 pt-5 shadow-sm ring-1 ${isWinner ? "ring-2 ring-gray-900" : "ring-gray-200"}`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-500">
            제안 {letter}
            {isWinner ? <span className="ml-2 rounded bg-yellow-300 px-1.5 py-0.5 text-xs font-bold text-gray-900">이번 주 1순위</span> : null}
          </p>
          <h3 className="mt-0.5 text-xl font-bold leading-snug">
            {v.categoryName} · {v.regionName}
          </h3>
          {v.brand ? <p className="mt-0.5 text-sm text-gray-600">가게: {v.brand.found ? v.brand.name : `${v.brand.query} (순위 밖)`}</p> : null}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-4xl font-extrabold tabular-nums leading-none">{v.score}</p>
          <p className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-bold ${GRADE_STYLE[v.grade]}`}>{GRADE_TEXT[v.grade]}</p>
        </div>
      </header>
      <div className="mt-3">
        <ScoreBar v={v} />
      </div>

      <p className="mt-4 rounded-xl bg-yellow-50 px-3 py-2.5 text-[15px] leading-relaxed ring-1 ring-yellow-200">
        <strong>처방 한 줄 </strong>
        {v.tip}
      </p>

      <div className="mt-3">
        <Row n="①" title="인용 출처 · 이번 주 이 업종 AI 답변이 단 출처">
          <p>
            블로그 <strong>{pct(v.blogShare)}</strong> · 출처를 단 답변 <strong>{pct(v.citeRate)}</strong>
          </p>
          {v.sourceMix.length ? (
            <>
              <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full" aria-hidden>
                {v.sourceMix.map((m, i) => (
                  <div key={m.bucket} className={MIX_COLORS[i % MIX_COLORS.length]} style={{ width: `${m.share * 100}%` }} />
                ))}
              </div>
              <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600">
                {v.sourceMix.map((m, i) => (
                  <li key={m.bucket} className="flex items-center gap-1">
                    <span className={`inline-block h-2 w-2 rounded-full ${MIX_COLORS[i % MIX_COLORS.length]}`} />
                    {m.label} {pct(m.share)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-gray-500">이번 주 인용 출처 집계가 없어요.</p>
          )}
        </Row>

        <Row n="②" title="AI 서비스별 차이 · 블로그를 인용하는 비중">
          {v.surfaces.some((s) => s.blogShare != null) ? (
            <ul className="space-y-1.5">
              {[...v.surfaces]
                .filter((s) => s.blogShare != null)
                .sort((a, b) => (b.blogShare ?? 0) - (a.blogShare ?? 0))
                .map((s) => (
                  <li key={s.modelId} className="grid grid-cols-[6.5rem_1fr_2.75rem] items-center gap-2 text-sm">
                    <span className="truncate">{s.name}</span>
                    <span className="h-2.5 rounded-full bg-gray-100">
                      <span className="block h-2.5 rounded-full bg-sky-500" style={{ width: `${((s.blogShare ?? 0) / maxBlog) * 100}%` }} />
                    </span>
                    <span className="text-right tabular-nums">{pct(s.blogShare)}</span>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">AI별 인용 집계가 없어요.</p>
          )}
          {v.engineSpread ? (
            <p className="mt-1.5 text-sm text-gray-700">
              엔진 편차 <strong>{v.engineSpread.gapPt}%p</strong>: {iGa(v.engineSpread.top.name)} 가장 많이, {iGa(v.engineSpread.bottom.name)} 가장 적게 블로그를 인용해요.
            </p>
          ) : null}
          {v.surfaces.some((s) => s.brandMentionRate != null) ? (
            <p className="mt-1.5 text-sm text-gray-700">
              이 가게를 답에 넣은 비율:{" "}
              {[...v.surfaces]
                .filter((s) => s.brandMentionRate != null)
                .sort((a, b) => (b.brandMentionRate ?? 0) - (a.brandMentionRate ?? 0))
                .slice(0, 3)
                .map((s) => `${s.name} ${pct(s.brandMentionRate)}`)
                .join(" · ")}
            </p>
          ) : null}
        </Row>

        <Row n="③" title="순위 변화 · 지난주 대비 AI 추천 자리">
          <p>
            TOP{v.churn.of} 중 <strong>{v.churn.moved}곳</strong>이 2계단 이상 움직이거나 새로 들어왔어요(자리 유동성 {pct(v.churn.rate)}).
          </p>
          {v.brand?.found ? (
            <p className="mt-1 text-sm">
              {v.brand.name}: {v.brand.rank}위 <Arrow delta={v.brand.delta} />
              {v.brand.delta != null && v.brand.delta > 0 ? " · 역전 신호" : ""}
            </p>
          ) : null}
        </Row>

        <Row n="④" title="지역 · 동네 이름이 들어간 질문">
          {v.regional.measured ? (
            <>
              {v.regional.questionText ? <p className="text-sm text-gray-600">“{v.regional.questionText}”</p> : null}
              <p className="mt-1">
                블로그 인용 <strong>{pct(v.regional.blogShare)}</strong>
                {v.regional.gapPt != null ? (
                  <span className={v.regional.gapPt >= 0 ? "text-emerald-700" : "text-red-600"}>
                    {" "}
                    (전국 대비 {v.regional.gapPt >= 0 ? "+" : ""}
                    {v.regional.gapPt}%p)
                  </span>
                ) : null}
                {v.regional.answers ? <span className="text-sm text-gray-500"> · AI 답변 {v.regional.answers}개</span> : null}
              </p>
              {v.brand && v.regional.brandNamed != null ? (
                <p className="mt-1 text-sm">{v.regional.brandNamed ? "이 동네 질문 답변에 가게 이름이 나왔어요." : "이 동네 질문 답변엔 가게 이름이 아직 없어요. 글이 빈자리를 채울 수 있어요."}</p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-gray-500">이 동네는 이번 주 지역 질문 측정이 없어요. 전국 값으로 대신 계산했어요.</p>
          )}
        </Row>
      </div>

      {v.notes.length || r.partial?.length ? (
        <ul className="mt-2 space-y-0.5 text-xs text-gray-500">
          {r.partial?.length ? <li>일부 자료({r.partial.join(", ")})를 받지 못해 빼고 계산했어요.</li> : null}
          {v.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
