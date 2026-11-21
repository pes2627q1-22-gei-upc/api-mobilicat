/**
 * Decodes a Google encoded polyline (precision 5) into GeoJSON
 * `[longitude, latitude]` positions. Malformed input stops at the last whole
 * point.
 */
export function decodePolyline(encoded: string): [number, number][] {
  const positions: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;

  const next = (): number | null => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      if (index >= encoded.length) return null;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };

  while (index < encoded.length) {
    const dLat = next();
    const dLon = next();
    if (dLat === null || dLon === null) break;
    lat += dLat;
    lon += dLon;
    positions.push([lon / 1e5, lat / 1e5]);
  }
  return positions;
}
