import { expect, test } from 'vitest';

import {
  coordinatorUserSelect,
  publicUserSelect,
} from '@/data/publicUserSelect';
import {
  PUBLIC_USER_KEYS,
  toCoordinatorUser,
  toPublicUser,
} from '@/lib/toPublicUser';

const raw = {
  id: BigInt(12),
  is_convention_organizer: true,
  is_delegate: false,
  is_alternate: true,
  workshop_id: BigInt(4),
  name: 'Ada Lovelace',
  wallet_address: 'stake1abc',
  email: 'ada@example.com',
  internal_note: 'secret',
};

test('public user serialization drops email and any other field', () => {
  const pub = toPublicUser(raw);

  expect(pub).toEqual({
    id: '12',
    is_convention_organizer: true,
    is_delegate: false,
    is_alternate: true,
    workshop_id: '4',
    name: 'Ada Lovelace',
    wallet_address: 'stake1abc',
  });
  expect(Object.keys(pub).sort()).toEqual([...PUBLIC_USER_KEYS].sort());
  expect(JSON.stringify(pub)).not.toContain('ada@example.com');
  expect(JSON.stringify(pub)).not.toContain('secret');
  expect(Object.keys(publicUserSelect).sort()).toEqual(
    [...PUBLIC_USER_KEYS].sort(),
  );
  expect(publicUserSelect).not.toHaveProperty('email');
});

test('coordinator serialization keeps email and nothing else private', () => {
  const coordinator = toCoordinatorUser(raw);

  expect(coordinator.email).toBe('ada@example.com');
  expect(Object.keys(coordinator).sort()).toEqual(
    [...PUBLIC_USER_KEYS, 'email'].sort(),
  );
  expect(JSON.stringify(coordinator)).not.toContain('secret');
  expect(Object.keys(coordinatorUserSelect).sort()).toEqual(
    [...PUBLIC_USER_KEYS, 'email'].sort(),
  );
});
