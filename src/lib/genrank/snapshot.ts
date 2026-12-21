import demo from "../../../data/snapshot.demo.json";
import verified from "../../../data/snapshot.json";
import type { Snapshot } from "./gateway";

/**
 * 폴백 스냅샷 선택: `npm run snapshot` 으로 만든 실제 GenRank 스냅샷(kind: "verified")이 있으면 그것을,
 * 없으면 같은 스키마의 데모 스냅샷(kind: "demo", 가상 데이터)을 씁니다.
 */
export function loadSnapshot(): Snapshot {
  const v = verified as unknown as Partial<Snapshot>;
  if (v && v.kind === "verified" && v.bundles && v.catalog) return v as Snapshot;
  return demo as unknown as Snapshot;
}
