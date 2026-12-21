import { ClientLimiter } from "./genrank/guard";

export const apiLimiter = new ClientLimiter(30);

export function clientIdFrom(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || headers.get("x-real-ip") || "anon";
}
