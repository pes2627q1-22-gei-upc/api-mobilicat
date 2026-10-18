import type { ValueTransformer } from 'typeorm';

/**
 * Colors are stored as 0xRRGGBBAA in a `bigint` column (0xFFFFFFFF does not
 * fit in `integer`). node-postgres returns `bigint` as a string.
 */
export const colorTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value == null ? value : Number(value)),
};
