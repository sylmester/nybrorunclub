import { createHash, timingSafeEqual } from "node:crypto";

// The bib detector has no login. It sends a shared key instead.
export function hasValidTimerKey(req: Request) {
  const expected = process.env.TIMER_API_KEY;
  const received = req.headers.get("x-timer-key");
  if (!expected || !received) return false;

  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(expected), hash(received));
}
