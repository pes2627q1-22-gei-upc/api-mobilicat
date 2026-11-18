import { validateQuery } from '../validation/validate-query.testing';
import { RouteQueryDto } from './route-query.dto';

const BARCELONA = { fromLat: '41.3851', fromLon: '2.1734' };
const GIRONA = { toLat: '41.9794', toLon: '2.8214' };

describe('RouteQueryDto', () => {
  it('accepts two points in Catalonia', async () => {
    const { value } = await validateQuery(RouteQueryDto, {
      ...BARCELONA,
      ...GIRONA,
    });
    expect(value).toEqual({
      fromLat: 41.3851,
      fromLon: 2.1734,
      toLat: 41.9794,
      toLon: 2.8214,
    });
  });

  it('requires both points', async () => {
    const { errors } = await validateQuery(RouteQueryDto, BARCELONA);
    expect(errors).toEqual([
      'toLat must be a latitude string or number',
      'toLon must be a longitude string or number',
    ]);
  });

  it('rejects fromLat=abc naming the parameter', async () => {
    const { errors } = await validateQuery(RouteQueryDto, {
      ...BARCELONA,
      ...GIRONA,
      fromLat: 'abc',
    });
    expect(errors).toEqual(['fromLat must be a latitude string or number']);
  });

  it('rejects a destination outside Catalonia', async () => {
    const { errors } = await validateQuery(RouteQueryDto, {
      ...BARCELONA,
      toLat: '40.4168',
      toLon: '-3.7038',
    });
    expect(errors).toEqual([
      'toLat and toLon must be inside the service area (Catalonia)',
    ]);
  });
});
