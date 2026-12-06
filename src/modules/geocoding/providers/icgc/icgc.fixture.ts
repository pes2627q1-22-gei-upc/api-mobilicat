import type { IcgcFeature, IcgcProperties } from './icgc-response.interface';

// Real ICGC features (November 2026), without the fields we do not read.

export const ADDRESS: IcgcFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [2.1748235, 41.40318757] },
  properties: {
    layer: 'address',
    nom: 'Carrer de Mallorca',
    municipi: 'Barcelona',
    portal: '401',
    codi_postal: '08013',
    etiqueta: 'Carrer de Mallorca 401, Barcelona',
  },
};

export const STREET: IcgcFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [2.27547074, 41.71865911] },
  properties: {
    layer: 'address',
    nom: 'Carrer de Jordi Sants i Sabrafen, Metge',
    municipi: 'Figaró-Montmany',
    portal: '',
    codi_postal: '08590',
    etiqueta:
      'Carrer de Jordi Sants i Sabrafen, Metge, Figaró-Montmany (Figaró) - [primer portal]',
  },
};

export const LOCALITY: IcgcFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [2.17361257, 41.40543449] },
  properties: {
    layer: 'topo1',
    nom: 'la Sagrada Família',
    municipi: 'Barcelona',
    etiqueta: 'la Sagrada Família, Barcelona',
    distancia: 0.21,
  },
};

export const PLACE: IcgcFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [2.17431637, 41.40356268] },
  properties: {
    layer: 'topo2',
    nom: 'la Sagrada Família',
    municipi: 'Barcelona',
    etiqueta: 'la Sagrada Família, Barcelona',
    distancia: 0.01,
  },
};

export const ROAD_KM: IcgcFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [1.90750462, 41.78388114] },
  properties: { layer: 'pk', etiqueta: 'C-25 143.0' },
};

/** A feature as ICGC returns it, with another layer and extra values. */
export function feature(
  layer: string,
  etiqueta: string,
  extra: IcgcProperties = {},
  coordinates: unknown = [2.17, 41.39],
): IcgcFeature {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: { layer, etiqueta, nom: etiqueta, ...extra },
  };
}
