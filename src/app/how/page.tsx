import type { Metadata } from "next";
import { BLOG_FULL, CHURN_FULL, W } from "@/lib/score";

export const metadata: Metadata = {
  title: "출처각 계산 방법 — GenRank 데이터 4축을 엮는 법",
  description: "출처각 점수가 GenRank API의 인용 출처, AI 서비스별 차이, 순위 변화, 지역 질문 데이터를 어떻게 엮는지 설명합니다.",
  alternates: { canonical: "/how" },
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function How() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-[15px] leading-relaxed sm:px-6">
      <a href="/" className="inline-flex min-h-11 items-center text-sm underline underline-offset-2">
        ← 출처각으로 돌아가기
      </a>
      <h1 className="mt-4 text-2xl font-extrabold">출처각은 이렇게 계산해요</h1>
      <p className="mt-3">
        모든 숫자는 <a className="font-semibold underline" href="https://www.genrank.com/data/api" target="_blank" rel="noopener">GenRank API v2</a>가 돌려준 같은 측정 주의 응답에서 나와요. 출처: GenRank.com
      </p>
      <ol className="mt-5 list-decimal space-y-3 pl-5">
        <li>
          <strong>인용 출처</strong> (<code>/categories/&#123;업종&#125;/citations</code>): AI 답변이 단 출처 도메인을 블로그·지도/리뷰·유튜브·뉴스·커뮤니티 등으로 나눠 <em>블로그 인용 비중 B</em>와 <em>출처를 단 답변 비율 S</em>를 구해요.
        </li>
        <li>
          <strong>AI 서비스별 차이</strong> (<code>citations.by_model</code>, <code>/matrix</code>): AI마다 블로그 비중을 따로 내고, 가장 높은 AI와 낮은 AI의 차이를 <em>엔진 편차</em>로 보여 줘요. 가게 이름을 넣으면 AI별 언급률도 봐요.
        </li>
        <li>
          <strong>순위 변화</strong> (<code>/rankings</code>의 <code>previous_rank</code>): TOP10 중 2계단 이상 움직이거나 새로 들어온 곳의 비율이 <em>자리 유동성 V</em>예요. 자리가 자주 바뀌는 업종일수록 새 글이 들어갈 틈이 커요. 가게가 올라왔다면 <em>역전 신호</em>를 켜요.
        </li>
        <li>
          <strong>지역</strong> (<code>/questions?region_id</code> → <code>/questions/&#123;slug&#125;/results</code>): 그 동네 이름이 들어간 질문의 AI 답변 인용을 따로 세서 <em>동네 블로그 비중 Br</em>과 <em>전국 대비 지역 편차</em>를 내요.
        </li>
      </ol>
      <div className="mt-6 rounded-xl bg-white p-4 ring-1 ring-gray-200">
        <p className="font-semibold">출처각 점수(0~100)</p>
        <p className="mt-2 font-mono text-sm">
          100 × ( {W.blog}·min(1, B/{BLOG_FULL}) + {W.cite}·S + {W.churn}·min(1, V/{CHURN_FULL}) + {W.regional}·min(1, Br/{BLOG_FULL}) + {W.momentum}·M )
        </p>
        <p className="mt-2 text-sm text-gray-600">
          가중치: 블로그 비중 {pct(W.blog)}, 출처 표기율 {pct(W.cite)}, 자리 유동성 {pct(W.churn)}, 동네 블로그 비중 {pct(W.regional)}, 가게 모멘텀 {pct(W.momentum)}. M은 가게 순위가 오르면 1, 새로 들어오면 0.8, 그대로면 0.6, 내려가면 0.3, 가게를 안 넣었거나 순위에 없으면 0.5예요. 동네 측정이 없으면 Br 대신 전국 B를 쓰고 화면에 알려요.
        </p>
      </div>
      <p className="mt-6 text-sm text-gray-600">
        이 점수는 AI 답변이 블로그를 출처로 쓰는 정도를 비교하는 판단 보조 지표예요. 가게의 맛·품질·판매 순위를 뜻하지 않고, 글이 인용된다는 보장도 아니에요. 측정 방법은{" "}
        <a className="underline" href="https://www.genrank.com/methodology" target="_blank" rel="noopener">GenRank 방법론</a>을 따라요.
      </p>
    </main>
  );
}
