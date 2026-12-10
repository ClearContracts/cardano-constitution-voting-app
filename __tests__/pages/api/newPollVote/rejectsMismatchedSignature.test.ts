import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/db';
import newPollVote from '@/pages/api/newPollVote';
import { getServerSession } from 'next-auth';
import { beforeEach, expect, test, vi } from 'vitest';

import { verifyWallet } from '@/lib/verifyWallet';
import {
  buildSignedVotePayload,
  signedVoteMismatchMessage,
} from '@/lib/voteMessage';

vi.mock('@/db', () => ({
  prisma: {
    user: { findFirst: vi.fn() },
    workshop: { findFirst: vi.fn() },
    poll: { findFirst: vi.fn() },
    poll_vote: { upsert: vi.fn() },
  },
}));

vi.mock('next-auth', () => ({
  getServerSession: vi.fn(),
}));

vi.mock('@/pages/api/auth/[...nextauth]', () => ({
  authOptions: {},
}));

vi.mock('@/lib/verifyWallet', () => ({
  verifyWallet: vi.fn(),
}));

vi.mock('@sentry/nextjs', () => ({
  captureException: vi.fn(),
}));

const stakeAddress = 'stake1u9exampleaddress';
const challenge = 'ab10cd34ef567890';
const timestamp = '12/10/2026, 8:46:00 AM';

const poll = {
  id: BigInt(7),
  name: 'Article 1, section 2',
  hashedText: 'abc123',
  link: 'https://example.com/constitution?x=1,2',
  status: 'voting',
  is_archived: false,
};

const identity = {
  stakeAddress,
  pollName: poll.name,
  pollId: poll.id.toString(),
  hashedText: poll.hashedText,
  link: poll.link,
  vote: 'yes',
};

type MockResponse = NextApiResponse & { body?: unknown; statusCode: number };

function createResponse(): MockResponse {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    setHeader: vi.fn(),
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

function createRequest(vote: string, payload: string): NextApiRequest {
  return {
    method: 'POST',
    body: {
      pollId: poll.id.toString(),
      vote,
      signature: {
        signature: {
          payload,
          signedMessage: { signature: 'sig', key: 'key' },
        },
        challenge: { challenge },
      },
    },
  } as NextApiRequest;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerSession).mockResolvedValue({
    user: { stakeAddress },
  } as never);
  vi.mocked(verifyWallet).mockResolvedValue(true);
  vi.mocked(prisma.user.findFirst).mockResolvedValue({
    id: BigInt(10),
    is_delegate: true,
    is_alternate: false,
    workshop_id: BigInt(3),
    wallet_address: stakeAddress,
  } as never);
  vi.mocked(prisma.workshop.findFirst).mockResolvedValue({
    id: BigInt(3),
    name: 'Buenos Aires',
    active_voter_id: BigInt(10),
  } as never);
  vi.mocked(prisma.poll.findFirst).mockResolvedValue(poll as never);
  vi.mocked(prisma.poll_vote.upsert).mockResolvedValue({} as never);
});

test('records a vote when the signed payload matches the submission', async () => {
  const payload = buildSignedVotePayload(identity, timestamp, challenge);
  const res = createResponse();

  await newPollVote(createRequest('yes', payload), res);

  expect(res.statusCode).toBe(200);
  expect(res.body).toEqual({ success: true, message: 'Vote recorded' });
  expect(prisma.poll_vote.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      create: expect.objectContaining({
        poll_id: BigInt(7),
        vote: 'yes',
        hashed_message: payload,
      }),
    }),
  );
});

test('does not store a vote when the signed vote differs from the submission', async () => {
  const payload = buildSignedVotePayload(
    { ...identity, vote: 'yes' },
    timestamp,
    challenge,
  );
  const res = createResponse();

  await newPollVote(createRequest('no', payload), res);

  expect(res.statusCode).toBe(400);
  expect(res.body).toEqual({
    success: false,
    message: signedVoteMismatchMessage.vote,
  });
  expect(prisma.poll_vote.upsert).not.toHaveBeenCalled();
});

test('does not store a vote when the signed poll differs from the submission', async () => {
  const payload = buildSignedVotePayload(
    { ...identity, pollId: '8', pollName: 'Other article' },
    timestamp,
    challenge,
  );
  const res = createResponse();

  await newPollVote(createRequest('yes', payload), res);

  expect(res.statusCode).toBe(400);
  expect(res.body).toEqual({
    success: false,
    message: signedVoteMismatchMessage.poll,
  });
  expect(prisma.poll_vote.upsert).not.toHaveBeenCalled();
});

test('rejects an invalid wallet signature before recording a vote', async () => {
  vi.mocked(verifyWallet).mockResolvedValue(false);
  const payload = buildSignedVotePayload(identity, timestamp, challenge);
  const res = createResponse();

  await newPollVote(createRequest('yes', payload), res);

  expect(res.statusCode).toBe(401);
  expect(res.body).toEqual({
    success: false,
    message: 'Invalid signature.',
  });
  expect(prisma.poll_vote.upsert).not.toHaveBeenCalled();
});

test('does not store a vote signed for a different wallet', async () => {
  const payload = buildSignedVotePayload(
    { ...identity, stakeAddress: 'stake1u9someoneelse' },
    timestamp,
    challenge,
  );
  const res = createResponse();

  await newPollVote(createRequest('yes', payload), res);

  expect(res.statusCode).toBe(400);
  expect(res.body).toEqual({
    success: false,
    message: signedVoteMismatchMessage.voter,
  });
  expect(prisma.poll_vote.upsert).not.toHaveBeenCalled();
});
