import {
  TDataSource,
  TIncident,
  TIncidentValidation,
} from '../../../database/enums';
import { at, call, L3, SERVICE_DAY } from '../active-route.fixture';
import { AffectationType } from '../enums/affectation-type.enum';
import type { ActiveStretch } from '../interfaces/active-route.interface';
import type {
  OtpTripCall,
  RouteAlert,
} from '../interfaces/active-route-otp.interface';
import { type ActiveIncident, affectationsOf } from './affectations.helper';

const AT_8 = 8 * 3600;
const L5: ActiveStretch = {
  ...L3,
  sequence: 3,
  lineName: 'L5',
  routeId: 'l5',
  fromStopId: 'diagonal',
  toStopId: 'clinic',
  intermediateStopIds: [],
  endTime: at(8, 30).toISOString(),
  otp: null,
};
const incident: ActiveIncident = {
  incidentId: 'i1',
  type: TIncident.SERVICE_CUT,
  routeId: 'l3',
  locationId: null,
  userId: 'pau',
  source: TDataSource.COMMUNITY,
  validation: TIncidentValidation.UNCONFIRMED,
  description: 'No passa cap tren',
};
const alert: RouteAlert = {
  id: Buffer.from('Alert:tmb:7').toString('base64'),
  alertEffect: 'REDUCED_SERVICE',
  alertHeaderText: 'Servei reduït',
  alertDescriptionText: null,
  activityPeriods: [],
};

function detect({
  now = at(7, 55),
  stretches = [L3, L5],
  calls = [] as OtpTripCall[],
  alerts = {} as Record<string, RouteAlert[]>,
  incidents = [] as ActiveIncident[],
} = {}) {
  return affectationsOf(
    stretches,
    {
      calls: new Map([[`tmb:trip|${SERVICE_DAY}`, calls]]),
      alerts: new Map(Object.entries(alerts)),
    },
    incidents,
    now.getTime(),
  );
}

describe('affectationsOf', () => {
  describe('the trip of a stretch', () => {
    const trip = (board: number, alight: number, state?: string) => [
      // The same stop earlier in a circular line
      call('tmb:sants', AT_8 - 3600),
      call('tmb:sants', AT_8, board, state),
      call('tmb:diagonal', AT_8 + 600, alight),
    ];

    it('warns about more than 5 minutes of delay', () => {
      expect(detect({ calls: trip(300, 300) })).toEqual([]);
      expect(detect({ calls: trip(301, 0) })).toEqual([
        {
          id: 'delay:1',
          type: AffectationType.DELAY,
          sequence: 1,
          lineName: 'L3',
          delaySeconds: 301,
          incidentType: null,
          isConfirmed: true,
          description: null,
        },
      ]);
    });

    it('looks at the arrival once it has left', () => {
      expect(
        detect({ now: at(8, 8), calls: trip(400, 900) })[0].delaySeconds,
      ).toBe(900);
    });

    it('ignores a delay of hours, a mistake of the feed', () => {
      expect(detect({ calls: trip(7200, 7200) })).toEqual([]);
    });

    it('warns about a cancelled trip, not about its delay', () => {
      expect(detect({ calls: trip(900, 900, 'CANCELED') })).toMatchObject([
        { id: 'cancellation:1', type: AffectationType.CANCELLATION },
      ]);
    });

    it('says nothing without the trip or its stops', () => {
      expect(detect({ calls: [call('tmb:sants', AT_8, 900)] })).toEqual([]);
      expect(detect()).toEqual([]);
    });

    it('keeps a late stretch until the user gets off', () => {
      const input = { now: at(8, 20), incidents: [incident] };
      expect(detect({ ...input, calls: trip(900, 900) })).toHaveLength(2);
      expect(detect({ ...input, calls: trip(0, 0) })).toEqual([]);
    });
  });

  describe('incidents', () => {
    it.each([
      ['on the line', {}, true],
      ['at a stop in between', { locationId: 'espanya' }, true],
      ['at another stop of the line', { locationId: 'liceu' }, false],
      ['on another line', { routeId: 'l9' }, false],
      ['of a whole stop', { routeId: null, locationId: 'sants' }, true],
      [
        'of a stop only passed',
        { routeId: null, locationId: 'espanya' },
        false,
      ],
      ['of an operator', { routeId: null, locationId: null }, false],
    ])('%s', (_, change, affects) => {
      const found = detect({ incidents: [{ ...incident, ...change }] });
      expect(found).toHaveLength(affects ? 1 : 0);
    });

    it('counts once at a transfer', () => {
      const atTransfer = {
        ...incident,
        routeId: null,
        locationId: 'diagonal',
      };
      expect(detect({ incidents: [atTransfer] })).toMatchObject([
        { id: 'incident:i1', sequence: 1, isConfirmed: false },
      ]);
      // With the first stretch finished, it still affects the second
      expect(detect({ now: at(8, 16), incidents: [atTransfer] })).toMatchObject(
        [{ sequence: 3, lineName: 'L5' }],
      );
    });

    it.each([
      { source: TDataSource.OFFICIAL },
      { validation: TIncidentValidation.CONFIRMED },
    ])('is confirmed with %o', (change) => {
      expect(
        detect({ incidents: [{ ...incident, ...change }] })[0].isConfirmed,
      ).toBe(true);
    });
  });

  describe('alerts', () => {
    it('of the line and the stops, once', () => {
      expect(
        detect({ alerts: { 'tmb:l3': [alert], 'tmb:diagonal': [alert] } }),
      ).toMatchObject([
        {
          id: 'alert:tmb:7',
          type: AffectationType.ALERT,
          description: 'Servei reduït',
        },
      ]);
    });

    it.each([
      ['harmless', { alertEffect: 'ACCESSIBILITY_ISSUE' }],
      [
        'not active yet',
        { activityPeriods: [{ start: at(9).toISOString(), end: null }] },
      ],
      [
        'over',
        { activityPeriods: [{ start: null, end: at(7).toISOString() }] },
      ],
    ])('not the ones that are %s', (_, change) => {
      expect(
        detect({ alerts: { 'tmb:l3': [{ ...alert, ...change }] } }),
      ).toEqual([]);
    });
  });

  it('puts the most serious first', () => {
    expect(
      detect({
        incidents: [incident],
        alerts: { 'tmb:l3': [alert] },
        calls: [
          call('tmb:sants', AT_8, 600),
          call('tmb:diagonal', AT_8 + 600, 600),
        ],
      }).map(({ type }) => type),
    ).toEqual([
      AffectationType.DELAY,
      AffectationType.ALERT,
      AffectationType.INCIDENT,
    ]);
  });
});
