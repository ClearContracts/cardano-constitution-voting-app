const MAX_POSTGRES_BIGINT = BigInt('9223372036854775807');

/**
 * Checks that a route param or request body field is a usable database ID before it reaches BigInt() or Prisma
 * @param id - The raw ID from the request (route params are strings; JSON bodies can hold any type)
 * @returns True only if id is a string of 1-19 decimal digits that fits in a Postgres BIGINT, false otherwise
 */
export function isValidId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    /^\d{1,19}$/.test(id) &&
    BigInt(id) <= MAX_POSTGRES_BIGINT
  );
}
