const MAX_POSTGRES_BIGINT = BigInt('9223372036854775807');

/**
 * Checks that a route param is a usable database ID before it reaches BigInt() or Prisma
 * @param id - The raw ID string from the request
 * @returns True only if id is 1-19 decimal digits and fits in a Postgres BIGINT, false otherwise
 */
export function isValidId(id: string): boolean {
  return /^\d{1,19}$/.test(id) && BigInt(id) <= MAX_POSTGRES_BIGINT;
}
