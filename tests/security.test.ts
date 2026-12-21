import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const root = path.resolve(__dirname, "..");
const src = walk(path.join(root, "src"));

describe("API 키 격리", () => {
  it("NEXT_PUBLIC_ 접두사로 키를 읽지 않는다", () => {
    for (const f of src) expect(readFileSync(f, "utf8"), f).not.toMatch(/NEXT_PUBLIC_GENRANK/);
  });
  it("키를 읽는 파일은 server-only 클라이언트 하나뿐이다", () => {
    const readers = src.filter((f) => /process\.env\.GENRANK_API_KEY/.test(readFileSync(f, "utf8")));
    expect(readers.map((f) => path.relative(root, f))).toEqual([path.join("src", "lib", "genrank", "client.ts")]);
    expect(readFileSync(readers[0]!, "utf8")).toMatch(/^import "server-only";/);
  });
  it("클라이언트 컴포넌트는 서버 모듈을 import 하지 않는다", () => {
    for (const f of src) {
      const s = readFileSync(f, "utf8");
      if (!s.startsWith('"use client"')) continue;
      const valueImports = s.split("\n").filter((l) => /^import (?!type )/.test(l));
      for (const l of valueImports) expect(l, f).not.toMatch(/@\/lib\/(genrank\/(client|server)|judge|clientId)"/);
    }
  });
  it(".env.local 은 git 에서 제외된다", () => {
    expect(readFileSync(path.join(root, ".gitignore"), "utf8")).toMatch(/^\.env\.local$/m);
  });
});
