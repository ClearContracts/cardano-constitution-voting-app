import { prisma } from '@/db';

import type { User } from '@/types';
import { toPublicUser } from '@/lib/toPublicUser';

import { publicUserSelect } from './publicUserSelect';

/**
 * Gets and formats all delegates and alternates in the DB for public pages.
 * Email is not included.
 * @returns An array of Representatives
 */
export async function representativesDto(): Promise<User[]> {
  const users = await prisma.user.findMany({
    select: publicUserSelect,
  });

  return users.map((user) => toPublicUser(user));
}
