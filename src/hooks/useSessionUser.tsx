import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';

import { User } from '@/types';
import { getUser } from '@/lib/helpers/getUser';

/**
 * Looks up the signed-in user's record. Every component that calls this shares one cached
 * request per user id, so mounting the wallet button in several places fetches the user once.
 * @returns The signed-in user's record, or null when signed out or not found
 */
export function useSessionUser(): User | null {
  const session = useSession();
  const userId =
    session.status === 'authenticated' ? session.data.user.id : undefined;

  const { data } = useQuery({
    queryKey: ['sessionUser', userId],
    queryFn: async () => (await getUser(userId)).user,
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  return userId ? (data ?? null) : null;
}
