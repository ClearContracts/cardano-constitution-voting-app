import type { CoordinatorUser, User } from '@/types';

export const PUBLIC_USER_KEYS = [
  'id',
  'is_convention_organizer',
  'is_delegate',
  'is_alternate',
  'workshop_id',
  'name',
  'wallet_address',
] as const;

type IdLike = bigint | string | number;

export interface PublicUserSource {
  id: IdLike;
  is_convention_organizer: boolean;
  is_delegate: boolean;
  is_alternate: boolean;
  workshop_id: IdLike;
  name: string;
  wallet_address: string;
}

/**
 * Builds the public user shape. Extra database columns, including email, are dropped.
 */
export function toPublicUser(user: PublicUserSource): User {
  return {
    id: user.id.toString(),
    is_convention_organizer: user.is_convention_organizer,
    is_delegate: user.is_delegate,
    is_alternate: user.is_alternate,
    workshop_id: user.workshop_id.toString(),
    name: user.name,
    wallet_address: user.wallet_address,
  };
}

/**
 * Builds the coordinator user shape. Only email is added on top of the public fields.
 */
export function toCoordinatorUser(
  user: PublicUserSource & { email: string },
): CoordinatorUser {
  return {
    ...toPublicUser(user),
    email: user.email,
  };
}
