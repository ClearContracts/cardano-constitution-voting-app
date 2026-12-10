import type { NextApiRequest } from 'next';

/**
 * Client address used as a rate-limit bucket.
 *
 * This app is hosted on Vercel, which can run many instances and which
 * appends to `x-forwarded-for` after any value the caller sent. Prefer the
 * headers Vercel sets itself. Fall back to the last `x-forwarded-for` hop
 * (the address the closest proxy appended) and then the socket address.
 */
export function getClientIp(req: NextApiRequest): string {
  const vercelForwarded = firstHeaderValue(
    req.headers['x-vercel-forwarded-for'],
  );
  const vercelIp = firstHop(vercelForwarded);
  if (vercelIp) return normalizeIp(vercelIp);

  const realIp = firstHeaderValue(req.headers['x-real-ip']);
  if (realIp) return normalizeIp(realIp);

  const forwarded = firstHeaderValue(req.headers['x-forwarded-for']);
  const proxyHop = lastHop(forwarded);
  if (proxyHop) return normalizeIp(proxyHop);

  const remote = req.socket?.remoteAddress;
  if (remote) return normalizeIp(remote);

  return 'unknown';
}

function firstHeaderValue(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function firstHop(value: string | undefined): string {
  if (!value) return '';
  return cleanToken(value.split(',')[0] ?? '');
}

function lastHop(value: string | undefined): string {
  if (!value) return '';
  const parts = value
    .split(',')
    .map((part) => cleanToken(part))
    .filter((part) => part.length > 0);
  return parts[parts.length - 1] ?? '';
}

function cleanToken(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

function normalizeIp(value: string): string {
  const cleaned = cleanToken(value);
  if (!cleaned) return 'unknown';
  if (cleaned.startsWith('::ffff:')) return cleaned.slice('::ffff:'.length);
  return cleaned;
}
