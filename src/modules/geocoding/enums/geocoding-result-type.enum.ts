/** What a geocoding result is, independent of the provider. */
export enum GeocodingResultType {
  ADDRESS = 'ADDRESS',
  STREET = 'STREET',
  LOCALITY = 'LOCALITY',
  PLACE = 'PLACE',
  ROAD_KM = 'ROAD_KM',
}

export const GEOCODING_RESULT_TYPE_DESCRIPTIONS: Readonly<
  Record<GeocodingResultType, string>
> = {
  [GeocodingResultType.ADDRESS]: 'A street address with its number',
  [GeocodingResultType.STREET]:
    'A whole street, placed at its first address number',
  [GeocodingResultType.LOCALITY]:
    'A municipality, a neighbourhood or another populated place',
  [GeocodingResultType.PLACE]:
    'Any other named place: a building, a station, a park, a mountain...',
  [GeocodingResultType.ROAD_KM]: 'A kilometre point of a road (`C-25 143.0`)',
};
