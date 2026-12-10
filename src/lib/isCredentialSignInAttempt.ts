import type { NextApiRequest } from 'next';

/**
 * True only for the NextAuth request that checks a wallet signature.
 * Session reads, CSRF, and sign-out stay unlimited so a busy page cannot
 * lock a delegate out of an existing session.
 */
export function isCredentialSignInAttempt(req: NextApiRequest): boolean {
  if (req.method !== 'POST') return false;
  const parts = req.query?.nextauth;
  if (!Array.isArray(parts)) return false;
  const [action, provider] = parts;
  return (
    provider === 'credentials' && (action === 'callback' || action === 'signin')
  );
}
