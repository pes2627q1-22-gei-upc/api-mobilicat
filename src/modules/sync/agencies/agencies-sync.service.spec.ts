import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { OtpService } from '../../otp/otp.service';
import { AgenciesSyncService } from './agencies-sync.service';

const fgc = {
  gtfsId: '2:2',
  name: 'FGC',
  url: 'https://www.fgc.cat',
  timezone: 'Europe/Madrid',
  phone: null,
  fareUrl: null,
};

describe('AgenciesSyncService', () => {
  let service: AgenciesSyncService;
  let env: Record<string, unknown>;
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;
  const getAgencies = jest.fn();
  const repo = { upsert: jest.fn(), find: jest.fn(), count: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    repo.find.mockResolvedValue([]);
    env = { OTP_SYNC_ENABLED: true };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AgenciesSyncService,
        {
          provide: ConfigService,
          useValue: { get: (key: string) => env[key] },
        },
        { provide: OtpService, useValue: { getAgencies } },
        { provide: getRepositoryToken(Agency), useValue: repo },
      ],
    }).compile();

    service = moduleRef.get(AgenciesSyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('sync', () => {
    it('upserts the OTP agencies by sourceId', async () => {
      getAgencies.mockResolvedValue([fgc]);

      await service.sync();

      expect(repo.upsert).toHaveBeenCalledWith(
        [
          {
            sourceId: '2:2',
            agencyName: 'FGC',
            agencyUrl: 'https://www.fgc.cat',
            agencyTimezone: 'Europe/Madrid',
            agencyPhone: null,
            agencyFareUrl: null,
          },
        ],
        { conflictPaths: ['sourceId'], skipUpdateIfNoValuesChanged: true },
      );
    });

    it('warns about agencies no longer in OTP without deleting them', async () => {
      getAgencies.mockResolvedValue([fgc]);
      repo.find.mockResolvedValue([{ sourceId: '9:old' }]);

      await service.sync();

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('9:old'));
    });

    it('keeps the current agencies when OTP returns none', async () => {
      getAgencies.mockResolvedValue([]);

      await service.sync();

      expect(repo.upsert).not.toHaveBeenCalled();
    });

    it('logs and does not throw when OTP fails', async () => {
      getAgencies.mockRejectedValue(new Error('connect ECONNREFUSED'));

      await expect(service.sync()).resolves.toBeUndefined();
      expect(error).toHaveBeenCalled();
      expect(repo.upsert).not.toHaveBeenCalled();
    });

    it('skips a run while another one is in progress', async () => {
      let finish!: (value: unknown) => void;
      getAgencies.mockReturnValue(new Promise((resolve) => (finish = resolve)));

      const first = service.sync();
      await service.sync();
      finish([fgc]);
      await first;

      expect(getAgencies).toHaveBeenCalledTimes(1);
    });
  });

  describe('onApplicationBootstrap', () => {
    it('syncs when the table is empty', async () => {
      const sync = jest.spyOn(service, 'sync').mockResolvedValue();
      repo.count.mockResolvedValue(0);

      await service.onApplicationBootstrap();

      expect(sync).toHaveBeenCalledTimes(1);
    });

    it('does not sync on startup when there are agencies', async () => {
      const sync = jest.spyOn(service, 'sync').mockResolvedValue();
      repo.count.mockResolvedValue(125);

      await service.onApplicationBootstrap();

      expect(sync).not.toHaveBeenCalled();
    });

    it('does nothing when OTP_SYNC_ENABLED is false', async () => {
      const sync = jest.spyOn(service, 'sync').mockResolvedValue();
      env.OTP_SYNC_ENABLED = false;

      await service.onApplicationBootstrap();

      expect(repo.count).not.toHaveBeenCalled();
      expect(sync).not.toHaveBeenCalled();
    });
  });
});
