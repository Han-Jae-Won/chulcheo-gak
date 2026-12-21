export const SITE_NAME = "출처각";
export const SITE_TITLE = "출처각 — 체험단 신청 전, AI 답변의 출처가 될 각 재기";
export const SITE_DESC =
  "체험단 블로거가 이번 주 협찬 제안 2~3개를 넣으면, GenRank.com의 AI 인용 출처·AI별 차이·순위 변화·동네 질문 데이터를 엮어 어느 가게 글이 AI 답변의 출처가 될 각인지 블라인드 대결로 판정해 줍니다.";

export function siteUrl(): string {
  const raw = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  return raw.replace(/\/$/, "");
}
