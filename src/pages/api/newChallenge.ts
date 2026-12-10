import type { NextApiRequest, NextApiResponse } from 'next';
import * as Sentry from '@sentry/nextjs';

import {
  createSingleUseChallenge,
  deleteExpiredChallenges,
} from '@/lib/challenges';
import { getClientIp } from '@/lib/getClientIp';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  challengeRateLimitRules,
  RATE_LIMIT_MESSAGE,
  RATE_LIMIT_UNAVAILABLE_MESSAGE,
  rejectIfRateLimited,
} from '@/lib/rateLimitPolicy';

/**
 * Generates a unique challenge to include with signature for Cardano.
 * The challenge is single-use and expires after 60 seconds.
 * @param req - NextApiRequest
 * @param res - NextApiResponse
 * @returns The challenge
 */
export default async function newChallenge(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<void | NextApiResponse> {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res
        .status(405)
        .json({ challenge: null, message: 'Method not allowed' });
    }

    const outcome = await checkRateLimit(
      challengeRateLimitRules(getClientIp(req)),
    );
    if (
      rejectIfRateLimited(res, outcome, {
        limited: { challenge: null, message: RATE_LIMIT_MESSAGE },
        unavailable: {
          challenge: null,
          message: RATE_LIMIT_UNAVAILABLE_MESSAGE,
        },
      })
    ) {
      if (outcome.kind === 'limited') {
        try {
          await deleteExpiredChallenges();
        } catch (error) {
          Sentry.captureException(error);
        }
      }
      return;
    }

    const challenge = await createSingleUseChallenge();
    return res.status(200).json({
      challenge: challenge,
      message: 'Challenge created successfully',
    });
  } catch (error) {
    Sentry.captureException(error);
    return res
      .status(500)
      .json({ challenge: null, message: 'Failed to generate challenge' });
  }
}
