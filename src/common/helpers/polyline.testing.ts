function encodeValue(value: number): string {
  let rest = value < 0 ? ~(value << 1) : value << 1;
  let encoded = '';
  while (rest >= 0x20) {
    encoded += String.fromCharCode((0x20 | (rest & 0x1f)) + 63);
    rest >>= 5;
  }
  return encoded + String.fromCharCode(rest + 63);
}

export function encodePolyline(positions: [number, number][]): string {
  let lat = 0;
  let lon = 0;
  let encoded = '';
  for (const [positionLon, positionLat] of positions) {
    const nextLat = Math.round(positionLat * 1e5);
    const nextLon = Math.round(positionLon * 1e5);
    encoded += encodeValue(nextLat - lat) + encodeValue(nextLon - lon);
    lat = nextLat;
    lon = nextLon;
  }
  return encoded;
}

export function winding(
  length: number,
  from: [number, number] = [2.05, 41.35],
): [number, number][] {
  return Array.from({ length }, (_, i) => [
    from[0] + i * 0.00002,
    from[1] + Math.sin(i / 40) * 0.01 + Math.sin(i / 3) * 0.00001,
  ]);
}
