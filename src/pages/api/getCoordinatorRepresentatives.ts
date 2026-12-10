// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from 'next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import * as Sentry from '@sentry/nextjs';
import { getServerSession } from 'next-auth';

import type { CoordinatorUser } from '@/types';
import { coordinatorRepresentativesDto } from '@/data/coordinatorRepresentativesDto';
import { checkIfCO } from '@/lib/checkIfCO';

type Data = CoordinatorUser[];

/**
 * Gets all delegates and alternates, including email, for convention organizers.
 * Anonymous callers and signed-in users who are not organizers receive no records.
 * @returns status - 200 if successful, 401 if the caller is not a convention organizer, 405 if the method is not GET, 500 on internal error
 * @returns CoordinatorUser[] - Representatives including email, or an empty array when the request is rejected
 */
export default async function getCoordinatorRepresentatives(
  req: NextApiRequest,
  res: NextApiResponse<Data>,
): Promise<void> {
  // Emails must not be stored by a shared cache.
  res.setHeader('Cache-Control', 'private, no-store');

  try {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json([]);
    }

    const session = await getServerSession(req, res, authOptions);
    if (!session) {
      return res.status(401).json([]);
    }

    const stakeAddress = session.user.stakeAddress;
    const isCO = await checkIfCO(stakeAddress);
    if (!isCO) {
      return res.status(401).json([]);
    }

    const users = await coordinatorRepresentativesDto();

    return res.status(200).json(users);
  } catch (error) {
    Sentry.captureException(error);
    return res.status(500).json([]);
  }
}
