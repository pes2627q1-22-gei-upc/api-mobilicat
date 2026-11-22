import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { encodeJourneyId } from '../../../common/helpers/journey-id.helper';
import { TRoute } from '../../../database/enums';
import { OtpItineraryDto } from '../../favourite-routes/dto/otp-itinerary.dto';
import { OTP_MODES } from '../../favourite-routes/enums/otp-mode.enum';
import type { RouteResponseDto } from '../dto/route-response.dto';
import type { TransitStretchResponseDto } from '../dto/stretch-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import { toRoute, UnsupportedItineraryError } from './itinerary.mapper';
import {
  DESTINATION,
  leg,
  lookup,
  METRO_ITINERARY,
  ORIGIN,
  place,
  UUID,
} from './otp-plan.fixture';

describe('toRoute', () => {
  describe('a walk, metro, walk itinerary', () => {
    const ids = lookup();
    const route = toRoute(METRO_ITINERARY, ids);
    const [walkIn, metro, walkOut] = route.stretches as [
      unknown,
      TransitStretchResponseDto,
      unknown,
    ] as TransitStretchResponseDto[];

    it('adds up the totals of its stretches', () => {
      expect(route).toMatchObject({
        startTime: '2026-11-19T15:16:30Z',
        endTime: '2026-11-19T15:32:11Z',
        durationSeconds: 941,
        distanceMeters: 454 + 2233 + 129,
        walkDistanceMeters: 454 + 129,
        transfers: 0,
      });
      expect(route.stretches.map((s) => [s.sequence, s.mode])).toEqual([
        [0, StretchMode.WALK],
        [1, StretchMode.PUBLIC_TRANSPORT],
        [2, StretchMode.WALK],
      ]);
    });

    it('leaves the requested points without a name', () => {
      expect(walkIn.from).toEqual({
        name: null,
        point: { type: 'Point', coordinates: [ORIGIN.lon, ORIGIN.lat] },
        stopId: null,
        stationId: null,
        otpStopId: null,
        otpStationId: null,
      });
      expect(walkOut.to.name).toBeNull();
      expect(walkIn.to).toMatchObject({
        name: 'Passeig de Gràcia',
        stopId: UUID.passeigDeGracia,
        otpStopId: 'tmb:1.213',
        otpStationId: null,
      });
    });

    it('gives the OTP mode of every stretch', () => {
      expect([walkIn.otpMode, metro.otpMode, walkOut.otpMode]).toEqual([
        'WALK',
        'SUBWAY',
        'WALK',
      ]);
    });

    it('gives the OTP ids of the stops and the trip', () => {
      expect(metro).toMatchObject({
        otpTripId: 'tmb:1.2.11795712',
        from: { otpStopId: 'tmb:1.213' },
        to: { otpStopId: 'tmb:1.216' },
      });
    });

    it('uses live times and keeps the scheduled ones', () => {
      expect(metro).toMatchObject({
        startTime: '2026-11-19T15:24:19Z',
        endTime: '2026-11-19T15:29:28Z',
        durationSeconds: 309,
        realtime: true,
        scheduledStartTime: '2026-11-19T15:23:19Z',
        scheduledEndTime: '2026-11-19T15:28:28Z',
      });
    });

    it('describes the line with our ids', () => {
      expect(metro).toMatchObject({
        transitMode: TRoute.SUBWAY,
        agencyId: UUID.tmb,
        agencyName: 'TMB',
        routeId: UUID.l2,
        lineShortName: 'L2',
        lineLongName: 'Paral·lel - Badalona Pompeu Fabra',
        color: '#93248F',
        textColor: '#FFFFFF',
        headsign: 'Badalona Pompeu Fabra',
        tripId: UUID.trip,
        journeyId: encodeJourneyId('1.2.11795712', '2026-11-19'),
        fromStopSequence: 4,
        toStopSequence: 7,
        numStops: 3,
      });
    });

    it('prefers the stop of the agency of the line', () => {
      // tmb:1.216 is a stop of two agencies in the database
      expect(metro.to.stopId).toBe(UUID.sagradaFamilia);
      expect(walkOut.from.stopId).toBe(UUID.sagradaFamilia);
    });

    it('lists the intermediate stops in our database', () => {
      expect(metro.intermediateStops).toEqual([
        {
          stopId: UUID.tetuan,
          name: 'Tetuan',
          point: { type: 'Point', coordinates: [2.175559, 41.394887] },
          stopSequence: 5,
        },
      ]);
      expect(ids.missing).toEqual(new Set(['stop tmb:1.215']));
    });

    it('gives each alert once', () => {
      expect(metro.alerts.map((a) => a.id)).toEqual(['tmb:VAGA-1']);
    });

    it('decodes the geometry as [lon, lat]', () => {
      expect(metro.geometry).toEqual({
        type: 'LineString',
        coordinates: [
          [-120.2, 38.5],
          [-120.95, 40.7],
        ],
      });
    });
  });

  it('counts transfers between public transport stretches', () => {
    const [, metro] = METRO_ITINERARY.legs;
    const route = toRoute(
      { legs: [metro, leg({ from: DESTINATION }), metro] },
      lookup(),
    );
    expect(route.transfers).toBe(1);
  });

  it('nulls what is not in the database', () => {
    const [, metro] = METRO_ITINERARY.legs;
    const route = toRoute(
      { legs: [metro] },
      lookup({
        agencies: new Map(),
        routes: new Map(),
        stops: new Map(),
        stations: new Map(),
        trips: new Map(),
      }),
    );
    expect(route.stretches[0]).toMatchObject({
      agencyId: null,
      routeId: null,
      tripId: null,
      journeyId: null,
      intermediateStops: [],
      otpMode: 'SUBWAY',
      otpTripId: 'tmb:1.2.11795712',
      from: { stopId: null, otpStopId: 'tmb:1.213' },
    });
  });

  it('tells a shared bike apart from an own bike', () => {
    const station = place({
      name: 'PL. CATALUNYA, 5',
      vehicleRentalStation: { stationId: 'bicing:62' },
    });
    const route = toRoute(
      {
        legs: [
          leg({ to: station }),
          leg({ mode: 'BICYCLE', rentedBike: true, from: station }),
        ],
      },
      lookup(),
    );
    expect(route.stretches.map((s) => s.mode)).toEqual([
      StretchMode.WALK,
      StretchMode.BIKE_SHARE,
    ]);
    expect(route.stretches[1].from).toMatchObject({
      name: 'PL. CATALUNYA, 5',
      stationId: UUID.bicing62,
      otpStationId: 'bicing:62',
      otpStopId: null,
    });
    expect(route.stretches.map((s) => s.otpMode)).toEqual(['WALK', 'BICYCLE']);
  });

  it('gives the OTP id of a station that is not in our database', () => {
    const station = place({
      vehicleRentalStation: { stationId: 'bicing:9999' },
    });
    const route = toRoute({ legs: [leg({ to: station })] }, lookup());
    expect(route.stretches[0].to).toMatchObject({
      stationId: null,
      otpStationId: 'bicing:9999',
    });
  });

  it('merges a door to door route into a single stretch', () => {
    const route = toRoute(
      {
        legs: [
          leg({ mode: 'CAR', distance: 1000, to: place({ name: 'X' }) }),
          leg({
            mode: 'WALK',
            distance: 20.6,
            start: {
              scheduledTime: '2026-11-19T16:05:00+01:00',
              estimated: null,
            },
            end: {
              scheduledTime: '2026-11-19T16:06:00+01:00',
              estimated: null,
            },
          }),
        ],
      },
      lookup(),
      StretchMode.CAR,
    );
    expect(route.stretches).toHaveLength(1);
    expect(route.stretches[0]).toMatchObject({
      mode: StretchMode.CAR,
      otpMode: 'CAR',
      durationSeconds: 360,
      distanceMeters: 1021,
      from: { name: null },
      to: { name: null },
    });
    expect(route.walkDistanceMeters).toBe(0);
  });

  it('draws a straight line when there is no geometry', () => {
    const route = toRoute({ legs: [leg({ legGeometry: null })] }, lookup());
    expect(route.stretches[0].geometry.coordinates).toEqual([
      [ORIGIN.lon, ORIGIN.lat],
      [DESTINATION.lon, DESTINATION.lat],
    ]);
  });

  it('rejects modes we do not offer', () => {
    expect(() =>
      toRoute({ legs: [leg({ mode: 'SCOOTER' })] }, lookup()),
    ).toThrow(UnsupportedItineraryError);
    expect(() => toRoute({ legs: [] }, lookup())).toThrow(
      UnsupportedItineraryError,
    );
  });

  describe('saving a route as a favourite', () => {
    // What the app builds from GET /routes to POST /me/favourite-routes
    type Place = RouteResponseDto['stretches'][number]['from'];
    const toOtpPlace = (p: Place) => ({
      lat: p.point.coordinates[1],
      lon: p.point.coordinates[0],
      ...(p.otpStopId && { stop: { gtfsId: p.otpStopId } }),
      ...(p.otpStationId && {
        vehicleRentalStation: { stationId: p.otpStationId },
      }),
    });
    const toOtpItinerary = (route: RouteResponseDto) => ({
      legs: route.stretches.map((stretch) => ({
        mode: stretch.otpMode,
        startTime: Date.parse(stretch.startTime),
        endTime: Date.parse(stretch.endTime),
        from: toOtpPlace(stretch.from),
        to: toOtpPlace(stretch.to),
        ...('otpTripId' in stretch &&
          stretch.otpTripId && { trip: { gtfsId: stretch.otpTripId } }),
      })),
    });

    it('builds a valid favourite itinerary from the stretches', () => {
      const itinerary = toOtpItinerary(toRoute(METRO_ITINERARY, lookup()));
      expect(itinerary.legs.map((l) => l.mode)).toEqual([
        'WALK',
        'SUBWAY',
        'WALK',
      ]);
      expect(itinerary.legs.every((l) => l.mode in OTP_MODES)).toBe(true);
      expect(itinerary.legs[1]).toMatchObject({
        trip: { gtfsId: 'tmb:1.2.11795712' },
        from: { stop: { gtfsId: 'tmb:1.213' } },
        to: { stop: { gtfsId: 'tmb:1.216' } },
      });
      const errors = validateSync(plainToInstance(OtpItineraryDto, itinerary), {
        whitelist: true,
        forbidNonWhitelisted: false,
      });
      expect(errors).toEqual([]);
    });
  });
});
