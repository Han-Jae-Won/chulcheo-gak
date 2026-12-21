# 출처각 — 체험단 신청 전, AI 답변의 출처가 될 각 재기

네이버 블로그로 맛집·카페·뷰티 체험단을 하는 부업 블로거가 매주 체험단 모집 마감 전 받아 둔 협찬 제안 2~3건 중 어디에 신청할지 고를 때, 어느 가게 글이 AI 답변의 출처로 쓰일 각인지 판단하기 위해 여는 서비스입니다.

**(1) 지금은 이렇게 불편해요.** 체험단 블로거는 원고료·제공 내역·가게 사진만 보고 고르거나, 블로거 카페 후기에 기대 감으로 고릅니다. 그런데 요즘 손님은 "마포구 디저트 카페 추천해 줘"를 ChatGPT·Gemini·네이버 AI 같은 AI 서비스에 먼저 묻고, AI가 답 밑에 어떤 출처를 다는지는 **업종마다, 동네마다, AI마다 다릅니다.** 어떤 업종은 블로그를 자주 인용하고, 어떤 업종은 지도·리뷰 페이지나 유튜브만 인용합니다. 이걸 직접 확인하려면 제안마다 AI 서비스 여러 곳에 동네 질문을 넣고 출처 링크를 하나하나 세야 해서, 사실상 아무도 하지 않습니다.

**(2) 출처각으로 이렇게 나아져요.** 제안을 고르는 데 걸리는 시간이 "AI 여러 곳에 묻고 출처 세기"에서 **버튼 한 번, 약 30초**로 줄어듭니다. GenRank.com이 매주 측정한 4가지 데이터(인용 출처·AI별 차이·순위 변화·동네 질문)를 엮어, 제안마다 **출처각 점수(0~100)와 근거 4줄, 글쓰기 처방 한 줄**을 영수증으로 줍니다. 블로그를 거의 인용하지 않는 업종에 시간을 쓰는 실패가 줄고, 매주 일요일 새 측정이 나오면 같은 조합의 점수 변화를 바로 보여 줘서 **다음 주 모집 때 다시 열 이유**가 생깁니다.

> 출처각 점수는 AI 답변의 인용·언급 데이터를 엮은 판단 보조 지표입니다. 가게의 맛·품질·판매 순위를 뜻하지 않고, 글이 실제로 인용된다는 보장도 아닙니다. 출처: GenRank.com

- 배포 주소: https://chulcheo-gak.vercel.app
- 시연 영상: `(YouTube 주소 입력)`
- 로그인: 없음. 접속 즉시 "한 번 눌러 바로 보기" 버튼으로 끝까지 체험할 수 있습니다.

---

## 3초 안에 이해되는 첫 화면

> **체험단 신청 전에, 어느 가게 글이 AI 답변의 출처가 될지 재 보세요**
> 이번 주 받은 협찬 제안 2~3개를 넣으면, AI가 그 업종·동네 질문에 답할 때 블로그를 얼마나 출처로 쓰는지 GenRank.com 측정값으로 비교해 판정 영수증을 드려요.

흐름: **예시 조합 1클릭(또는 내 제안 입력) → 블라인드 맞히기(A/B/C 중 출처각이 가장 큰 제안은?) → 판정 영수증 → 친구에게 "맞혀 봐" 링크 공유 → 다음 주 점수 변화 비교**

## GenRank API를 어떻게 엮나 (4축 교차)

| 축 | 쓰는 엔드포인트 (GenRank API v2) | 만드는 2차 지표 |
|---|---|---|
| ① 인용 출처 | `GET /categories/{key}/citations?week=` | **블로그 인용 비중 B**(인용 도메인을 블로그·지도/리뷰·유튜브·뉴스·커뮤니티·공식 등으로 분류), **출처 표기율 S**(`cited_answers / answers`) |
| ② AI 서비스별 차이 | `citations.domains[].by_model`, `GET /categories/{key}/matrix` | AI별 블로그 비중, **엔진 편차**(최고−최저 %p), 가게를 넣으면 AI별 가게 언급률(최근 4주) |
| ③ 순위 변화 | `GET /categories/{key}/rankings` (`rank`, `previous_rank`) | **자리 유동성 V**(TOP10 중 2계단 이상 이동·신규 비율), 가게 **역전 신호**(Δ = 지난 순위 − 이번 순위) |
| ④ 지역 | `GET /regions`, `GET /categories/{key}/questions?region_id=`, `GET /questions/{slug}/results?region_id=&week=` | **동네 블로그 비중 Br**, **지역 편차 D = Br − B**(%p), 동네 질문 답변에 가게가 나왔는지 |

