import { server } from '@/../__mocks__/server';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, test } from 'vitest';

import type { User, Workshop } from '@/types';
import { MobileRepresentativeCard } from '@/components/representatives/mobileRepresentativeCard';

const representatives: User[] = [
  {
    id: '3',
    is_convention_organizer: false,
    is_delegate: true,
    is_alternate: false,
    workshop_id: '2',
    name: 'Jack Jackson',
    wallet_address: 'stake-jack',
  },
  {
    id: '4',
    is_convention_organizer: false,
    is_delegate: false,
    is_alternate: true,
    workshop_id: '2',
    name: 'Robert Robertson',
    wallet_address: 'stake-rob',
  },
];

const workshops: Workshop[] = [
  {
    id: '2',
    name: 'Chicago, IL',
    delegate_id: '3',
    alternate_id: '4',
    active_voter_id: '3',
  },
];

test('mobile representative card reads delegate and alternate from the representatives list', async () => {
  server.use(
    http.get('/api/getUser/*', () => {
      return HttpResponse.json({
        user: {
          id: '999',
          name: 'Fetched User',
          is_convention_organizer: false,
          is_delegate: true,
          is_alternate: false,
          workshop_id: '2',
          wallet_address: 'stake-fetched',
        },
        message: 'Found user',
      });
    }),
  );

  const user = userEvent.setup();
  render(
    <MobileRepresentativeCard
      representative={representatives[0]}
      representatives={representatives}
      workshops={workshops}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Jack Jackson' }));

  expect(screen.getAllByText('Jack Jackson').length).toBeGreaterThan(0);
  expect(screen.getByText('Robert Robertson')).toBeDefined();
  expect(screen.getByText('Chicago, IL')).toBeDefined();
  expect(screen.getByText('Delegate')).toBeDefined();
  expect(screen.queryByText('Fetched User')).toBeNull();
});
