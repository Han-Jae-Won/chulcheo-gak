/**
 * GenRank API v2 응답 중 이 서비스가 쓰는 필드만 옮긴 타입입니다.
 * 기준 문서: https://www.genrank.com/api/v2/docs.md (2026-12-21 확인)
 * 문서에 없는 필드는 쓰지 않으며, 옵셔널 필드는 런타임에서 방어적으로 다룹니다.
 */

export type GeoMode = "city" | "metro" | "country";

export interface CategoryRef {
  key: string;
  name_ko: string;
  name_en?: string;
  level?: number;
  geo_mode?: GeoMode;
}

export interface CategoryListItem extends CategoryRef {
  parent_key?: string | null;
  questions?: number;
  regional_questions?: number;
  brands?: number;
}

export interface CategoriesResponse {
  total?: number;
  categories: CategoryListItem[];
}

export interface RegionLeaf {
  key: string;
  published: boolean;
  weeks_measured?: number;
}

export interface Region {
  id: string;
  slug?: string;
  level?: "sido" | "sigungu" | "district";
  parent_id?: string | null;
  name_ko: string;
  name_en?: string;
  leaves?: RegionLeaf[];
}

export interface RegionsResponse {
  regions: Region[];
}

export interface RankingRow {
  id: string;
  slug?: string;
  name: string;
  rank: number;
  score?: number;
  previous_rank: number | null;
}

export interface RankingsResponse {
  category: CategoryRef;
  week_start: string;
  previous_week?: string | null;
  methodology_version?: string;
  total?: number;
  rankings: RankingRow[];
}

export interface Surface {
  model_id: string;
  name: string;
  role?: "scored" | "observed";
  weight?: number;
}

export interface MatrixCell {
  model_id: string;
  trials: number;
  mentions: number;
}

export interface MatrixRow {
  id: string;
  slug?: string;
  name: string;
  rank: number | null;
  pinned?: boolean;
  cells: MatrixCell[];
  total?: { trials: number; mentions: number };
}

export interface MatrixResponse {
  category: CategoryRef;
  window?: { from_week: string; to_week: string };
  surfaces: Surface[];
  rows: MatrixRow[];
}

export interface CitationByModel {
  model_id: string;
  responses: number;
  questions?: number;
  answers?: number;
}

export interface CitationDomain {
  domain: string;
  type?: string | null;
  responses: number;
  questions?: number;
  models?: number;
  by_model?: CitationByModel[];
}

export interface CitationAnswers {
  model_id: string;
  asked?: number;
  answers: number;
  cited_answers: number;
}

export interface CitationsResponse {
  category: CategoryRef;
  week_start: string | null;
  weeks?: string[];
  answers?: CitationAnswers[];
  domains: CitationDomain[];
}

export interface Question {
  id: string;
  slug: string;
  text: string;
  intent?: string;
  region_id?: string;
  status?: "active" | "retired";
  rank?: { score?: number };
  weeks_measured?: number;
}

export interface QuestionsResponse {
  questions: Question[];
  total?: number;
}

export interface QuestionModel {
  model_id: string;
  name: string;
  provider?: string;
}

export interface AnswerEntity {
  id: string;
  slug?: string;
  name: string;
  rank?: number;
  role?: string;
}

export interface AnswerCitation {
  url?: string;
  domain: string;
  title?: string;
  type?: string | null;
}

export interface QuestionResponseRow {
  model_id: string;
  week_start?: string;
  entities?: AnswerEntity[];
  citations?: AnswerCitation[];
  status?: "ok" | "empty" | "failed";
}

export interface QuestionResultsResponse {
  question: { slug: string; text: string; region_id?: string };
  week_start: string;
  models?: QuestionModel[];
  responses: QuestionResponseRow[];
}
