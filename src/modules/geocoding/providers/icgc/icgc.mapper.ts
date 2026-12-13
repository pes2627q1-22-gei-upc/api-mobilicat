import { createHash } from 'node:crypto';
import { GeocodingResultType } from '../../enums/geocoding-result-type.enum';
import type { GeocodingResult } from '../../interfaces/geocoding-provider.interface';
import type {
  IcgcFeature,
  IcgcLayer,
  IcgcProperties,
} from './icgc-response.interface';

const TYPE_OF_LAYER: Readonly<Record<IcgcLayer, GeocodingResultType>> = {
  address: GeocodingResultType.ADDRESS,
  topo1: GeocodingResultType.LOCALITY,
  topo2: GeocodingResultType.PLACE,
  pk: GeocodingResultType.ROAD_KM,
};

export const ICGC_LAYERS = Object.keys(TYPE_OF_LAYER) as IcgcLayer[];

const LAYER_OF_TYPE: Readonly<Record<GeocodingResultType, IcgcLayer>> = {
  [GeocodingResultType.ADDRESS]: 'address',
  [GeocodingResultType.STREET]: 'address',
  [GeocodingResultType.LOCALITY]: 'topo1',
  [GeocodingResultType.PLACE]: 'topo2',
  [GeocodingResultType.ROAD_KM]: 'pk',
};

/** ICGC layers that hold the given types; every layer without types. */
export function layersFor(
  types: readonly GeocodingResultType[] | undefined,
): IcgcLayer[] {
  if (!types?.length) return ICGC_LAYERS;
  const layers = new Set(types.map((type) => LAYER_OF_TYPE[type]));
  return ICGC_LAYERS.filter((layer) => layers.has(layer));
}

// A whole street ends its label with " - [primer portal]" (its first number)
const LABEL_SUFFIX = /\s*-\s*\[[^\]]*\]\s*$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An entry of `features` that can be read: any object (not null, not an array). */
export const isIcgcFeature = (value: unknown): value is IcgcFeature =>
  isObject(value);

/** The properties of a feature, or none if they are not an object. */
const propertiesOf = (feature: IcgcFeature): IcgcProperties =>
  isObject(feature.properties) ? feature.properties : {};

const isLayer = (layer: unknown): layer is IcgcLayer =>
  typeof layer === 'string' && Object.hasOwn(TYPE_OF_LAYER, layer);

const isCoordinate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const POSTAL_CODE = /^\d{5}$/;

/** Trimmed text, or null for missing, empty and the `"-"` ICGC uses. */
function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' || trimmed === '-' ? null : trimmed;
}

/**
 * One ICGC feature in our format, or null if it cannot be used (unknown
 * layer, no valid point or no text to show).
 */
export function toGeocodingResult(
  feature: IcgcFeature,
): GeocodingResult | null {
  const properties = propertiesOf(feature);
  const coordinates = isObject(feature.geometry)
    ? feature.geometry.coordinates
    : undefined;
  if (!isLayer(properties.layer) || !Array.isArray(coordinates)) return null;
  const [lon, lat] = coordinates as unknown[];
  if (!isCoordinate(lon) || !isCoordinate(lat)) return null;

  const etiqueta = text(properties.etiqueta);
  const label = etiqueta && text(etiqueta.replace(LABEL_SUFFIX, ''));
  if (!label) return null;

  let type = TYPE_OF_LAYER[properties.layer];
  let name = text(properties.nom) ?? label;
  if (type === GeocodingResultType.ADDRESS) {
    const portal = text(properties.portal);
    if (portal === null) type = GeocodingResultType.STREET;
    else name = `${name} ${portal}`;
  } else if (type === GeocodingResultType.ROAD_KM) {
    name = label;
  }

  const distance = properties.distancia;
  return {
    id: resultId(properties.layer, label, lon, lat),
    type,
    name,
    label,
    municipality: text(properties.municipi),
    // ICGC sends "0" for some streets
    postalCode: postalCode(properties.codi_postal),
    lon,
    lat,
    ...(isCoordinate(distance)
      ? { distance: Math.round(distance * 1000) }
      : {}),
  };
}

function postalCode(value: unknown): string | null {
  const code = text(value);
  return code !== null && POSTAL_CODE.test(code) ? code : null;
}

/** Nearest first; results without a distance go last. */
export function byDistance(a: GeocodingResult, b: GeocodingResult): number {
  if (a.distance === undefined) return b.distance === undefined ? 0 : 1;
  if (b.distance === undefined) return -1;
  return a.distance - b.distance;
}

// ICGC gives no id, so one is made from what identifies the result
function resultId(
  layer: IcgcLayer,
  label: string,
  lon: number,
  lat: number,
): string {
  const hash = createHash('sha1')
    .update(`${layer}|${label}|${lon}|${lat}`)
    .digest('base64url')
    .slice(0, 16);
  return `icgc:${hash}`;
}

/**
 * ICGC returns up to `size` results *per layer*, one layer after the other.
 * Takes the first of each layer, then the second... so that no layer pushes
 * the others out of a short list. The order inside a layer is kept.
 */
export function interleaveByLayer(
  features: readonly IcgcFeature[],
): IcgcFeature[] {
  const groups = new Map<unknown, IcgcFeature[]>();
  for (const feature of features) {
    const layer = propertiesOf(feature).layer;
    const group = groups.get(layer);
    if (group) group.push(feature);
    else groups.set(layer, [feature]);
  }
  const interleaved: IcgcFeature[] = [];
  const longest = Math.max(0, ...[...groups.values()].map((g) => g.length));
  for (let i = 0; i < longest; i++) {
    for (const group of groups.values()) {
      if (i < group.length) interleaved.push(group[i]);
    }
  }
  return interleaved;
}
