import { createHash } from 'node:crypto';

import type { NextApiResponse } from 'next';

const MAX_BUCKET_LENGTH = 255;

export const RATE_LIMIT_MESSAGE = 'Too many requests. Try again shortly.';
export const RATE_LIMIT_UNAVAILABLE_MESSAGE =
  'The service is temporarily unavailable. Try again shortly.';

export type RateLimitRule = {
  bucket: string;
  limit: number;
  windowMs: number;
};

export type RateLimitCheck = {
  count: number;
  limit: number;
  windowStartMs: number;
  windowMs: number;
};

export type RateLimitOutcome =
  | { kind: 'ok'; limit: number; remaining: number }
  | {
      kind: 'limited';
      limit: number;
      remaining: 0;
      retryAfterSeconds: number;
    }
  | { kind: 'unavailable' };

type LimitName =
  | 'RATE_LIMIT_CHALLENGE_IP_MAX'
  | 'RATE_LIMIT_CHALLENGE_IP_WINDOW_MS'
  | 'RATE_LIMIT_CHALLENGE_GLOBAL_MAX'
  | 'RATE_LIMIT_CHALLENGE_GLOBAL_WINDOW_MS'
  | 'RATE_LIMIT_LOGIN_IP_MAX'
  | 'RATE_LIMIT_LOGIN_IP_WINDOW_MS'
  | 'RATE_LIMIT_LOGIN_GLOBAL_MAX'
  | 'RATE_LIMIT_LOGIN_GLOBAL_WINDOW_MS'
  | 'RATE_LIMIT_VOTE_IP_MAX'
  | 'RATE_LIMIT_VOTE_IP_WINDOW_MS'
  | 'RATE_LIMIT_VOTE_STAKE_MAX'
  | 'RATE_LIMIT_VOTE_STAKE_WINDOW_MS'
  | 'RATE_LIMIT_VOTE_GLOBAL_MAX'
  | 'RATE_LIMIT_VOTE_GLOBAL_WINDOW_MS'
  | 'RATE_LIMIT_VOTE_ANON_IP_MAX'
  | 'RATE_LIMIT_VOTE_ANON_IP_WINDOW_MS'
  | 'RATE_LIMIT_VOTE_ANON_GLOBAL_MAX'
  | 'RATE_LIMIT_VOTE_ANON_GLOBAL_WINDOW_MS';

/**
 * Defaults assume a convention venue where many wallets share one public IP.
 * Per-IP caps stop one script. Global caps stop a distributed flood from
 * growing the challenge table. Authenticated votes are limited per stake
 * address taken from the session, not from the request body, so a caller
 * cannot lock out another delegate by naming their wallet.
 *
 * Anonymous vote posts use separate buckets so a flood of unsigned requests
 * does not consume the allowance of people actually voting.
 */
const DEFAULTS: Record<LimitName, number> = {
  RATE_LIMIT_CHALLENGE_IP_MAX: 600,
  RATE_LIMIT_CHALLENGE_IP_WINDOW_MS: 60_000,
  RATE_LIMIT_CHALLENGE_GLOBAL_MAX: 3_000,
  RATE_LIMIT_CHALLENGE_GLOBAL_WINDOW_MS: 60_000,
  RATE_LIMIT_LOGIN_IP_MAX: 300,
  RATE_LIMIT_LOGIN_IP_WINDOW_MS: 60_000,
  RATE_LIMIT_LOGIN_GLOBAL_MAX: 1_500,
  RATE_LIMIT_LOGIN_GLOBAL_WINDOW_MS: 60_000,
  RATE_LIMIT_VOTE_IP_MAX: 600,
  RATE_LIMIT_VOTE_IP_WINDOW_MS: 60_000,
  RATE_LIMIT_VOTE_STAKE_MAX: 12,
  RATE_LIMIT_VOTE_STAKE_WINDOW_MS: 60_000,
  RATE_LIMIT_VOTE_GLOBAL_MAX: 2_000,
  RATE_LIMIT_VOTE_GLOBAL_WINDOW_MS: 60_000,
  RATE_LIMIT_VOTE_ANON_IP_MAX: 30,
  RATE_LIMIT_VOTE_ANON_IP_WINDOW_MS: 60_000,
  RATE_LIMIT_VOTE_ANON_GLOBAL_MAX: 300,
  RATE_LIMIT_VOTE_ANON_GLOBAL_WINDOW_MS: 60_000,
};

const warnedInvalidEnv = new Set<string>();

export function readPositiveInt(name: LimitName): number {
  const fallback = DEFAULTS[name];
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  if (!/^[0-9]+$/.test(raw.trim())) {
    warnInvalid(name, raw, fallback);
    return fallback;
  }
  const value = Number(raw.trim());
  // Columns are Postgres INTEGER. Reject values that would fail the insert.
  if (!Number.isSafeInteger(value) || value < 1 || value > 2_147_483_647) {
    warnInvalid(name, raw, fallback);
    return fallback;
  }
  return value;
}

function warnInvalid(name: string, raw: string, fallback: number): void {
  if (warnedInvalidEnv.has(name)) return;
  warnedInvalidEnv.add(name);
  console.warn(
    `Ignoring invalid ${name}=${JSON.stringify(raw)}; using ${fallback}`,
  );
}

export function resetRateLimitEnvWarningsForTests(): void {
  warnedInvalidEnv.clear();
}

function bucket(scope: string, subject: string): string {
  const raw = `${scope}:${subject}`;
  if (raw.length <= MAX_BUCKET_LENGTH) return raw;
  const digest = createHash('sha256').update(raw).digest('hex');
  return `h:${digest}`;
}

function rule(
  scope: string,
  subject: string,
  limit: number,
  windowMs: number,
): RateLimitRule {
  return { bucket: bucket(scope, subject), limit, windowMs };
}

