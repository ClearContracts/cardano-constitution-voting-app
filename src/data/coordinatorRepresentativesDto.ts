import { prisma } from '@/db';

import type { CoordinatorUser } from '@/types';
import { toCoordinatorUser } from '@/lib/toPublicUser';

import { coordinatorUserSelect } from './publicUserSelect';

type RepsWithEmail = CoordinatorUser[];

/**
 * Gets every representative, including email, for convention organizers.
 * @returns An array of representatives with email
 */
export async function coordinatorRepresentativesDto(): Promise<RepsWithEmail> {
  const users = await prisma.user.findMany({
    select: coordinatorUserSelect,
  });

  return users.map((user) => toCoordinatorUser(user));
}
