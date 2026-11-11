// Minimal in-memory sliding-window rate limiter (single-instance deployment).
const buckets = new Map<string, number[]>();

/** Returns a 429 Response when over limit, otherwise null. */
export function rateLimitOrThrow(req: Request, scope: string, perMinute: number): Response | null {
  const fwd = req.headers.get("x-forwarded-for") ?? "local";
  const key = `${scope}:${fwd.split(",")[0].trim()}`;
  const now = Date.now();
  const windowStart = now - 60_000;
  const arr = (buckets.get(key) ?? []).filter((t) => t > windowStart);
  if (arr.length >= perMinute) {
    return Response.json({ error: "rate limited", scope }, { status: 429, headers: { "Retry-After": "30" } });
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 500) {
    for (const [k, v] of buckets) if (v.every((t) => t <= windowStart)) buckets.delete(k);
  }
  return null;
}
