/**
 * @vitest-environment node
 */
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/db';
import newChallenge from '@/pages/api/newChallenge';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { RATE_LIMIT_MESSAGE } from '@/lib/rateLimitPolicy';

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

type MockResponse = NextApiResponse & {
  statusCode?: number;
  body?: unknown;
  headers: Record<string, string>;
};

type MutableResponse = {
  statusCode?: number;
  body?: unknown;
  headers: Record<string, string>;
  setHeader(key: string, value: string | number): MockResponse;
  status(code: number): MockResponse;
  json(payload: unknown): MockResponse;
};

function mockRes(): MockResponse {
  const res: MutableResponse = {
    headers: {},
    setHeader(key: string, value: string | number): MockResponse {
      res.headers[key] = String(value);
      return res as unknown as MockResponse;
    },
    status(code: number): MockResponse {
      res.statusCode = code;
      return res as unknown as MockResponse;
    },
    json(payload: unknown): MockResponse {
      res.body = payload;
      return res as unknown as MockResponse;
    },
  };
  return res as unknown as MockResponse;
}

function request(method: string): NextApiRequest {
  return {
    method,
    headers: { 'x-vercel-forwarded-for': '203.0.113.5' },
    socket: { remoteAddress: '10.0.0.8' },
  } as unknown as NextApiRequest;
}

describe('POST /api/newChallenge', () => {
  beforeEach(() => {
    vi.mocked(prisma.$queryRaw).mockReset();
    vi.mocked(prisma.challenge.create).mockClear();
    vi.mocked(prisma.challenge.deleteMany).mockClear();
  });

  test('creates a challenge when the caller is inside the limit', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      {
        bucket: 'challenge:global:all',
        count: 1,
        window_start: BigInt(Date.now()),
        window_ms: 60_000,
      },
      {
        bucket: 'challenge:ip:203.0.113.5',
        count: 1,
        window_start: BigInt(Date.now()),
        window_ms: 60_000,
      },
    ]);
    const res = mockRes();
    await newChallenge(request('POST'), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      message: 'Challenge created successfully',
    });
    expect(prisma.challenge.create).toHaveBeenCalledTimes(1);
    expect(prisma.challenge.deleteMany).toHaveBeenCalledTimes(1);
  });

  test('does not insert a row when the caller is over the limit', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      {
        bucket: 'challenge:global:all',
        count: 3_001,
        window_start: BigInt(Date.now()),
        window_ms: 60_000,
      },
      {
        bucket: 'challenge:ip:203.0.113.5',
        count: 1,
        window_start: BigInt(Date.now()),
        window_ms: 60_000,
      },
    ]);
    const res = mockRes();
    await newChallenge(request('POST'), res);
    expect(res.statusCode).toBe(429);
    expect(res.body).toEqual({
      challenge: null,
      message: RATE_LIMIT_MESSAGE,
    });
    expect(res.headers['Retry-After']).toBeTruthy();
    expect(prisma.challenge.create).not.toHaveBeenCalled();
    expect(prisma.challenge.deleteMany).toHaveBeenCalledTimes(1);
  });

  test('does not insert a row when the limiter cannot record the hit', async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error('db down'));
    const res = mockRes();
    await newChallenge(request('POST'), res);
    expect(res.statusCode).toBe(503);
    expect(prisma.challenge.create).not.toHaveBeenCalled();
  });

  test('rejects other methods before touching the limiter', async () => {
    const res = mockRes();
    await newChallenge(request('GET'), res);
    expect(res.statusCode).toBe(405);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
