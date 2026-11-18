import { Transform } from 'class-transformer';

const CONTROL_CHARS = /\p{Cc}+/gu;
const SPACES = /\s+/g;

export function sanitizeText(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.replace(CONTROL_CHARS, ' ').replace(SPACES, ' ').trim();
}

/** Runs sanitizeText on the property before it is validated. */
export const SanitizeText = (): PropertyDecorator =>
  Transform(({ value }) => sanitizeText(value));
