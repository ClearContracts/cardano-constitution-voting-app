/**
 * @vitest-environment node
 */
import type { NextApiRequest } from 'next';
import { describe, expect, test } from 'vitest';

import { isCredentialSignInAttempt } from '@/lib/isCredentialSignInAttempt';

function request(method: string, nextauth?: string | string[]): NextApiRequest {
  return {
    method,
    query: { nextauth },
  } as unknown as NextApiRequest;
}

describe('isCredentialSignInAttempt', () => {
  test('matches the credential callback and sign-in posts', () => {
    expect(
      isCredentialSignInAttempt(request('POST', ['callback', 'credentials'])),
    ).toBe(true);
    expect(
      isCredentialSignInAttempt(request('POST', ['signin', 'credentials'])),
    ).toBe(true);
  });

  test('ignores session reads, sign-out, and other providers', () => {
    expect(isCredentialSignInAttempt(request('GET', ['session']))).toBe(false);
    expect(isCredentialSignInAttempt(request('POST', ['signout']))).toBe(false);
    expect(
      isCredentialSignInAttempt(request('GET', ['callback', 'credentials'])),
    ).toBe(false);
    expect(
      isCredentialSignInAttempt(request('POST', ['callback', 'google'])),
    ).toBe(false);
    expect(isCredentialSignInAttempt(request('POST'))).toBe(false);
  });
});
