import { NotFoundException } from '@nestjs/common';
import { DelayPredictionService } from './delay-prediction.service';
import { DelayBasis } from './enums/delay-basis.enum';

const L3 = { routeId: 'l3', stopId: 's1' };
const row = (weekday: number, timeBand: number, delays: number[]) => ({
  ...L3,
  weekday,
  timeBand,
  delays,
});
const times = (count: number, delay: number) =>
  Array.from({ length: count }, () => delay);

describe('DelayPredictionService', () => {
  const query = jest.fn();
  const existsBy = jest.fn();
  const service = new DelayPredictionService(
    { query } as never,
    { existsBy } as never,
  );
  // Monday, 08:30 in Barcelona
  const monday = { ...L3, scheduledAt: new Date('2026-12-14T07:30:00Z') };

  beforeEach(() => query.mockReset());

  it('uses the same day of the week and time band when it can', async () => {
    query.mockResolvedValue([
      row(1, 4, times(10, 120)),
      row(2, 4, times(30, 10)),
      row(1, 5, times(30, 10)),
    ]);
    await expect(service.predict([monday])).resolves.toEqual([
      { seconds: 120, sampleSize: 10, basis: DelayBasis.WEEKDAY_AND_TIME },
    ]);
  });

  it('else the same time band on any day', async () => {
    query.mockResolvedValue([
      row(1, 4, times(4, 120)),
      row(2, 4, times(6, 60)),
      row(1, 5, times(30, 10)),
    ]);
    await expect(service.predict([monday])).resolves.toEqual([
      { seconds: 60, sampleSize: 10, basis: DelayBasis.TIME },
    ]);
  });

  it('else any time, and nothing with too few departures', async () => {
    query.mockResolvedValue([
      row(1, 4, times(3, 120)),
      row(6, 8, times(7, -30)),
    ]);
    await expect(service.predict([monday])).resolves.toEqual([
      { seconds: -30, sampleSize: 10, basis: DelayBasis.STOP },
    ]);

    query.mockResolvedValue([row(1, 4, times(9, 120))]);
    await expect(service.predict([monday])).resolves.toEqual([null]);
  });

  it('is not moved by a very late departure', async () => {
    query.mockResolvedValue([
      row(1, 4, [...times(5, 60), ...times(4, 70), 3600]),
    ]);
    const [expected] = await service.predict([monday]);
    expect(expected?.seconds).toBe(65);
  });

  it('answers in order, with one query and each line and stop once', async () => {
    query.mockResolvedValue([row(1, 4, times(10, 120))]);
    const other = { ...monday, stopId: 's2' };
    const result = await service.predict([other, monday, monday]);
    expect(result.map((delay) => delay?.seconds)).toEqual([
      undefined,
      120,
      120,
    ]);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      ['l3', 'l3'],
      ['s2', 's1'],
    ]);
  });

  it('answers for one line and stop', async () => {
    query.mockResolvedValue([row(1, 4, times(10, 120))]);
    existsBy.mockResolvedValueOnce(true);
    const at = monday.scheduledAt;
    await expect(service.findOne('tmb', 'l3', 's1', at)).resolves.toEqual({
      agencyId: 'tmb',
      ...L3,
      at,
      expectedDelay: expect.objectContaining({ seconds: 120 }) as unknown,
    });

    existsBy.mockResolvedValueOnce(false);
    await expect(service.findOne('tmb', 'l3', 's9', at)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('answers the punctuality of a line that exists', async () => {
    const days = [{ weekday: 1, onTimePercentage: 92, sampleSize: 840 }];
    query.mockResolvedValue(days);
    existsBy.mockResolvedValueOnce(true);
    await expect(service.findPunctuality('tmb', 'l3')).resolves.toEqual({
      agencyId: 'tmb',
      routeId: 'l3',
      days,
    });

    existsBy.mockResolvedValueOnce(false);
    await expect(service.findPunctuality('tmb', 'l9')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('does not query without calls', async () => {
    await expect(service.predict([])).resolves.toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });
});
