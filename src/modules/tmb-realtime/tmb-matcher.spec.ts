import { transit_realtime } from 'gtfs-realtime-bindings';
import { buildTripUpdatesFeed } from './tmb-feed';
import { matchPredictions } from './tmb-matcher';
import { TmbSchedule } from './tmb-schedule';

const TZ = 'Europe/Madrid';

// A tiny TMB timetable: two L1 trains to Fondo and one to Bellvitge, all at
// station 137, running on weekdays in October 2026
const GTFS: Record<string, string> = {
  'routes.txt': 'route_id,route_short_name\n1.1.1,L1\n',
  'trips.txt': [
    'route_id,service_id,trip_id,trip_headsign',
    '1.1.1,WD,T1,Fondo',
    '1.1.1,WD,T2,Fondo',
    '1.1.1,WD,T3,"Hospital de Bellvitge"',
  ].join('\n'),
  'stops.txt': 'stop_id,stop_code\n1.137,137\n1.138,138\n',
  'stop_times.txt': [
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
    'T1,08:00:00,08:00:20,1.137,10',
    'T1,08:02:00,08:02:20,1.138,11',
    'T2,08:06:00,08:06:20,1.137,10',
    'T3,08:01:00,08:01:20,1.137,5',
  ].join('\n'),
  'calendar.txt': [
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
    'WD,1,1,1,1,1,0,0,20261001,20261031',
  ].join('\n'),
  'calendar_dates.txt': 'service_id,date,exception_type\n',
};

const schedule = new TmbSchedule((name) => GTFS[name] ?? '');

/** A prediction at station 137 of the L1, on Friday 23 Oct 2026. */
function prediction(destination: string, localTime: string) {
  return {
    stopCode: '137',
    line: 'L1',
    destination,
    arrival: new Date(`2026-10-23T${localTime}+02:00`),
  };
}

describe('matchPredictions', () => {
  it('ties a prediction to the nearest trip towards its destination', () => {
    const [call] = matchPredictions(
      [prediction('Fondo', '08:01:30')],
      schedule,
      TZ,
    );
    // T3 (08:01) is nearer, but goes to Bellvitge
    expect(call).toMatchObject({
      tripId: 'T1',
      serviceDate: '20261023',
      stopId: '1.137',
      stopSequence: 10,
    });
  });

  it('does not put the 1st and 2nd next trains on the same trip', () => {
    const calls = matchPredictions(
      [prediction('Fondo', '08:01:00'), prediction('Fondo', '08:02:00')],
      schedule,
      TZ,
    );
    expect(calls.map((call) => call.tripId)).toEqual(['T1', 'T2']);
  });

  it('keeps all the predictions of one train on one trip', () => {
    // Train 109 runs 5 min late: alone, 08:05 at station 137 would be T2
    // (08:06), but only T1 also calls at 138
    const train = [
      { ...prediction('Fondo', '08:05:00'), vehicleId: '109' },
      {
        ...prediction('Fondo', '08:07:00'),
        stopCode: '138',
        vehicleId: '109',
      },
    ];
    const calls = matchPredictions(train, schedule, TZ);
    expect(calls.map((call) => [call.tripId, call.stopId])).toEqual([
      ['T1', '1.137'],
      ['T1', '1.138'],
    ]);
  });

  it('keeps one prediction per trip for vehicles without an id', () => {
    // A bus (no vehicleId) seen at two stops of the same trip
    const calls = matchPredictions(
      [
        prediction('Fondo', '08:00:30'),
        { ...prediction('Fondo', '08:02:30'), stopCode: '138' },
      ],
      schedule,
      TZ,
    );
    expect(calls.map((call) => [call.tripId, call.stopId])).toEqual([
      ['T1', '1.137'],
    ]);
  });

  it('drops predictions with no trip close enough', () => {
    expect(
      matchPredictions([prediction('Fondo', '11:00:00')], schedule, TZ),
    ).toEqual([]);
  });

  it('does not match on days the service does not run', () => {
    const saturday = {
      ...prediction('Fondo', '08:00:00'),
      arrival: new Date('2026-10-24T08:00:00+02:00'),
    };
    expect(matchPredictions([saturday], schedule, TZ)).toEqual([]);
  });
});

describe('buildTripUpdatesFeed', () => {
  it('writes a GTFS-RT feed that can be read back', () => {
    const calls = matchPredictions(
      [prediction('Fondo', '08:03:00')],
      schedule,
      TZ,
    );
    const feed = buildTripUpdatesFeed(calls, new Date('2026-10-23T06:00:00Z'));
    const bytes = transit_realtime.FeedMessage.encode(feed).finish();
    const decoded = transit_realtime.FeedMessage.decode(bytes);

    expect(decoded.entity).toHaveLength(1);
    const update = decoded.entity[0].tripUpdate;
    expect(update?.trip.tripId).toBe('T1');
    expect(update?.trip.startDate).toBe('20261023');
    expect(Number(update?.stopTimeUpdate?.[0].arrival?.time)).toBe(
      Date.parse('2026-10-23T08:03:00+02:00') / 1000,
    );
  });

  it('drops a prediction earlier than the one at the previous stop', () => {
    const at = (time: string) => new Date(`2026-10-23T${time}+02:00`);
    const feed = buildTripUpdatesFeed(
      [
        {
          tripId: 'T1',
          serviceDate: '20261023',
          stopId: '1.137',
          stopSequence: 10,
          arrival: at('08:03:00'),
        },
        {
          tripId: 'T1',
          serviceDate: '20261023',
          stopId: '1.138',
          stopSequence: 11,
          arrival: at('08:02:00'),
        },
      ],
      at('08:00:00'),
    );
    const stops = feed.entity[0].tripUpdate?.stopTimeUpdate ?? [];
    expect(stops.map((stop) => stop.stopId)).toEqual(['1.137']);
  });
});