```
출처각 = 100 × ( 0.35·min(1, B/0.5) + 0.15·S + 0.20·min(1, V/0.6) + 0.20·min(1, Br/0.5) + 0.10·M )
M(가게 모멘텀) = 상승 1 · 신규 0.8 ·유지 0.6 ·하락 0.3 · 미입력/순위 밖 0.5
동네 측정이 없으면 Br 대신 B를 쓰고 화면에 그 사실을 표시
```

- 계산은 `src/lib/score.ts`의 순수 함수이고, 손으로 검산한 테스트(`tests/score.test.ts`)가 있습니다.
- 모든 판정은 `rankings.week_start`(측정 주)를 기준으로 같은 주의 `citations`·`results`를 `week=` 파라미터로 맞춰 받습니다. 그 주가 아직 측정되지 않았다는 응답(`WEEK_NOT_MEASURED`)이면 최신 주로 다시 받고, 화면에 다른 주차라고 따로 적습니다.
- **제거 테스트:** GenRank 응답이 없으면 B·S·편차·V·Br 중 어느 것도 계산되지 않아 판정이 성립하지 않습니다.

### 측정 주와 출처 표기

메인 결과 상단, 각 영수증, 공유 카드 하단, 푸터에 `측정 주: 2026-W52 (12.20 측정) · 출처: GenRank.com`을 고정 표시합니다. GenRank의 주는 일요일 00:00(KST)에 시작하며, 주차 번호는 측정 주 다음 날(월요일)의 ISO 주차로 표기합니다(`src/lib/week.ts`).

## 캐싱·호출 한도·보안 설계

```
브라우저 ──> /api/judge, /api/card (Route Handler, Node)
              │  접속자별 분당 30회 제한 (ClientLimiter)
              │  CDN 캐시: s-maxage=600 (같은 조합 10분 재사용)
              ▼
         gateway.ts ── 실패해도 예외를 올리지 않고 status/reason과 함께 폴백
              ▼
         client.ts (import "server-only")
              ├ 1차 메모리 TTL 캐시(최대 400건, LRU)
              ├ 2차 Next Data Cache(unstable_cache, 6시간·목록 12시간, 인스턴스 간 공유)
              └ 3차 실제 호출: QuotaGuard(분당 20·하루 800, KST 날짜 기준) + 6초 타임아웃
                               429/503이면 Retry-After 동안 호출 정지
```

- `GENRANK_API_KEY`는 `src/lib/genrank/client.ts` 한 파일에서만 읽고, 이 파일은 `server-only`라 클라이언트 컴포넌트가 import하면 빌드가 실패합니다. GenRank API는 CORS 헤더를 보내지 않아 브라우저에서 직접 부를 수도 없습니다.
- `NEXT_PUBLIC_` 접두사는 쓰지 않습니다. `.env.local`은 `.gitignore`에 들어 있고 저장소에는 `.env.example`만 있습니다.
- `npm run check:secrets`가 빌드된 브라우저 번들(`.next/static`)에서 키 이름·키 값·`Bearer grk_`를 찾아 하나라도 있으면 실패합니다. `tests/security.test.ts`가 같은 규칙을 코드 수준에서 검사합니다.
- 한도: 공모전 페이지 기준 공모전 키는 분당 30·하루 1,000·월 10,000건, API 문서 기준 일반 키는 분당 10·하루 100·월 1,000건입니다. 일반 키라면 `.env.local`의 `GENRANK_MAX_PER_MINUTE=8`, `GENRANK_MAX_PER_DAY=90`처럼 낮춰 주세요. 판정 1건(제안 1개)은 캐시가 비었을 때 최대 5회 호출합니다.

### 무중단 폴백

| 상황 | 화면 |
|---|---|
| 키 없음(로컬 첫 실행·심사위원 클론) | **데모 데이터(가상)** 배너 + 같은 스키마의 데모 스냅샷으로 끝까지 동작 |
| 업스트림 지연(6초)·오류·429·한도 보호 | 같은 조합의 **저장된 스냅샷**(측정 주 표시)으로 판정, 이유를 배너에 표시 |
| 보조 자료 일부 실패(AI별 언급 등) | 그 지표만 빼고 계산, 영수증에 "일부 자료를 받지 못했어요" 표시 |
| 조합에 자료 없음·잘못된 공유 링크 | Empty State + 예시 조합 버튼 + 직접 입력 |
| 응답 대기 | 스켈레톤 카드, 15초가 넘으면 안내와 다시 시도 버튼 |

스냅샷은 두 가지입니다.

- `data/snapshot.demo.json`: **가상 데이터**입니다(`kind: "demo"`, 가게 이름에 "(가상)" 표시). `npm run snapshot:demo`로 다시 만듭니다.
- `data/snapshot.json`: 키를 넣고 `npm run snapshot`을 실행하면 **실제 GenRank API 응답을 같은 스키마 그대로** 저장합니다(`kind: "verified"`). 이 파일이 있으면 데모 대신 이것을 폴백과 예시 조합으로 씁니다. 배포 전에 한 번 실행해 커밋하는 것을 권합니다.

