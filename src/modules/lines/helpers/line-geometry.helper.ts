import { decodePolyline } from '../../../common/helpers/polyline.helper';
import {
  roundPositions,
  simplifyLine,
} from '../../../common/helpers/simplify-line.helper';
import type { LineGeometryFeatureDto } from '../dto/line-geometry-response.dto';
import type { OtpPattern } from '../interfaces/otp-pattern.interface';
import { directionOf } from './otp-pattern.helper';

type Position = [number, number];

function stopPositionsOf(pattern: OtpPattern): Position[] {
  return pattern.stops.flatMap((stop) =>
    typeof stop.lon === 'number' && typeof stop.lat === 'number'
      ? [[stop.lon, stop.lat] as Position]
      : [],
  );
}

export function toLineGeometryFeature(
  pattern: OtpPattern,
): LineGeometryFeatureDto | null {
  const points = pattern.patternGeometry?.points;
  let positions = points ? decodePolyline(points) : [];
  const approximate = positions.length < 2;
  if (approximate) positions = stopPositionsOf(pattern);

  const coordinates = roundPositions(simplifyLine(positions));
  if (coordinates.length < 2) return null;

  const direction = directionOf(pattern);
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates },
    properties: {
      directionId: direction === null ? null : direction === 1,
      tripHeadsign: pattern.headsign,
      approximate,
    },
  };
}
