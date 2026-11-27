import { validateQuery } from '../../../common/validation/validate-query.testing';
import { IncidentStatus } from '../enums/incident-status.enum';
import { CreateIncidentDto } from './create-incident.dto';
import { ListIncidentsQueryDto } from './list-incidents-query.dto';
import { UpdateIncidentDto } from './update-incident.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe
const validate = <T>(dto: new () => T, body: Record<string, unknown>) =>
  validateQuery(dto, body as Record<string, string>);

const LINE = 'a1b2c3d4-0000-4000-8000-000000000001';
const STOP = 'b2c3d4e5-0000-4000-8000-000000000002';

describe('CreateIncidentDto', () => {
  const body = {
    type: 'DELAY',
    description: 'Retraso de 15 minutos',
    routeId: LINE,
  };

  it('accepts a line incident', async () => {
    const { value, errors } = await validate(CreateIncidentDto, body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('accepts a stop incident with dates', async () => {
    const stopBody = {
      type: 'SERVICE_CUT',
      description: 'Parada cerrada por obras',
      stopId: STOP,
      startsAt: '2026-11-27T12:00:00+01:00',
      endsAt: '2026-11-27T14:00:00Z',
    };
    const { value, errors } = await validate(CreateIncidentDto, stopBody);

    expect(errors).toBeUndefined();
    expect(value).toEqual(stopBody);
  });

  it('accepts a line and a stop', async () => {
    const { errors } = await validate(CreateIncidentDto, {
      ...body,
      stopId: STOP,
    });

    expect(errors).toBeUndefined();
  });

  it('rejects an incident with neither line nor stop', async () => {
    const { errors } = await validate(CreateIncidentDto, {
      type: 'DELAY',
      description: 'Retraso',
    });

    expect(errors).toEqual(
      expect.arrayContaining(['routeId or stopId is required']),
    );
  });

  it('rejects an unknown type', async () => {
    const { errors } = await validate(CreateIncidentDto, {
      ...body,
      type: 'ALIENS',
    });

    expect(errors).toBeDefined();
  });

  it('cleans the description', async () => {
    const { value } = await validate(CreateIncidentDto, {
      ...body,
      description: '  Retraso \n\t largo ',
    });

    expect(value?.description).toBe('Retraso largo');
  });

  it.each([
    ['empty', '   '],
    ['too long', 'a'.repeat(501)],
  ])('rejects a description %s', async (_, description) => {
    const { errors } = await validate(CreateIncidentDto, {
      ...body,
      description,
    });

    expect(errors).toBeDefined();
  });

  it('lowercases the ids', async () => {
    const { value } = await validate(CreateIncidentDto, {
      ...body,
      routeId: LINE.toUpperCase(),
      stopId: STOP.toUpperCase(),
    });

    expect(value).toMatchObject({ routeId: LINE, stopId: STOP });
  });

  it.each([
    ['malformed', 'mañana'],
    ['without a UTC offset', '2026-11-27T12:00:00'],
    ['null', null],
  ])('rejects a start %s', async (_, startsAt) => {
    const { errors } = await validate(CreateIncidentDto, {
      ...body,
      startsAt,
    });

    expect(errors).toBeDefined();
  });

  it('drops unknown fields such as the source or the author', async () => {
    const { value } = await validate(CreateIncidentDto, {
      ...body,
      source: 'OFFICIAL',
      userId: LINE,
    });

    expect(value).toEqual(body);
  });
});

describe('UpdateIncidentDto', () => {
  it('accepts an empty body', async () => {
    const { value, errors } = await validate(UpdateIncidentDto, {});

    expect(errors).toBeUndefined();
    expect(value).toEqual({});
  });

  it('does not let the place or the start change', async () => {
    const { value } = await validate(UpdateIncidentDto, {
      routeId: LINE,
      stopId: STOP,
      startsAt: '2026-11-27T12:00:00Z',
      endsAt: '2026-11-27T13:00:00Z',
    });

    expect(value).toEqual({ endsAt: '2026-11-27T13:00:00Z' });
  });

  it.each([['type'], ['description'], ['endsAt']])(
    'rejects a null %s',
    async (field) => {
      const { errors } = await validate(UpdateIncidentDto, { [field]: null });

      expect(errors).toBeDefined();
    },
  );
});

describe('ListIncidentsQueryDto', () => {
  it('accepts no filters', async () => {
    const { value, errors } = await validate(ListIncidentsQueryDto, {});

    expect(errors).toBeUndefined();
    expect(value).toEqual({});
  });

  it('accepts every filter', async () => {
    const query = {
      routeId: LINE,
      stopId: STOP,
      type: 'DETOUR',
      status: IncidentStatus.SCHEDULED,
    };
    const { value, errors } = await validate(ListIncidentsQueryDto, query);

    expect(errors).toBeUndefined();
    expect(value).toEqual(query);
  });

  it.each([
    ['routeId', 'not-a-uuid'],
    ['stopId', 'not-a-uuid'],
    ['type', 'ALIENS'],
    ['status', 'DONE'],
  ])('rejects an invalid %s', async (field, wrong) => {
    const { errors } = await validate(ListIncidentsQueryDto, {
      [field]: wrong,
    });

    expect(errors).toBeDefined();
  });
});
