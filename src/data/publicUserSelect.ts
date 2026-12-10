import type { Prisma } from '@prisma/client';

/**
 * Columns safe to send to anonymous visitors.
 * Email is intentionally omitted. Coordinator routes opt in via coordinatorUserSelect.
 */
export const publicUserSelect = {
  id: true,
  is_convention_organizer: true,
  is_delegate: true,
  is_alternate: true,
  workshop_id: true,
  name: true,
  wallet_address: true,
} satisfies Prisma.userSelect;

export const coordinatorUserSelect = {
  ...publicUserSelect,
  email: true,
} satisfies Prisma.userSelect;
