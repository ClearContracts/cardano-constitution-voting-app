/**
 * @vitest-environment node
 */
import * as Sentry from '@sentry/nextjs';
import { beforeEach, expect, test, vi } from 'vitest';

import { verifyChallenge } from '@/lib/verifyChallenge';
import { verifyWallet } from '@/lib/verifyWallet';

vi.mock('@sentry/nextjs', () => ({
  captureException: vi.fn(),
}));

vi.mock('@/lib/verifyChallenge', () => ({
  verifyChallenge: vi.fn().mockResolvedValue(true),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

const valid = {
  payload: 'Sign in with challenge abc',
  signature: 'a1b2',
  key: 'c3d4',
  challenge: 'abc',
  stakeAddress: 'stake1u0000',
};

test.each([
  ['missing key', { ...valid, key: undefined }],
  ['missing signature', { ...valid, signature: undefined }],
  ['non-hex key', { ...valid, key: 'zz' }],
  ['odd-length signature', { ...valid, signature: 'abc' }],
  ['empty payload', { ...valid, payload: '' }],
  ['missing challenge', { ...valid, challenge: undefined }],
  ['missing stake address', { ...valid, stakeAddress: undefined }],
])(
  'returns false without reporting to Sentry for %s',
  async (_label, input) => {
    const result = await verifyWallet(
      input.payload as string,
      {
        signature: input.signature as string,
        key: input.key as string,
      },
      input.challenge as string,
      input.stakeAddress as string,
    );

    expect(result).toBe(false);
    expect(verifyChallenge).not.toHaveBeenCalled();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  },
);
