import type {
  OtpAlert,
  OtpItinerary,
  OtpLeg,
  OtpPlace,
} from '../../otp/interfaces/otp-plan.interface';
import { OtpIdLookup, type OtpIdRows } from './otp-id-lookup';

// OTP answers for the unit tests of /routes, shaped like the real ones of
// OTP 2.11 (Ciutat Vella → Sagrada Família, metro L2).

/** Two points: [-120.2, 38.5] then [-120.95, 40.7]. */
export const TWO_POINTS = '_p~iF~ps|U_ulLnnqC';

export const place = (overrides: Partial<OtpPlace> = {}): OtpPlace => ({
  name: null,
  lat: 41.387,
  lon: 2.17,
  stop: null,
  stopPosition: null,
  vehicleRentalStation: null,
  ...overrides,
});

export const ORIGIN = place({ name: 'Origin', lat: 41.387, lon: 2.17 });
export const DESTINATION = place({
  name: 'Destination',
  lat: 41.4036,
  lon: 2.1744,
});
export const PASSEIG_DE_GRACIA = place({
  name: 'Passeig de Gràcia',
  lat: 41.389416,
  lon: 2.168243,
  stop: { gtfsId: 'tmb:1.213' },
});
export const SAGRADA_FAMILIA = place({
  name: 'Sagrada Família',
  lat: 41.403985,
  lon: 2.175106,
  stop: { gtfsId: 'tmb:1.216' },
});

export const leg = (overrides: Partial<OtpLeg> = {}): OtpLeg => ({
  mode: 'WALK',
  transitLeg: false,
  rentedBike: false,
  distance: 100.4,
  headsign: null,
  serviceDate: null,
  start: { scheduledTime: '2026-11-19T16:00:00+01:00', estimated: null },
  end: { scheduledTime: '2026-11-19T16:05:00+01:00', estimated: null },
  from: ORIGIN,
  to: DESTINATION,
  legGeometry: { points: TWO_POINTS },
  agency: null,
  route: null,
  trip: null,
  intermediatePlaces: null,
  alerts: [],
  ...overrides,
});

export const alert = (overrides: Partial<OtpAlert> = {}): OtpAlert => ({
  // base64 of `Alert:tmb:VAGA-1`
  id: Buffer.from('Alert:tmb:VAGA-1').toString('base64'),
  alertEffect: 'REDUCED_SERVICE',
  alertCause: 'STRIKE',
  alertSeverityLevel: 'WARNING',
  alertHeaderText: 'Vaga',
  alertDescriptionText: 'Serveis mínims',
  alertUrl: 'https://www.tmb.cat',
  activityPeriods: [
    { start: '2026-11-19T05:00:00+01:00', end: '2026-11-20T00:00:00+01:00' },
  ],
  alertHeaderTextTranslations: [{ language: 'ca', text: 'Vaga' }],
  alertDescriptionTextTranslations: [
    { language: 'ca', text: 'Serveis mínims' },
  ],
  entities: [
    { __typename: 'Route', gtfsId: 'tmb:1.2.1' },
    { __typename: 'Stop', gtfsId: 'tmb:1.216' },
  ],
  ...overrides,
});

/** Walk, metro L2 with live times and an alert, walk. */
export const METRO_ITINERARY: OtpItinerary = {
  legs: [
    leg({
      distance: 453.79,
      start: { scheduledTime: '2026-11-19T16:16:30+01:00', estimated: null },
      end: { scheduledTime: '2026-11-19T16:23:19+01:00', estimated: null },
      from: ORIGIN,
      to: PASSEIG_DE_GRACIA,
    }),
    leg({
      mode: 'SUBWAY',
      transitLeg: true,
      rentedBike: null,
      distance: 2233,
      headsign: 'Badalona Pompeu Fabra',
      serviceDate: '2026-11-19',
      start: {
        scheduledTime: '2026-11-19T16:23:19+01:00',
        estimated: { time: '2026-11-19T16:24:19+01:00' },
      },
      end: {
        scheduledTime: '2026-11-19T16:28:28+01:00',
        estimated: { time: '2026-11-19T16:29:28+01:00' },
      },
      from: { ...PASSEIG_DE_GRACIA, stopPosition: { position: 4 } },
      to: { ...SAGRADA_FAMILIA, stopPosition: { position: 7 } },
      agency: { gtfsId: 'tmb:tmb', name: 'TMB' },
      route: {
        gtfsId: 'tmb:1.2.1',
        shortName: 'L2',
        longName: 'Paral·lel - Badalona Pompeu Fabra',
        mode: 'SUBWAY',
        color: '93248f',
        textColor: 'FFFFFF',
      },
      trip: { gtfsId: 'tmb:1.2.11795712' },
      intermediatePlaces: [
        place({
          name: 'Tetuan',
          lat: 41.394887,
          lon: 2.175559,
          stop: { gtfsId: 'tmb:1.214' },
          stopPosition: { position: 5 },
        }),
        place({
          name: 'Monumental',
          lat: 41.400524,
          lon: 2.179462,
          stop: { gtfsId: 'tmb:1.215' },
          stopPosition: { position: 6 },
        }),
      ],
      alerts: [alert(), alert()],
    }),
    leg({
      distance: 129.16,
      start: { scheduledTime: '2026-11-19T16:29:28+01:00', estimated: null },
      end: { scheduledTime: '2026-11-19T16:32:11+01:00', estimated: null },
      from: SAGRADA_FAMILIA,
      to: DESTINATION,
    }),
  ],
};

export const UUID = {
  tmb: 'a0000000-0000-4000-8000-000000000001',
  l2: 'a0000000-0000-4000-8000-000000000002',
  passeigDeGracia: 'a0000000-0000-4000-8000-000000000003',
  tetuan: 'a0000000-0000-4000-8000-000000000004',
  sagradaFamilia: 'a0000000-0000-4000-8000-000000000006',
  trip: 'a0000000-0000-4000-8000-000000000007',
  bicing62: 'a0000000-0000-4000-8000-000000000008',
  otherAgency: 'a0000000-0000-4000-8000-000000000009',
  otherSagradaFamilia: 'a0000000-0000-4000-8000-000000000010',
};

/** Our rows for METRO_ITINERARY. Monumental (tmb:1.215) is missing. */
export const ROWS: OtpIdRows = {
  agencies: new Map([['tmb:tmb', UUID.tmb]]),
  routes: new Map([['tmb:1.2.1', UUID.l2]]),
  stops: new Map([
    ['tmb:1.213', [{ stopId: UUID.passeigDeGracia, agencyId: UUID.tmb }]],
    ['tmb:1.214', [{ stopId: UUID.tetuan, agencyId: UUID.tmb }]],
    [
      'tmb:1.216',
      [
        { stopId: UUID.otherSagradaFamilia, agencyId: UUID.otherAgency },
        { stopId: UUID.sagradaFamilia, agencyId: UUID.tmb },
      ],
    ],
  ]),
  stations: new Map([['bicing:62', UUID.bicing62]]),
  trips: new Map([[`${UUID.tmb}|1.2.11795712`, UUID.trip]]),
};

export const lookup = (rows: OtpIdRows = ROWS) => new OtpIdLookup(rows);
