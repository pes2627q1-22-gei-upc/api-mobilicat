import { isInServiceArea } from './service-area';

describe('isInServiceArea', () => {
  it.each([
    ['Barcelona', 41.3851, 2.1734],
    ['Girona', 41.9794, 2.8214],
    ['Lleida', 41.6176, 0.62],
    ['Tarragona', 41.1189, 1.2445],
    ['La Sénia (south-west corner)', 40.6333, 0.2833],
    ['Portbou (north-east corner)', 42.4258, 3.1586],
    ['Andorra la Vella (margin)', 42.5063, 1.5218],
  ])('accepts %s', (_name, lat, lon) => {
    expect(isInServiceArea(lat, lon)).toBe(true);
  });

  it.each([
    ['Madrid', 40.4168, -3.7038],
    ['Valencia', 39.4699, -0.3763],
    ['Palma', 39.5696, 2.6502],
    ['Toulouse', 43.6047, 1.4442],
    ['Null Island', 0, 0],
  ])('rejects %s', (_name, lat, lon) => {
    expect(isInServiceArea(lat, lon)).toBe(false);
  });
});
