import "server-only";
import { cachedGet, hasApiKey } from "./client";
import { createGateway } from "./gateway";
import { loadSnapshot } from "./snapshot";

/** 앱 전체가 쓰는 서버 게이트웨이 인스턴스 */
export const gateway = createGateway({
  get: (path, params, ttl) => cachedGet(path, params, ttl),
  hasKey: hasApiKey,
  snapshot: loadSnapshot(),
});
