import { prisma } from '@/db';

import type { User } from '@/types';
import { toPublicUser } from '@/lib/toPublicUser';

import { publicUserSelect } from './publicUserSelect';

/**
 * Gets and formats public user data for a single user.
 * Email is not included.
 * @param userId - The ID of the user
 * @returns The user data, null if error encountered
 */
export async function userDto(userId: string): Promise<User | null> {
  const user = await prisma.user.findUnique({
    where: {
      id: BigInt(userId),
    },
    select: publicUserSelect,
  });

  if (!user) {
    return null;
  }

  return toPublicUser(user);
}