## 로컬 실행

```bash
npm install
cp .env.example .env.local      # GENRANK_API_KEY=grk_... 입력 (https://www.genrank.com/api-key)
npm run snapshot                # (선택) 실제 GenRank 스냅샷 저장 — 호출 최대 약 48건
npm run dev                     # http://localhost:3000
```

키 없이 `npm run dev`만 해도 데모 데이터로 전체 흐름을 볼 수 있습니다.

### 검증 명령

```bash
npm run verify   # 타입체크 + 테스트 32개 + 프로덕션 빌드 + 번들 키 노출 검사
```

### Vercel 배포

1. GitHub 저장소를 Vercel에 연결합니다(Framework: Next.js, 설정 변경 없음).
2. Project Settings → Environment Variables에 `GENRANK_API_KEY`(Production·Preview), 필요하면 `SITE_URL`을 넣습니다. 클라이언트에 노출되는 `NEXT_PUBLIC_` 변수로 넣지 않습니다.
3. 배포 후 `/`, `/api/judge?o=...`, `/api/card?o=...`가 열리고 배너가 "GenRank API 실시간"으로 바뀌는지 확인합니다.

## 공유·확산 장치

- **블라인드 도전 링크:** `/?o=업종키~지역ID~가게이름&g=내가고른번호&n=닉네임`. 링크를 연 친구는 결과를 가린 채 A/B/C 중 하나를 먼저 고르고, 공개 후 "내 제안으로 판정하기"로 바로 자기 조건을 넣게 됩니다.
- **점수는 URL에 넣지 않습니다.** 링크를 연 쪽 서버가 같은 측정 주 데이터로 다시 계산하므로 조작된 점수가 GenRank.com 출처를 달고 퍼지지 않습니다.
- **판정 카드 이미지(1200×630):** `/api/card?...` — 카톡·스레드 미리보기(OG 이미지)로도 쓰이며 하단에 측정 주와 `출처: GenRank.com`이 박혀 있습니다.
- **공유하기:** 모바일은 Web Share API, 데스크톱은 공유 문구+링크 복사.
- **재방문:** 판정은 이 기기(localStorage)에 저장되고, 새 측정 주가 나오면 "최근 판정"에 "새 측정" 표시와 지난 주 대비 점수 변화가 보입니다.

## 폴더 구조

```
src/app/page.tsx              첫 화면(서버 컴포넌트, 공유 링크면 서버에서 미리 판정)
src/app/how/page.tsx          계산 방법 공개 페이지
src/app/api/judge/route.ts    판정 API
src/app/api/card/route.tsx    공유 카드 PNG
src/components/App.tsx        프리셋 → 블라인드 → 영수증 → 공유 흐름
src/lib/genrank/client.ts     서버 전용 GenRank 호출 + 캐시 + 한도
src/lib/genrank/gateway.ts    4축 묶음 수집 + 스냅샷 폴백
src/lib/score.ts              출처각 계산(순수 함수)
scripts/build-snapshot.mjs    실제 API 스냅샷 생성
scripts/check-secrets.mjs     번들 키 노출 검사
docs/                         컨셉·채점표, 시연 영상 콘티, 소개글
```

## 확인하지 못한 것 (정직한 고지)

- 이 저장소를 만든 환경에는 GenRank API 키가 없어서 **실제 응답으로 돌려 보지 못했습니다.** 클라이언트는 공식 문서(`/api/v2/docs.md`, 2026-12-21 확인)의 필드 이름대로 만들었고, 실제 응답과의 차이는 `npm run snapshot` 결과로 확인해야 합니다.
- 문서에는 블로그·유튜브가 인용 `type` 중 무엇으로 분류되는지 나와 있지 않아, 호스트 이름(blog.naver.com, *.tistory.com, youtube.com 등)으로 먼저 분류하고 그 외에는 `type`으로 나눕니다(`src/lib/domains.ts`).
- AI 서비스 이름(ChatGPT·Gemini·네이버 등)은 응답의 `surfaces`/`models`에 있는 이름을 그대로 씁니다. 데모 스냅샷의 서비스 이름과 숫자는 예시입니다.

## 라이선스

코드: MIT. 공유 카드 폰트: Pretendard(SIL Open Font License 1.1, `assets/fonts/LICENSE-Pretendard.txt`).
데이터: GenRank.com (이용약관 3조 데이터 라이선스에 따라 출처 표기). 데이터 자체를 데이터베이스로 재제공하지 않습니다.
