/**
 * @vitest-environment node
 *
 * Opt-in check against Postgres. Run with RATE_LIMIT_INTEGRATION=1 and a
 * DATABASE_URL that points at an empty local database. The default test run
 * does not connect.
 */
import { afterAll, describe, expect, test } from 'vitest';

const enabled = process.env.RATE_LIMIT_INTEGRATION === '1';

describe.skipIf(!enabled)('rate limit against Postgres', () => {
  afterAll(async () => {
    const { prisma } = await import('@/db');
    await prisma.rate_limit.deleteMany({
      where: { bucket: { startsWith: 'itest:' } },
    });
    await prisma.challenge.deleteMany({
      where: {
        OR: [
          { id: { startsWith: 'expired-' } },
          { id: { startsWith: 'fresh-' } },
        ],
      },
    });
    await prisma.$disconnect();
  });

  test('increments inside a window, resets after it, and deletes expired rows', async () => {
    const { checkRateLimit } = await import('@/lib/rateLimit');
    const { prisma } = await import('@/db');
    const bucket = `itest:${Date.now()}`;
    const rule = { bucket, limit: 2, windowMs: 60_000 };
    const start = 1_700_000_000_000;

    const first = await checkRateLimit([rule], start);
    const second = await checkRateLimit([rule], start + 1_000);
    const third = await checkRateLimit([rule], start + 2_000);
    expect(first).toMatchObject({ kind: 'ok', remaining: 1 });
    expect(second).toMatchObject({ kind: 'ok', remaining: 0 });
    expect(third).toMatchObject({ kind: 'limited', retryAfterSeconds: 58 });

    const reset = await checkRateLimit([rule], start + 60_000);
    expect(reset).toMatchObject({ kind: 'ok', remaining: 1 });

    const stored = await prisma.rate_limit.findUnique({ where: { bucket } });
    expect(stored?.count).toBe(1);
    expect(stored?.window_start).toBe(BigInt(start + 60_000));

    await checkRateLimit(
      [{ bucket: 'itest:other', limit: 5, windowMs: 1_000 }],
      start + 120_000,
    );
    const expired = await prisma.rate_limit.findUnique({ where: { bucket } });
    expect(expired).toBeNull();
  });

  test('creating a challenge removes rows whose lifetime has elapsed', async () => {
    const { prisma } = await import('@/db');
    const { createSingleUseChallenge, CHALLENGE_TTL_MS } = await import(
      '@/lib/challenges'
    );
    const now = 1_700_000_000_000;
    await prisma.challenge.create({
      data: { id: `expired-${now}`, expire_time: BigInt(now - 1) },
    });
    await prisma.challenge.create({
      data: { id: `fresh-${now}`, expire_time: BigInt(now + 30_000) },
    });

    const id = await createSingleUseChallenge(now);
    try {
      const remaining = await prisma.challenge.findMany({
        where: {
          id: { in: [`expired-${now}`, `fresh-${now}`, id] },
        },
      });
      expect(remaining.map((row) => row.id).sort()).toEqual(
        [`fresh-${now}`, id].sort(),
      );
      const created = remaining.find((row) => row.id === id);
      expect(created?.expire_time).toBe(BigInt(now + CHALLENGE_TTL_MS));
    } finally {
      await prisma.challenge.delete({ where: { id } });
    }
  });
});
