import { prisma } from '@/db';

import { secureRandom } from '@/lib/secureRandom';

/** Single-use wallet challenges stay valid for 60 seconds. */
export const CHALLENGE_TTL_MS = 60_000;

/**
 * Removes challenges whose lifetime has elapsed.
 * Used challenges are deleted when they are verified. This sweep removes the
 * ones that were issued and never submitted, so the table cannot grow past
 * the challenges that are still inside their lifetime.
 */
export async function deleteExpiredChallenges(
  nowMs: number = Date.now(),
): Promise<void> {
  await prisma.challenge.deleteMany({
    where: {
      expire_time: { lt: BigInt(nowMs) },
    },
  });
}

/**
 * Inserts one challenge and deletes every challenge that has already expired.
 * The delete runs in the same transaction as the insert so a burst cannot
 * leave expired rows behind.
 */
export async function createSingleUseChallenge(
  nowMs: number = Date.now(),
): Promise<string> {
  const challenge = secureRandom(32);
  const expires = BigInt(nowMs + CHALLENGE_TTL_MS);
  await prisma.$transaction([
    prisma.challenge.deleteMany({
      where: {
        expire_time: { lt: BigInt(nowMs) },
      },
    }),
    prisma.challenge.create({
      data: {
        id: challenge,
        expire_time: expires,
      },
    }),
  ]);
  return challenge;
}
