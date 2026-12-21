#!/usr/bin/env node
/**
 * 빌드 결과물 중 브라우저로 내려가는 파일(.next/static)에 API 키나 키 변수명이 섞였는지 검사합니다.
 * 키가 환경변수에 있으면 그 값 자체도 찾습니다. 하나라도 나오면 종료 코드 1.
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), ".next", "static");
if (!existsSync(dir)) {
  console.error("먼저 npm run build 를 실행하세요 (.next/static 없음).");
  process.exit(1);
}
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : [path.join(d, f)]));
const needles = ["GENRANK_API_KEY", "Bearer grk_"];
const key = process.env.GENRANK_API_KEY?.trim();
if (key) needles.push(key);

let found = 0;
const files = walk(dir);
for (const f of files) {
  const s = readFileSync(f, "utf8");
  for (const n of needles) {
    if (s.includes(n)) {
      found++;
      console.error(`노출 의심: ${path.relative(process.cwd(), f)} 에 "${n === key ? "(키 값)" : n}"`);
    }
  }
}
if (found) process.exit(1);
console.log(`클라이언트 번들 ${files.length}개 파일 검사: API 키·키 이름 노출 0건`);
