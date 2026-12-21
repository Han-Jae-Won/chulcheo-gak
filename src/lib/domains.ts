/**
 * AI 답변이 인용한 출처 도메인을 블로거가 알아듣는 갈래로 나눕니다.
 * GenRank의 type(portal/social/community/directory/shopping/media/reference/public/other)은
 * 블로그와 유튜브를 따로 구분하지 않으므로, 호스트 이름을 먼저 보고 그다음 type을 봅니다.
 */

export type SourceBucket =
  | "blog"
  | "video"
  | "news"
  | "community"
  | "listing"
  | "official"
  | "shopping"
  | "other";

export const BUCKET_LABEL: Record<SourceBucket, string> = {
  blog: "블로그",
  video: "유튜브·영상",
  news: "뉴스",
  community: "커뮤니티·카페",
  listing: "지도·리뷰·예약",
  official: "공식·공공·백과",
  shopping: "쇼핑몰",
  other: "기타",
};

const BLOG_HOSTS = [
  "blog.naver.com",
  "m.blog.naver.com",
  "post.naver.com",
  "m.post.naver.com",
  "brunch.co.kr",
  "blog.daum.net",
  "velog.io",
  "medium.com",
];
const BLOG_SUFFIXES = [".tistory.com", ".blogspot.com", ".wordpress.com", ".substack.com", ".egloos.com"];

const VIDEO_HOSTS = ["youtube.com", "m.youtube.com", "youtu.be", "tv.naver.com", "tv.kakao.com", "tiktok.com", "vimeo.com"];
const COMMUNITY_HOSTS = ["cafe.naver.com", "m.cafe.naver.com", "cafe.daum.net", "reddit.com", "dcinside.com", "clien.net", "theqoo.net", "fmkorea.com", "ppomppu.co.kr", "kin.naver.com", "instiz.net"];
const LISTING_HOSTS = ["place.naver.com", "map.naver.com", "m.place.naver.com", "map.kakao.com", "place.map.kakao.com", "catchtable.co.kr", "diningcode.com", "mangoplate.com", "siksin.co.kr", "yogiyo.co.kr", "baemin.com", "modoodoc.com", "goodoc.co.kr", "tripadvisor.com", "tripadvisor.co.kr", "google.com/maps"];
const SHOPPING_HOSTS = ["coupang.com", "smartstore.naver.com", "shopping.naver.com", "11st.co.kr", "gmarket.co.kr", "musinsa.com", "oliveyoung.co.kr", "ssg.com", "kurly.com"];
const OFFICIAL_HOSTS = ["namu.wiki", "ko.wikipedia.org", "en.wikipedia.org", "terms.naver.com"];

function normalizeHost(domain: string): string {
  const d = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0] ?? "";
  return d.startsWith("www.") ? d.slice(4) : d;
}

function matches(host: string, list: string[]): boolean {
  return list.some((h) => host === h || host.endsWith("." + h));
}

export function classifyDomain(domain: string, apiType?: string | null): SourceBucket {
  const host = normalizeHost(domain);
  if (!host) return "other";
  if (matches(host, BLOG_HOSTS) || BLOG_SUFFIXES.some((s) => host.endsWith(s))) return "blog";
  if (matches(host, VIDEO_HOSTS)) return "video";
  if (matches(host, COMMUNITY_HOSTS)) return "community";
  if (matches(host, LISTING_HOSTS)) return "listing";
  if (matches(host, SHOPPING_HOSTS)) return "shopping";
  if (matches(host, OFFICIAL_HOSTS)) return "official";
  if (host.endsWith(".go.kr") || host.endsWith(".or.kr") || host.endsWith(".ac.kr") || host.endsWith(".gov")) return "official";

  switch (apiType) {
    case "media":
      return "news";
    case "community":
    case "social":
      return "community";
    case "directory":
      return "listing";
    case "shopping":
      return "shopping";
    case "reference":
    case "public":
      return "official";
    default:
      return "other";
  }
}
