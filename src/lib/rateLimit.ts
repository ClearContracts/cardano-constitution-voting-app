import { prisma } from '@/db';
import { Prisma } from '@prisma/client';
import * as Sentry from '@sentry/nextjs';

import {
  decideRateLimit,
  dedupeRules,
  type RateLimitCheck,
  type RateLimitOutcome,
  type RateLimitRule,
} from '@/lib/rateLimitPolicy';

type RateLimitRow = {
  bucket: string;
  count: number | bigint;
  window_start: number | bigint;
  window_ms: number | bigint;
};

/**
 * Records one hit against each rule and reports whether the request is still
 * inside every window.
 *
 * Counters live in Postgres because the app runs on Vercel: each instance has
 * its own memory, and a process-local limiter would reset on a cold start and
 * would not be shared. No separate cache or paid rate-limit service is used.
 *
 * Delete and upsert are separate statements. PostgreSQL runs data-modifying
 * CTEs against one snapshot, so a delete and an upsert of the same row in one
 * statement is not reliable. Expired buckets are removed first; the upsert
 * then resets a bucket whose window has elapsed.
 */
export async function checkRateLimit(
  rules: RateLimitRule[],
  nowMs: number = Date.now(),
): Promise<RateLimitOutcome> {
  const uniqueRules = dedupeRules(rules);
  if (uniqueRules.length === 0) {
    return { kind: 'ok', limit: 0, remaining: 0 };
  }

  const now = BigInt(nowMs);
  try {
    await prisma.$executeRaw`
      DELETE FROM "rate_limit"
      WHERE "window_start" + CAST("window_ms" AS BIGINT) <= CAST(${now} AS BIGINT)
    `;
  } catch (error) {
    Sentry.captureException(error);
  }

  try {
    const rows = await prisma.$queryRaw<RateLimitRow[]>(
      buildRateLimitUpsert(uniqueRules, now),
    );
    const checks = checksFromRows(uniqueRules, rows);
    return decideRateLimit(checks, nowMs);
  } catch (error) {
    Sentry.captureException(error);
    return { kind: 'unavailable' };
  }
}

export function buildRateLimitUpsert(
  rules: RateLimitRule[],
  now: bigint,
): Prisma.Sql {
  const values = Prisma.join(
    rules.map(
      (rule) => Prisma.sql`(${rule.bucket}, ${1}, ${now}, ${rule.windowMs})`,
    ),
  );

  return Prisma.sql`
    INSERT INTO "rate_limit" ("bucket", "count", "window_start", "window_ms")
    VALUES ${values}
    ON CONFLICT ("bucket") DO UPDATE SET
      "count" = CASE
        WHEN "rate_limit"."window_start" + CAST("rate_limit"."window_ms" AS BIGINT) > CAST(${now} AS BIGINT)
        THEN "rate_limit"."count" + 1
        ELSE 1
      END,
      "window_start" = CASE
        WHEN "rate_limit"."window_start" + CAST("rate_limit"."window_ms" AS BIGINT) > CAST(${now} AS BIGINT)
        THEN "rate_limit"."window_start"
        ELSE CAST(${now} AS BIGINT)
      END,
      "window_ms" = CASE
        WHEN "rate_limit"."window_start" + CAST("rate_limit"."window_ms" AS BIGINT) > CAST(${now} AS BIGINT)
        THEN "rate_limit"."window_ms"
        ELSE EXCLUDED."window_ms"
      END
    RETURNING "bucket", "count", "window_start", "window_ms"
  `;
}

function checksFromRows(
  rules: RateLimitRule[],
  rows: RateLimitRow[],
): RateLimitCheck[] {
  const byBucket = new Map(rows.map((row) => [row.bucket, row]));
  return rules.map((rule) => {
    const row = byBucket.get(rule.bucket);
    if (!row) {
      throw new Error(`Rate limit bucket was not recorded: ${rule.bucket}`);
    }
    return {
      count: Number(row.count),
      limit: rule.limit,
      windowStartMs: Number(row.window_start),
      windowMs: Number(row.window_ms),
    };
  });
}
