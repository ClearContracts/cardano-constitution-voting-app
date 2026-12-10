import type { NextApiRequest, NextApiResponse } from 'next';
import getCoordinatorRepresentatives from '@/pages/api/getCoordinatorRepresentatives';
import * as Sentry from '@sentry/nextjs';
import { getServerSession } from 'next-auth';
import { beforeEach, expect, test, vi } from 'vitest';

import { coordinatorRepresentativesDto } from '@/data/coordinatorRepresentativesDto';
import { checkIfCO } from '@/lib/checkIfCO';

vi.mock('next-auth', () => ({
  getServerSession: vi.fn(),
}));

vi.mock('@/pages/api/auth/[...nextauth]', () => ({
  authOptions: {},
}));

vi.mock('@/lib/checkIfCO', () => ({
  checkIfCO: vi.fn(),
}));

vi.mock('@/data/coordinatorRepresentativesDto', () => ({
  coordinatorRepresentativesDto: vi.fn(),
}));

vi.mock('@sentry/nextjs', () => ({
  captureException: vi.fn(),
}));

const organizer = {
  id: '1',
  is_convention_organizer: true,
  is_delegate: false,
  is_alternate: false,
  workshop_id: '1',
  name: 'Organizer',
  wallet_address: 'stake1organizer',
  email: 'organizer@example.com',
};

interface MockResponse {
  statusCode: number;
  body: unknown;
  headers: Record<string, string | string[]>;
  setHeader: (key: string, value: string | string[]) => MockResponse;
  status: (code: number) => MockResponse;
  json: (payload: unknown) => MockResponse;
}

function createRes(): MockResponse {
  const res: MockResponse = {
    statusCode: 200,
    body: undefined,
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

beforeEach(() => {
  vi.mocked(getServerSession).mockReset();
  vi.mocked(checkIfCO).mockReset();
  vi.mocked(coordinatorRepresentativesDto).mockReset();
  vi.mocked(Sentry.captureException).mockReset();
});

test('anonymous callers do not receive representative emails', async () => {
  vi.mocked(getServerSession).mockResolvedValue(null);
  const res = createRes();

  await getCoordinatorRepresentatives(
    { method: 'GET' } as NextApiRequest,
    res as unknown as NextApiResponse,
  );

  expect(res.statusCode).toBe(401);
  expect(res.body).toEqual([]);
  expect(res.headers['Cache-Control']).toBe('private, no-store');
  expect(coordinatorRepresentativesDto).not.toHaveBeenCalled();
});

test('signed-in non-organizers do not receive representative emails', async () => {
  vi.mocked(getServerSession).mockResolvedValue({
    expires: '1',
    user: {
      stakeAddress: 'stake1delegate',
      walletName: 'nami',
      isCoordinator: false,
      isDelegate: true,
      isAlternate: false,
      name: 'Delegate',
    },
  });
  vi.mocked(checkIfCO).mockResolvedValue(false);
  const res = createRes();

  await getCoordinatorRepresentatives(
    { method: 'GET' } as NextApiRequest,
    res as unknown as NextApiResponse,
  );

  expect(res.statusCode).toBe(401);
  expect(res.body).toEqual([]);
  expect(checkIfCO).toHaveBeenCalledWith('stake1delegate');
  expect(coordinatorRepresentativesDto).not.toHaveBeenCalled();
});

test('convention organizers receive emails', async () => {
  vi.mocked(getServerSession).mockResolvedValue({
    expires: '1',
    user: {
      stakeAddress: 'stake1organizer',
      walletName: 'eternl',
      isCoordinator: true,
      isDelegate: false,
      isAlternate: false,
      name: 'Organizer',
    },
  });
  vi.mocked(checkIfCO).mockResolvedValue(true);
  vi.mocked(coordinatorRepresentativesDto).mockResolvedValue([organizer]);
  const res = createRes();

  await getCoordinatorRepresentatives(
    { method: 'GET' } as NextApiRequest,
    res as unknown as NextApiResponse,
  );

  expect(res.statusCode).toBe(200);
  expect(res.body).toEqual([organizer]);
  expect(res.headers['Cache-Control']).toBe('private, no-store');
});

test('rejects methods other than GET', async () => {
  const res = createRes();

  await getCoordinatorRepresentatives(
    { method: 'POST' } as NextApiRequest,
    res as unknown as NextApiResponse,
  );

  expect(res.statusCode).toBe(405);
  expect(res.body).toEqual([]);
  expect(res.headers.Allow).toBe('GET');
  expect(getServerSession).not.toHaveBeenCalled();
});
