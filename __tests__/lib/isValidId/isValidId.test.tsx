import { expect, test } from 'vitest';

import { isValidId } from '@/lib/isValidId';

test.each(['0', '1', '42', '9223372036854775807'])(
  'accepts valid ID %j',
  (id) => {
    expect(isValidId(id)).toBe(true);
  },
);

test.each([
  'abc',
  '1.5',
  '1e3',
  'null',
  'undefined',
  '',
  ' 1',
  '-1',
  '0x1f',
  '9223372036854775808',
  '99999999999999999999',
])('rejects invalid ID %j', (id) => {
  expect(isValidId(id)).toBe(false);
});

// JSON request bodies can carry any type, not just strings
test.each([undefined, null, 42, 1.5, true, {}, ['1']])(
  'rejects non-string ID %j',
  (id) => {
    expect(isValidId(id)).toBe(false);
  },
);
