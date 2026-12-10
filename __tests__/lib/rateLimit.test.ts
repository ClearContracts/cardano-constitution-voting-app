/**
 * @vitest-environment node
 */
import { prisma } from '@/db';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { CHALLENGE_TTL_MS, createSingleUseChallenge } from '@/lib/challenges';
import { buildRateLimitUpsert, checkRateLimit } from '@/lib/rateLimit';

vi.mock('@sentry/nextjs', () => ({
  captureException: vi.fn(),
}));

vi.mock('@/db', () => ({
  prisma: {
    $executeRaw: vi.fn().mockResolvedValue(0),
    $queryRaw: vi.fn(),
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    challenge: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue({}),
    },
  },
}));

describe('buildRateLimitUpsert', () => {
  test('increments in one statement and does not delete in that statement', () => {
    const query = buildRateLimitUpsert(
      [{ bucket: 'challenge:ip:203.0.113.5', limit: 10, windowMs: 60_000 }],
      BigInt(1_700_000_000_000),
    );
    const text = query.strings.join(' ');
    expect(text).toContain('ON CONFLICT ("bucket")');
    expect(text).toContain('THEN "rate_limit"."count" + 1');
    expect(text).not.toContain('DELETE');
    expect(query.values).toContain('challenge:ip:203.0.113.5');
  });
});

describe('checkRateLimit', () => {
  beforeEach(() => {
    vi.mocked(prisma.$executeRaw).mockClear();
    vi.mocked(prisma.$queryRaw).mockReset();
  });

  test('allows the request that lands on the limit', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      {
        bucket: 'b',
        count: 2,
        window_start: BigInt(1_000),
        window_ms: 60_000,
      },
    ]);
    await expect(
      checkRateLimit([{ bucket: 'b', limit: 2, windowMs: 60_000 }], 1_000),
    ).resolves.toEqual({ kind: 'ok', limit: 2, remaining: 0 });
  });

  test('blocks the request that exceeds the limit', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      {
        bucket: 'b',
        count: 3,
        window_start: BigInt(1_000),
        window_ms: 60_000,
      },
    ]);
    await expect(
      checkRateLimit([{ bucket: 'b', limit: 2, windowMs: 60_000 }], 1_000),
    ).resolves.toMatchObject({
      kind: 'limited',
      retryAfterSeconds: 60,
    });
  });

  test('fails closed when the counter cannot be written', async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(
      new Error('relation missing'),
    );
    await expect(
      checkRateLimit([{ bucket: 'b', limit: 2, windowMs: 60_000 }], 1_000),
    ).resolves.toEqual({ kind: 'unavailable' });
  });
});

describe('createSingleUseChallenge', () => {
  test('deletes expired rows and inserts a challenge that lasts 60 seconds', async () => {
    const now = 1_700_000_000_000;
    const id = await createSingleUseChallenge(now);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(prisma.challenge.deleteMany).toHaveBeenCalledWith({
      where: { expire_time: { lt: BigInt(now) } },
    });
    expect(prisma.challenge.create).toHaveBeenCalledWith({
      data: {
        id,
        expire_time: BigInt(now + CHALLENGE_TTL_MS),
      },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
