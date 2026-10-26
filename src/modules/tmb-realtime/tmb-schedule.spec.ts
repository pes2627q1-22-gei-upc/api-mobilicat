import { interpolateTimes, TmbSchedule } from './tmb-schedule';

describe('interpolateTimes', () => {
  it('spreads the stops between two timepoints evenly', () => {
    const rows = [
      { stopId: 'A', stopSequence: 1, arrival: 1000 },
      { stopId: 'B', stopSequence: 2, arrival: null },
      { stopId: 'C', stopSequence: 3, arrival: null },
      { stopId: 'D', stopSequence: 4, arrival: 1300 },
    ];
    interpolateTimes(rows);
    expect(rows.map((row) => row.arrival)).toEqual([1000, 1100, 1200, 1300]);
  });

  it('leaves stops after the last timepoint without a time', () => {
    const rows = [
      { stopId: 'A', stopSequence: 1, arrival: 1000 },
      { stopId: 'B', stopSequence: 2, arrival: null },
    ];
    interpolateTimes(rows);
    expect(rows[1].arrival).toBeNull();
  });
});

describe('TmbSchedule', () => {
  // A bus with times only at its first and last stop, like TMB's GTFS
  const GTFS: Record<string, string> = {
    'routes.txt': 'route_id,route_short_name\n2.206.1,H6\n',
    'trips.txt':
      'route_id,service_id,trip_id,trip_headsign\n2.206.1,WD,B1,Zona Universitària\n',
    'stops.txt': 'stop_id,stop_code\n2.1.1,1\n2.2.1,2\n2.3.1,3\n',
    'stop_times.txt': [
      'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
      'B1,08:00:00,08:00:00,2.1.1,1',
      'B1,,,2.2.1,2',
      'B1,08:10:00,08:10:00,2.3.1,3',
    ].join('\n'),
  };
  const schedule = new TmbSchedule((name) => GTFS[name] ?? '');

  it('finds a bus at a stop that has no time in the timetable', () => {
    const [call] = schedule.callsAt('2', 'H6');
    expect(call).toMatchObject({ stopId: '2.2.1', stopSequence: 2 });
    expect(call.arrival).toBe(8 * 3600 + 5 * 60);
  });
});
