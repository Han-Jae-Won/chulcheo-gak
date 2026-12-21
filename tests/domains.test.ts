import { describe, expect, it } from "vitest";
import { classifyDomain } from "@/lib/domains";

describe("출처 도메인 분류", () => {
  it("블로그 호스트는 API type 보다 먼저 블로그로 본다", () => {
    expect(classifyDomain("blog.naver.com", "portal")).toBe("blog");
    expect(classifyDomain("https://m.blog.naver.com/abc", null)).toBe("blog");
    expect(classifyDomain("foo.tistory.com")).toBe("blog");
    expect(classifyDomain("www.brunch.co.kr")).toBe("blog");
  });
  it("유튜브·지도·커뮤니티·공공", () => {
    expect(classifyDomain("www.youtube.com", "social")).toBe("video");
    expect(classifyDomain("place.naver.com", "directory")).toBe("listing");
    expect(classifyDomain("cafe.naver.com")).toBe("community");
    expect(classifyDomain("www.mfds.go.kr")).toBe("official");
  });
  it("모르는 호스트는 GenRank type 으로 나눈다", () => {
    expect(classifyDomain("news.example.com", "media")).toBe("news");
    expect(classifyDomain("x.example.com", "shopping")).toBe("shopping");
    expect(classifyDomain("x.example.com", null)).toBe("other");
    expect(classifyDomain("", null)).toBe("other");
  });
});
