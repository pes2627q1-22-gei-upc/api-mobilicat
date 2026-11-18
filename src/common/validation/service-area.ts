import { registerDecorator, type ValidationOptions } from 'class-validator';

export const SERVICE_AREA = {
  minLat: 40.3,
  maxLat: 43.1,
  minLon: -0.05,
  maxLon: 3.55,
} as const;

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** True if the point is inside SERVICE_AREA. */
export function isInServiceArea(lat: number, lon: number): boolean {
  return (
    lat >= SERVICE_AREA.minLat &&
    lat <= SERVICE_AREA.maxLat &&
    lon >= SERVICE_AREA.minLon &&
    lon <= SERVICE_AREA.maxLon
  );
}

export function IsInServiceArea(
  lonProperty: string,
  options?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isInServiceArea',
      target: target.constructor,
      propertyName: propertyName as string,
      constraints: [lonProperty],
      options: {
        message: ({ property, constraints }) =>
          `${property} and ${constraints[0] as string} must be inside the ` +
          'service area (Catalonia)',
        ...options,
      },
      validator: {
        validate(lat: unknown, args): boolean {
          const point = args?.object as Record<string, unknown> | undefined;
          const lon = point?.[lonProperty];
          if (!isFiniteNumber(lat) || !isFiniteNumber(lon)) return true;
          if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return true;
          return isInServiceArea(lat, lon);
        },
      },
    });
  };
}
