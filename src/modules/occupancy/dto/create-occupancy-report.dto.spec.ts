import { validateQuery } from '../../../common/validation/validate-query.testing';
import {
  MAX_JOURNEY_ID_LENGTH,
  MAX_VEHICLE_ID_LENGTH,
} from '../occupancy.constants';
import { CreateOccupancyReportDto } from './create-occupancy-report.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe, with nulls already parsed
const validate = (body: Record<string, unknown>) =>
  validateQuery(CreateOccupancyReportDto, body as Record<string, string>);

describe('CreateOccupancyReportDto', () => {
  // As the app sends it: every key, with null for the missing ones
  const body = {
    agencyId: '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01',
    routeId: '8d2b1c3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
    journeyId: null,
    vehicleId: null,
    stopId: null,
    level: 'FULL',
  };

  it('accepts null for the fields the app does not know', async () => {
    const { value, errors } = await validate(body);
    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('accepts a body with every field', async () => {
    const full = {
      ...body,
      journeyId: 'VDF8MjAyNi0xMi0xMw',
      vehicleId: 'V-7',
      stopId: '5f0c6f4e-8a51-4a5e-9c34-0b8f2e6f7a11',
    };
    const { value, errors } = await validate(full);
    expect(errors).toBeUndefined();
    expect(value).toEqual(full);
  });

  it('accepts a body without the optional fields', async () => {
    const { agencyId, routeId, level } = body;
    const { errors } = await validate({ agencyId, routeId, level });
    expect(errors).toBeUndefined();
  });

  it.each(['EMPTY', 'MODERATE', 'FULL'])('accepts level %s', async (level) => {
    const { errors } = await validate({ ...body, level });
    expect(errors).toBeUndefined();
  });

  it('lowercases the ids', async () => {
    const { value } = await validate({
      ...body,
      routeId: body.routeId.toUpperCase(),
    });
    expect(value?.routeId).toBe(body.routeId);
  });

  it('cleans the control characters of vehicleId', async () => {
    // Postgres rejects a NUL
    const { value } = await validate({ ...body, vehicleId: 'V-7\0' });
    expect(value?.vehicleId).toBe('V-7');
  });

  it.each([
    ['agencyId', null],
    ['agencyId', ''],
    ['routeId', null],
    ['routeId', 'L1'],
    ['stopId', 'S1'],
    ['journeyId', 7],
    ['journeyId', 'x'.repeat(MAX_JOURNEY_ID_LENGTH + 1)],
    ['vehicleId', 7],
    ['vehicleId', 'x'.repeat(MAX_VEHICLE_ID_LENGTH + 1)],
    ['level', null],
    ['level', 'full'],
    ['level', 'CROWDED'],
  ])('rejects %s = %p', async (field, value) => {
    const { errors } = await validate({ ...body, [field]: value });
    expect(errors).toEqual(
      expect.arrayContaining([expect.stringContaining(field)]),
    );
  });
});
