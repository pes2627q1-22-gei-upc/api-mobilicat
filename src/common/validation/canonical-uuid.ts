import { Transform } from 'class-transformer';

/** Lowercases a string (other values are left for the validators). */
export function canonicalUuid(value: unknown): unknown {
  return typeof value === 'string' ? value.toLowerCase() : value;
}

/**
 * Lowercases a UUID in a body before it is validated. Postgres returns UUIDs
 * in lowercase, so ids compared as strings (maps, responses) then always
 * match. Use it next to @IsUUID().
 */
export const CanonicalUuid = (): PropertyDecorator =>
  Transform(({ value }) => canonicalUuid(value));
