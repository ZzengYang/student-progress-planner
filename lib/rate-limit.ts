type Bucket = { count: number; resetAt: number };
export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfter: number;
  backend: "memory" | "upstash";
};

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

function pruneExpiredBuckets(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  if (buckets.size >= MAX_BUCKETS) {
    const oldest = [...buckets.entries()]
      .sort((a, b) => a[1].resetAt - b[1].resetAt)
      .slice(0, Math.ceil(MAX_BUCKETS / 10));
    oldest.forEach(([key]) => buckets.delete(key));
  }
}

export function clientAddress(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  pruneExpiredBuckets(now);
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: limit - 1,
      retryAfter: 0,
      backend: "memory",
    };
  }
  if (current.count >= limit)
    return {
      allowed: false,
      remaining: 0,
      retryAfter: Math.ceil((current.resetAt - now) / 1000),
      backend: "memory",
    };
  current.count += 1;
  return {
    allowed: true,
    remaining: limit - current.count,
    retryAfter: 0,
    backend: "memory",
  };
}

async function checkUpstashRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const seconds = Math.max(1, Math.ceil(windowMs / 1000));
  const redisKey = `student-progress-planner:rate:${key}`;
  try {
    const response = await fetch(`${url}/pipeline`, {
      method: "POST",
      signal: AbortSignal.timeout(3000),
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, seconds, "NX"],
        ["TTL", redisKey],
      ]),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Upstash returned ${response.status}`);
    const results = (await response.json()) as Array<{
      result?: number;
      error?: string;
    }>;
    if (results.some((item) => item.error))
      throw new Error("Upstash pipeline failed");
    const count = Number(results[0]?.result);
    const ttl = Number(results[2]?.result);
    if (!Number.isFinite(count)) throw new Error("Invalid Upstash response");
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfter: count > limit ? Math.max(1, ttl || seconds) : 0,
      backend: "upstash",
    };
  } catch (error) {
    console.error(
      "Central rate limit unavailable; using process-local fallback",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
) {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 1;
  return (
    (await checkUpstashRateLimit(key, safeLimit, windowMs)) ??
    checkMemoryRateLimit(key, safeLimit, windowMs)
  );
}
