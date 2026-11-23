import { type TransformFnParams } from 'class-transformer';
import { type ValidationOptions, registerDecorator } from 'class-validator';

/** A point of the query string, already parsed. */
export interface LatLon {
  lat: number;
  lon: number;
}

const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

/**
 * Parses "lat,lon" (decimal degrees, e.g. "41.3851,2.1734"). Returns null if
 * it is not two plain numbers or they are out of range.
 */
export function parseLatLon(value: unknown): LatLon | null {
  if (typeof value !== 'string') return null;
  const parts = value.split(',').map((part) => part.trim());
  if (parts.length !== 2 || !parts.every((p) => NUMBER_PATTERN.test(p))) {
    return null;
  }
  const [lat, lon] = parts.map(Number);
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

/**
 * class-transformer step: "lat,lon" becomes a LatLon. A malformed value is
 * left as it came so that @IsLatLon rejects it with a 400.
 */
export const toLatLon = ({ value }: TransformFnParams): unknown =>
  parseLatLon(value) ?? value;

function isLatLon(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const { lat, lon } = value as Partial<LatLon>;
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

/** Use after `@Transform(toLatLon)`. */
export function IsLatLon(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'isLatLon',
      target: target.constructor,
      propertyName: propertyName as string,
      options: {
        message: `${String(propertyName)} must be "lat,lon" in decimal degrees (lat -90 to 90, lon -180 to 180)`,
        ...options,
      },
      validator: { validate: isLatLon },
    });
}
