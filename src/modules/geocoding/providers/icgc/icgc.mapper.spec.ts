import { GeocodingResultType } from '../../enums/geocoding-result-type.enum';
import {
  ADDRESS,
  feature,
  LOCALITY,
  PLACE,
  ROAD_KM,
  STREET,
} from './icgc.fixture';
import {
  ICGC_LAYERS,
  isIcgcFeature,
  interleaveByLayer,
  layersFor,
  toGeocodingResult,
} from './icgc.mapper';

describe('toGeocodingResult', () => {
  it('maps an address with its number', () => {
    expect(toGeocodingResult(ADDRESS)).toEqual({
      id: expect.stringMatching(/^icgc:[\w-]{16}$/),
      type: GeocodingResultType.ADDRESS,
      name: 'Carrer de Mallorca 401',
      label: 'Carrer de Mallorca 401, Barcelona',
      municipality: 'Barcelona',
      postalCode: '08013',
      lon: 2.1748235,
      lat: 41.40318757,
    });
  });

  it('maps an address without number as a street, without the suffix', () => {
    expect(toGeocodingResult(STREET)).toMatchObject({
      type: GeocodingResultType.STREET,
      name: 'Carrer de Jordi Sants i Sabrafen, Metge',
      label:
        'Carrer de Jordi Sants i Sabrafen, Metge, Figaró-Montmany (Figaró)',
    });
  });

  it('maps topo1 to a locality and topo2 to a place, with the distance in meters', () => {
    expect(toGeocodingResult(LOCALITY)).toMatchObject({
      type: GeocodingResultType.LOCALITY,
      name: 'la Sagrada Família',
      distance: 210,
    });
    expect(toGeocodingResult(PLACE)).toMatchObject({
      type: GeocodingResultType.PLACE,
      distance: 10,
    });
  });

  it('maps a kilometre point, which has no municipality', () => {
    expect(toGeocodingResult(ROAD_KM)).toMatchObject({
      type: GeocodingResultType.ROAD_KM,
      name: 'C-25 143.0',
      label: 'C-25 143.0',
      municipality: null,
      postalCode: null,
    });
  });

  it('turns the "-" ICGC uses for unknown values into null', () => {
    expect(
      toGeocodingResult(
        feature('topo2', 'Coll de Pal', { municipi: '-', codi_postal: '' }),
      ),
    ).toMatchObject({ municipality: null, postalCode: null });
  });

  it.each(['0', '8013', 'Barcelona'])(
    'drops the postal code %j, which is not one',
    (codi_postal) => {
      expect(
        toGeocodingResult(feature('address', 'Carrer X', { codi_postal })),
      ).toMatchObject({ postalCode: null });
    },
  );

  it('gives the same id to the same result and another to a different one', () => {
    const id = toGeocodingResult(ADDRESS)?.id;
    expect(toGeocodingResult(structuredClone(ADDRESS))?.id).toBe(id);
    expect(toGeocodingResult(LOCALITY)?.id).not.toBe(id);
  });

  it.each([
    ['an unknown layer', feature('tops', 'Montserrat')],
    ['no geometry', { ...ADDRESS, geometry: null }],
    [
      'coordinates that are not numbers',
      feature('topo2', 'X', {}, ['2', '41']),
    ],
    ['no coordinates', feature('topo2', 'X', {}, null)],
    ['a single coordinate', feature('topo2', 'X', {}, [2.17])],
    ['an empty label', feature('topo2', ' ')],
    ['no properties', { geometry: ADDRESS.geometry }],
    ['properties that are a string', { ...ADDRESS, properties: 'address' }],
    ['a geometry that is a string', { ...ADDRESS, geometry: 'POINT(2 41)' }],
    ['a numeric label', feature('topo2', 'X', { etiqueta: 5 })],
    ['a label that is an object', feature('topo2', 'X', { etiqueta: {} })],
    [
      'a label that is only the suffix',
      feature('address', ' - [primer portal]'),
    ],
  ])('drops a feature with %s', (_, input) => {
    expect(toGeocodingResult(input)).toBeNull();
  });
});

describe('layersFor', () => {
  it('asks every layer when no type is given', () => {
    expect(layersFor(undefined)).toEqual(ICGC_LAYERS);
    expect(layersFor([])).toEqual(ICGC_LAYERS);
  });

  it('asks the layers of the types, once each', () => {
    expect(
      layersFor([
        GeocodingResultType.STREET,
        GeocodingResultType.ROAD_KM,
        GeocodingResultType.ADDRESS,
      ]),
    ).toEqual(['address', 'pk']);
  });
});

describe('interleaveByLayer', () => {
  it('takes one result of each layer in turn, keeping their order', () => {
    const a1 = feature('address', 'a1');
    const a2 = feature('address', 'a2');
    const a3 = feature('address', 'a3');
    const t1 = feature('topo1', 't1');
    const p1 = feature('topo2', 'p1');
    const p2 = feature('topo2', 'p2');

    expect(interleaveByLayer([a1, a2, a3, t1, p1, p2])).toEqual([
      a1,
      t1,
      p1,
      a2,
      p2,
      a3,
    ]);
    expect(interleaveByLayer([])).toEqual([]);
  });

  it('groups features whose properties are not an object together', () => {
    const odd = { ...ADDRESS, properties: 42 };
    const a1 = feature('address', 'a1');

    expect(interleaveByLayer([a1, odd])).toEqual([a1, odd]);
  });
});

describe('isIcgcFeature', () => {
  it('accepts any object and nothing else', () => {
    expect(isIcgcFeature(ADDRESS)).toBe(true);
    expect(isIcgcFeature({})).toBe(true);
    for (const value of [null, undefined, 42, 'Feature', [ADDRESS]]) {
      expect(isIcgcFeature(value)).toBe(false);
    }
  });
});
