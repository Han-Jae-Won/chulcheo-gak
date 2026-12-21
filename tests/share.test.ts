import { describe, expect, it } from "vitest";
import { buildQuery, decodeOffer, parseQuery } from "@/lib/share";

describe("공유 딥링크", () => {
  it("인코딩 → 디코딩이 그대로 돌아온다", () => {
    const state = { offers: [{ category: "demo-cafe-dessert", region: "demo-r-mapo", brand: "구름 카페" }, { category: "demo-dental", region: "demo-r-mapo" }], guess: 1, nick: "마포먹보" };
    const q = buildQuery(state);
    const back = parseQuery(new URLSearchParams(q));
    expect(back.offers).toEqual([{ category: "demo-cafe-dessert", region: "demo-r-mapo", brand: "구름 카페" }, { category: "demo-dental", region: "demo-r-mapo", brand: undefined }]);
    expect(back.guess).toBe(1);
    expect(back.nick).toBe("마포먹보");
  });
  it("이상한 값·중복·4개 이상은 걸러낸다", () => {
    const p = new URLSearchParams();
    ["a~r1", "a~r1", "../etc~x", "b~r2~<script>", "c~r3", "d~r4"].forEach((v) => p.append("o", v));
    p.set("g", "9");
    const s = parseQuery(p);
    expect(s.offers.map((o) => o.category)).toEqual(["a", "b", "c"]);
    expect(s.offers[1]!.brand).toBe("script");
    expect(s.guess).toBeNull();
  });
  it("Next searchParams 객체도 받는다", () => {
    const s = parseQuery({ o: ["x~r1", "y~r2"], g: "0" });
    expect(s.offers).toHaveLength(2);
    expect(s.guess).toBe(0);
    expect(decodeOffer("only-category")).toBeNull();
  });
});
