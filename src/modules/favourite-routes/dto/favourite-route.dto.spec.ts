import { validateQuery } from '../../../common/validation/validate-query.testing';
import { TimePreference } from '../../../database/enums';
import { Weekday } from '../enums/weekday.enum';
import { CreateFavouriteRouteDto } from './create-favourite-route.dto';
import { UpdateFavouriteRouteDto } from './update-favourite-route.dto';

const validate = <T>(dto: new () => T, body: Record<string, unknown>) =>
  validateQuery(dto, body as Record<string, string>);

const walk = {
  mode: 'WALK',
  startTime: 1795590000000,
  endTime: 1795590300000,
  from: { lat: 41.3851, lon: 2.1734 },
  to: { lat: 41.3866, lon: 2.1689, stop: { gtfsId: 'fgc:PC' } },
};

const rail = {
  mode: 'RAIL',
  startTime: 1795590300000,
  endTime: 1795591200000,
  from: { lat: 41.3866, lon: 2.1689, stop: { gtfsId: 'fgc:PC' } },
  to: { lat: 41.4721, lon: 2.0866, stop: { gtfsId: 'fgc:SC' } },
  trip: { gtfsId: 'fgc:S1-0815' },
};

const body = {
  name: 'Casa → Feina',
  itinerary: { legs: [walk, rail] },
  weekdays: [Weekday.MONDAY, Weekday.FRIDAY],
  targetTime: '08:30',
  timePreference: TimePreference.ARRIVE_BY,
};

const withLeg = (leg: Record<string, unknown>) => ({
  ...body,
  itinerary: { legs: [{ ...walk, ...leg }] },
});

describe('CreateFavouriteRouteDto', () => {
  it('accepts a valid body', async () => {
    const { value, errors } = await validate(CreateFavouriteRouteDto, body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('cleans the name', async () => {
    const { value } = await validate(CreateFavouriteRouteDto, {
      ...body,
      name: '  Casa \n →  Feina ',
    });

    expect(value?.name).toBe('Casa → Feina');
  });

  it.each([[''], ['   '], ['x'.repeat(51)], [42], [undefined]])(
    'rejects the name %p',
    async (name) => {
      const { errors } = await validate(CreateFavouriteRouteDto, {
        ...body,
        name,
      });

      expect(errors).toBeDefined();
    },
  );

  it.each([[[]], [['monday', 'monday']], [['lunes']], ['monday'], [undefined]])(
    'rejects the weekdays %p',
    async (weekdays) => {
      const { errors } = await validate(CreateFavouriteRouteDto, {
        ...body,
        weekdays,
      });

      expect(errors).toBeDefined();
    },
  );

  it.each([['8:30'], ['24:00'], ['08:60'], ['08:30:00'], [830]])(
    'rejects the target time %p',
    async (targetTime) => {
      const { errors } = await validate(CreateFavouriteRouteDto, {
        ...body,
        targetTime,
      });

      expect(errors).toEqual(['targetTime must be HH:MM']);
    },
  );

  it('accepts the first and last minute of the day', async () => {
    for (const targetTime of ['00:00', '23:59']) {
      const { errors } = await validate(CreateFavouriteRouteDto, {
        ...body,
        targetTime,
      });
      expect(errors).toBeUndefined();
    }
  });

  it('rejects an unknown time preference', async () => {
    const { errors } = await validate(CreateFavouriteRouteDto, {
      ...body,
      timePreference: 'WHENEVER',
    });

    expect(errors).toBeDefined();
  });

  it('rejects a missing or empty itinerary', async () => {
    for (const itinerary of [undefined, {}, { legs: [] }]) {
      const { errors } = await validate(CreateFavouriteRouteDto, {
        ...body,
        itinerary,
      });
      expect(errors).toBeDefined();
    }
  });

  it('rejects more than 20 legs', async () => {
    const { errors } = await validate(CreateFavouriteRouteDto, {
      ...body,
      itinerary: { legs: Array.from({ length: 21 }, () => walk) },
    });

    expect(errors).toBeDefined();
  });

  it.each([
    [{ mode: 'TELEPORT' }],
    [{ startTime: -1 }],
    [{ endTime: 1.5 }],
    [{ from: undefined }],
    [{ to: { lat: 48.8566, lon: 2.3522 } }],
    [{ from: { lat: 91, lon: 2.17 } }],
    [{ to: { lat: 41.38, lon: 2.17, stop: { gtfsId: 'PC' } } }],
    [{ trip: { gtfsId: 'fgc: S1' } }],
    [{ to: { lat: 41.38, lon: 2.17, vehicleRentalStation: { stationId: 1 } } }],
  ])('rejects the leg %p', async (leg) => {
    const { errors } = await validate(CreateFavouriteRouteDto, withLeg(leg));

    expect(errors).toBeDefined();
  });

  it('says which leg is wrong', async () => {
    const { errors } = await validate(CreateFavouriteRouteDto, {
      ...body,
      itinerary: { legs: [walk, { ...rail, trip: { gtfsId: 'S1' } }] },
    });

    expect(errors).toEqual([
      'itinerary.legs.1.trip.gtfsId must be an OpenTripPlanner id (feedId:id)',
    ]);
  });

  it('drops unknown fields, inside the itinerary too', async () => {
    const { value } = await validate(CreateFavouriteRouteDto, {
      ...body,
      userId: 'someone-else',
      itinerary: {
        duration: 1200,
        legs: [{ ...walk, legGeometry: { points: 'abc' } }],
      },
    });

    expect(value).not.toHaveProperty('userId');
    expect(value?.itinerary).not.toHaveProperty('duration');
    expect(value?.itinerary.legs[0]).not.toHaveProperty('legGeometry');
  });
});

describe('UpdateFavouriteRouteDto', () => {
  it('accepts any single field', async () => {
    for (const field of [
      { name: 'Feina' },
      { weekdays: [Weekday.SUNDAY] },
      { targetTime: '10:00' },
      { timePreference: TimePreference.DEPART_AT },
    ]) {
      expect((await validate(UpdateFavouriteRouteDto, field)).errors).toBe(
        undefined,
      );
    }
  });

  it('still validates the fields sent', async () => {
    expect(
      (await validate(UpdateFavouriteRouteDto, { name: '' })).errors,
    ).toBeDefined();
    expect(
      (await validate(UpdateFavouriteRouteDto, { weekdays: [] })).errors,
    ).toBeDefined();
    expect(
      (await validate(UpdateFavouriteRouteDto, { targetTime: '25:00' })).errors,
    ).toBeDefined();
  });

  it('does not let the itinerary change', async () => {
    const { value } = await validate(UpdateFavouriteRouteDto, {
      itinerary: body.itinerary,
    });

    expect(value).not.toHaveProperty('itinerary');
  });
});