export function challengeRateLimitRules(ip: string): RateLimitRule[] {
  return dedupeRules([
    rule(
      'challenge:ip',
      ip,
      readPositiveInt('RATE_LIMIT_CHALLENGE_IP_MAX'),
      readPositiveInt('RATE_LIMIT_CHALLENGE_IP_WINDOW_MS'),
    ),
    rule(
      'challenge:global',
      'all',
      readPositiveInt('RATE_LIMIT_CHALLENGE_GLOBAL_MAX'),
      readPositiveInt('RATE_LIMIT_CHALLENGE_GLOBAL_WINDOW_MS'),
    ),
  ]);
}

export function loginRateLimitRules(ip: string): RateLimitRule[] {
  return dedupeRules([
    rule(
      'login:ip',
      ip,
      readPositiveInt('RATE_LIMIT_LOGIN_IP_MAX'),
      readPositiveInt('RATE_LIMIT_LOGIN_IP_WINDOW_MS'),
    ),
    rule(
      'login:global',
      'all',
      readPositiveInt('RATE_LIMIT_LOGIN_GLOBAL_MAX'),
      readPositiveInt('RATE_LIMIT_LOGIN_GLOBAL_WINDOW_MS'),
    ),
  ]);
}

export function voteRateLimitRules(
  ip: string,
  stakeAddress?: string | null,
): RateLimitRule[] {
  if (!stakeAddress) {
    return dedupeRules([
      rule(
        'vote:anon:ip',
        ip,
        readPositiveInt('RATE_LIMIT_VOTE_ANON_IP_MAX'),
        readPositiveInt('RATE_LIMIT_VOTE_ANON_IP_WINDOW_MS'),
      ),
      rule(
        'vote:anon:global',
        'all',
        readPositiveInt('RATE_LIMIT_VOTE_ANON_GLOBAL_MAX'),
        readPositiveInt('RATE_LIMIT_VOTE_ANON_GLOBAL_WINDOW_MS'),
      ),
    ]);
  }

  return dedupeRules([
    rule(
      'vote:stake',
      stakeAddress,
      readPositiveInt('RATE_LIMIT_VOTE_STAKE_MAX'),
      readPositiveInt('RATE_LIMIT_VOTE_STAKE_WINDOW_MS'),
    ),
    rule(
      'vote:ip',
      ip,
      readPositiveInt('RATE_LIMIT_VOTE_IP_MAX'),
      readPositiveInt('RATE_LIMIT_VOTE_IP_WINDOW_MS'),
    ),
    rule(
      'vote:global',
      'all',
      readPositiveInt('RATE_LIMIT_VOTE_GLOBAL_MAX'),
      readPositiveInt('RATE_LIMIT_VOTE_GLOBAL_WINDOW_MS'),
    ),
  ]);
}

export function dedupeRules(rules: RateLimitRule[]): RateLimitRule[] {
  const byBucket = new Map<string, RateLimitRule>();
  for (const next of rules) {
    const existing = byBucket.get(next.bucket);
    if (!existing || next.limit < existing.limit) {
      byBucket.set(next.bucket, next);
    }
  }
  const unique: RateLimitRule[] = [];
  byBucket.forEach((next) => {
    unique.push(next);
  });
  unique.sort((a, b) => a.bucket.localeCompare(b.bucket));
  return unique;
}

/**
 * `count` is the value after this request was recorded.
 * A request is allowed when count is still within the limit.
 */
export function decideRateLimit(
  checks: RateLimitCheck[],
  nowMs: number,
): RateLimitOutcome {
  if (checks.length === 0) {
    return { kind: 'ok', limit: 0, remaining: 0 };
  }

  let blocking: RateLimitCheck | null = null;
  let tightest = checks[0];
  let tightestRemaining = Math.max(0, checks[0].limit - checks[0].count);

  for (const check of checks) {
    const remaining = Math.max(0, check.limit - check.count);
    if (check.count > check.limit) {
      if (
        !blocking ||
        retryAfterSeconds(check, nowMs) > retryAfterSeconds(blocking, nowMs)
      ) {
        blocking = check;
      }
      continue;
    }
    if (remaining < tightestRemaining) {
      tightest = check;
      tightestRemaining = remaining;
    }
  }

  if (blocking) {
    return {
      kind: 'limited',
      limit: blocking.limit,
      remaining: 0,
      retryAfterSeconds: retryAfterSeconds(blocking, nowMs),
    };
  }

  return {
    kind: 'ok',
    limit: tightest.limit,
    remaining: tightestRemaining,
  };
}

function retryAfterSeconds(check: RateLimitCheck, nowMs: number): number {
  const retryMs = check.windowStartMs + check.windowMs - nowMs;
  return Math.max(1, Math.ceil(retryMs / 1000));
}

export function applyRateLimitHeaders(
  res: NextApiResponse,
  outcome: RateLimitOutcome,
): void {
  if (outcome.kind === 'unavailable') return;
  res.setHeader('X-RateLimit-Limit', String(outcome.limit));
  res.setHeader('X-RateLimit-Remaining', String(outcome.remaining));
  if (outcome.kind === 'limited') {
    res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
  }
}

export function rejectIfRateLimited(
  res: NextApiResponse,
  outcome: RateLimitOutcome,
  bodies: {
    limited: Record<string, unknown>;
    unavailable: Record<string, unknown>;
  },
): boolean {
  if (outcome.kind === 'ok') {
    applyRateLimitHeaders(res, outcome);
    return false;
  }
  if (outcome.kind === 'limited') {
    applyRateLimitHeaders(res, outcome);
    res.status(429).json(bodies.limited);
    return true;
  }
  res.status(503).json(bodies.unavailable);
  return true;
}
