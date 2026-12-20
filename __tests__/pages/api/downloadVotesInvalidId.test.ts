/**
 * @vitest-environment node
 */
import type { NextApiRequest, NextApiResponse } from 'next';
import downloadPollVotes from '@/pages/api/downloadPollVotes';
import downloadUserVotes from '@/pages/api/downloadUserVotes';
import * as Sentry from '@sentry/nextjs';
import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('@sentry/nextjs', () => ({
  captureException: vi.fn(),
}));

vi.mock('@/db', () => ({
  prisma: {},
}));

type MockResponse = NextApiResponse & { statusCode?: number; body?: unknown };

function mockRes(): MockResponse {
  const res = {
    statusCode: undefined as number | undefined,
    body: undefined as unknown,
    setHeader() {
      return res;
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      return res;
    },
  };
  return res as unknown as MockResponse;
}

function postReq(body: unknown): NextApiRequest {
  return { method: 'POST', body } as unknown as NextApiRequest;
}

beforeEach(() => {
  vi.clearAllMocks();
});

test.each(['abc', undefined, 42, { id: '1' }])(
  'downloadPollVotes returns 400 for pollId %j',
  async (pollId) => {
    const res = mockRes();
    await downloadPollVotes(postReq({ pollId }), res);
    expect(res.statusCode).toBe(400);
    expect(Sentry.captureException).not.toHaveBeenCalled();
  },
);

test.each(['abc', undefined, 42, { id: '1' }])(
  'downloadUserVotes returns 400 for userId %j',
  async (userId) => {
    const res = mockRes();
    await downloadUserVotes(postReq({ userId }), res);
    expect(res.statusCode).toBe(400);
    expect(Sentry.captureException).not.toHaveBeenCalled();
  },
);
