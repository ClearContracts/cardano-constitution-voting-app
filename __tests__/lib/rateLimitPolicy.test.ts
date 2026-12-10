/**
 * @vitest-environment node
 */
import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  challengeRateLimitRules,
  decideRateLimit,
  loginRateLimitRules,
  readPositiveInt,
  resetRateLimitEnvWarningsForTests,
  voteRateLimitRules,
} from '@/lib/rateLimitPolicy';

afterEach(() => {
  vi.unstubAllEnvs();
  resetRateLimitEnvWarningsForTests();
});

describe('decideRateLimit', () => {
  const now = 10_000;

  test('allows a count that is still inside the limit', () => {
    expect(
      decideRateLimit(
        [
          { count: 10, limit: 10, windowStartMs: now, windowMs: 60_000 },
          { count: 4, limit: 100, windowStartMs: now, windowMs: 60_000 },
        ],
        now,
      ),
    ).toEqual({ kind: 'ok', limit: 10, remaining: 0 });
  });

  test('blocks when any bucket is past its limit and reports the longer wait', () => {
    const outcome = decideRateLimit(
      [
        { count: 11, limit: 10, windowStartMs: now, windowMs: 30_000 },
        { count: 5, limit: 4, windowStartMs: now, windowMs: 90_000 },
      ],
      now + 1_000,
    );
    expect(outcome).toEqual({
      kind: 'limited',
      limit: 4,
      remaining: 0,
      retryAfterSeconds: 89,
    });
  });

  test('waits at least one second', () => {
    const outcome = decideRateLimit(
      [{ count: 2, limit: 1, windowStartMs: now, windowMs: 1_000 }],
      now + 999,
    );
    expect(outcome.kind).toBe('limited');
    if (outcome.kind === 'limited') {
      expect(outcome.retryAfterSeconds).toBe(1);
    }
  });
});

describe('rate limit rules', () => {
  test('challenge and login rules are per IP and global, not per wallet', () => {
    expect(
      challengeRateLimitRules('203.0.113.5').map((rule) => rule.bucket),
    ).toEqual(['challenge:global:all', 'challenge:ip:203.0.113.5']);
    expect(
      loginRateLimitRules('203.0.113.5').map((rule) => rule.bucket),
    ).toEqual(['login:global:all', 'login:ip:203.0.113.5']);
  });

  test('anonymous votes do not share buckets with a signed-in stake address', () => {
    const anon = voteRateLimitRules('203.0.113.5').map((rule) => rule.bucket);
    const signedIn = voteRateLimitRules('203.0.113.5', 'stake1uqexample').map(
      (rule) => rule.bucket,
    );
    expect(anon).toEqual(['vote:anon:global:all', 'vote:anon:ip:203.0.113.5']);
    expect(signedIn).toEqual([
      'vote:global:all',
      'vote:ip:203.0.113.5',
      'vote:stake:stake1uqexample',
    ]);
  });

  test('hashes buckets that would not fit the column', () => {
    const stake = 's'.repeat(300);
    const [stakeRule] = voteRateLimitRules('203.0.113.5', stake).filter(
      (rule) =>
        rule.bucket.startsWith('h:') || rule.bucket.startsWith('vote:stake'),
    );
    expect(stakeRule.bucket.startsWith('h:')).toBe(true);
    expect(stakeRule.bucket.length).toBeLessThanOrEqual(255);
  });

  test('reads a positive integer override and ignores invalid values', () => {
    vi.stubEnv('RATE_LIMIT_CHALLENGE_IP_MAX', '40');
    expect(readPositiveInt('RATE_LIMIT_CHALLENGE_IP_MAX')).toBe(40);

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('RATE_LIMIT_CHALLENGE_IP_MAX', '0');
    expect(readPositiveInt('RATE_LIMIT_CHALLENGE_IP_MAX')).toBe(600);
    resetRateLimitEnvWarningsForTests();
    vi.stubEnv('RATE_LIMIT_CHALLENGE_IP_MAX', 'nope');
    expect(readPositiveInt('RATE_LIMIT_CHALLENGE_IP_MAX')).toBe(600);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
