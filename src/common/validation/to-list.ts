import type { TransformFnParams } from 'class-transformer';

/**
 * `@Transform` for a list query parameter. Accepts `modes=WALK,BIKE` and the
 * repeated form `modes=WALK&modes=BIKE`. Empty items are dropped, so
 * `modes=` is an empty list for `@ArrayNotEmpty`.
 */
export const toList = ({ value }: TransformFnParams): unknown => {
  if (value === undefined) return value;
  const items: unknown[] = Array.isArray(value) ? value : [value];
  return items.flatMap((item) =>
    typeof item === 'string'
      ? item
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s !== '')
      : [item],
  );
};
