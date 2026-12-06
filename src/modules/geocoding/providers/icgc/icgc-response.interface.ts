/**
 * Response of the ICGC geocoder (`/cerca`, `/autocompletar`, `/invers`): a
 * GeoJSON FeatureCollection in WGS 84. Only the fields we read are listed.
 * Every value is `unknown`: it is not our data, so each one is checked before
 * it is used (see icgc.mapper.ts).
 * Docs: https://eines.icgc.cat/geocodificador/api-docs/
 */
export interface IcgcFeatureCollection {
  type?: unknown;
  /** Should be an array of features; any entry may be malformed. */
  features?: unknown;
}

/** An entry of `features` known to be an object; its fields are unchecked. */
export interface IcgcFeature {
  type?: unknown;
  /** `{ type: 'Point', coordinates: [lon, lat] }` */
  geometry?: unknown;
  /** IcgcProperties, if it is an object. */
  properties?: unknown;
}

/** Layers of the ICGC geocoder we use. */
export type IcgcLayer = 'address' | 'topo1' | 'topo2' | 'pk';

export interface IcgcProperties {
  layer?: unknown;
  /** Full text to display, e.g. `Carrer de Mallorca 401, Barcelona`. */
  etiqueta?: unknown;
  /** Name of the street or of the place. */
  nom?: unknown;
  /** Address number; `""` for a whole street. */
  portal?: unknown;
  /** `"-"` or missing when unknown. */
  municipi?: unknown;
  codi_postal?: unknown;
  /** Kilometres to the focus point or to the reverse point. */
  distancia?: unknown;
}
