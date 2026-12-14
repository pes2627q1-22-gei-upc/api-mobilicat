import { BadRequestException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { TripRecord } from '../../database/entities/user/trip-record.entity';
import type { UserSettings } from '../../database/entities/user/user-settings.entity';
import {
  TFrequentPlace,
  TimePreference,
  TTripKind,
} from '../../database/enums';
import { TripHistoryService } from './trip-history.service';

const NOW = new Date('2026-12-14T10:00:00Z');
const dto = {
  kind: TTripKind.SEARCHED,
  origin: { name: 'Casa', lat: 41.387, lon: 2.17 },
  destination: { name: 'Feina', lat: 41.4, lon: 2.19 },
  timeMode: TimePreference.DEPART_AT,
  time: '2026-12-14T10:00:00Z',
};

describe('TripHistoryService', () => {
  const records = { insert: jest.fn(), find: jest.fn(), delete: jest.fn() };
  const settings = { findOne: jest.fn() };
  const service = new TripHistoryService(
    records as unknown as Repository<TripRecord>,
    settings as unknown as Repository<UserSettings>,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: NOW });
    settings.findOne.mockResolvedValue(null);
  });

  afterEach(() => jest.useRealTimers());

  it('saves the trip of a user who never changed their settings', async () => {
    await service.record('marta', dto);

    expect(records.insert).toHaveBeenCalledWith({
      userId: 'marta',
      kind: TTripKind.SEARCHED,
      originName: 'Casa',
      originLat: 41.387,
      originLon: 2.17,
      destinationName: 'Feina',
      destinationType: TFrequentPlace.CUSTOM,
      destinationLat: 41.4,
      destinationLon: 2.19,
      timeMode: TimePreference.DEPART_AT,
      plannedAt: NOW,
    });
  });

  it('saves nothing with the recommendations off', async () => {
    settings.findOne.mockResolvedValue({ recommendationsEnabled: false });

    await service.record('marta', dto);

    expect(records.insert).not.toHaveBeenCalled();
  });

  it.each(['2026-12-13T09:59:00Z', '2027-02-13T10:00:00Z'])(
    'rejects a trip at %s',
    async (time) => {
      await expect(service.record('marta', { ...dto, time })).rejects.toThrow(
        BadRequestException,
      );
      expect(records.insert).not.toHaveBeenCalled();
    },
  );

  it('deletes the trips older than 8 weeks', async () => {
    await service.deleteOld();

    expect(records.delete).toHaveBeenCalledWith({
      plannedAt: expect.objectContaining({
        value: new Date('2026-10-19T10:00:00Z'),
      }) as unknown,
    });
  });

  it('does not fail if the old ones cannot be deleted', async () => {
    records.delete.mockRejectedValue(new Error('connection lost'));

    await expect(service.deleteOld()).resolves.toBeUndefined();
  });
});
