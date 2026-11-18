import { validateQuery } from '../validation/validate-query.testing';
import { NEARBY_DEFAULT_RADIUS, NearbyQueryDto } from './nearby-query.dto';

describe('NearbyQueryDto', () => {
  it('accepts no point at all', async () => {
    const { value } = await validateQuery(NearbyQueryDto, {});
    expect(value).toEqual({ radius: NEARBY_DEFAULT_RADIUS });
  });

  it('converts a valid point to numbers', async () => {
    const { value } = await validateQuery(NearbyQueryDto, {
      lat: '41.3851',
      lon: '2.1734',
      radius: '300',
    });
    expect(value).toEqual({ lat: 41.3851, lon: 2.1734, radius: 300 });
  });

  it('rejects lat=abc naming the parameter', async () => {
    const { errors } = await validateQuery(NearbyQueryDto, {
      lat: 'abc',
      lon: '2.1734',
    });
    expect(errors).toEqual(['lat must be a latitude string or number']);
  });

  it('rejects lat=200 naming the parameter', async () => {
    const { errors } = await validateQuery(NearbyQueryDto, {
      lat: '200',
      lon: '2.1734',
    });
    expect(errors).toEqual(['lat must be a latitude string or number']);
  });

  it('rejects a lat without lon', async () => {
    const { errors } = await validateQuery(NearbyQueryDto, { lat: '41.38' });
    expect(errors).toEqual(['lon must be a longitude string or number']);
  });

  it('rejects a point outside Catalonia', async () => {
    const { errors } = await validateQuery(NearbyQueryDto, {
      lat: '40.4168',
      lon: '-3.7038',
    });
    expect(errors).toEqual([
      'lat and lon must be inside the service area (Catalonia)',
    ]);
  });

  it('rejects a radius out of range', async () => {
    const { errors } = await validateQuery(NearbyQueryDto, { radius: '0' });
    expect(errors).toEqual(['radius must not be less than 1']);
  });

  it('drops unknown parameters', async () => {
    const { value } = await validateQuery(NearbyQueryDto, { foo: 'bar' });
    expect(value).not.toHaveProperty('foo');
  });
});
