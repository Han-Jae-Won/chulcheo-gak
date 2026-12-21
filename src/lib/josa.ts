/** 받침 유무에 맞는 조사. 한글이 아닌 끝 글자(예: ChatGPT)는 읽는 소리를 알 수 없어 받침 없음으로 봅니다. */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${word}${withoutFinal}`;
  return `${word}${code % 28 ? withFinal : withoutFinal}`;
}
export const iGa = (w: string) => josa(w, "이", "가");
export const eulReul = (w: string) => josa(w, "을", "를");
