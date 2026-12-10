/**
 * @vitest-environment node
 */
import type { NextApiRequest } from 'next';
import { describe, expect, test } from 'vitest';

import { getClientIp } from '@/lib/getClientIp';

function request(
  headers: Record<string, string>,
  remoteAddress?: string,
): NextApiRequest {
  return {
    headers,
    socket: { remoteAddress },
  } as NextApiRequest;
}

describe('getClientIp', () => {
  test('uses the Vercel client address ahead of a caller-supplied forwarded header', () => {
    const ip = getClientIp(
      request({
        'x-vercel-forwarded-for': '203.0.113.9, 10.0.0.4',
        'x-real-ip': '198.51.100.8',
        'x-forwarded-for': '1.2.3.4, 203.0.113.9',
      }),
    );
    expect(ip).toBe('203.0.113.9');
  });

  test('uses x-real-ip when Vercel did not set its own header', () => {
    const ip = getClientIp(
      request({
        'x-real-ip': '198.51.100.8',
        'x-forwarded-for': '1.2.3.4',
      }),
    );
    expect(ip).toBe('198.51.100.8');
  });

  test('uses the last forwarded hop when only x-forwarded-for is present', () => {
    const ip = getClientIp(
      request({
        'x-forwarded-for': '1.2.3.4, 192.0.2.20',
      }),
    );
    expect(ip).toBe('192.0.2.20');
  });

  test('falls back to the socket address and strips an IPv4-mapped prefix', () => {
    const ip = getClientIp(request({}, '::ffff:127.0.0.1'));
    expect(ip).toBe('127.0.0.1');
  });

  test('shares one bucket when no address is available', () => {
    expect(getClientIp(request({}))).toBe('unknown');
  });
});
