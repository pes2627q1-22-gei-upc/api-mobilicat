import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { TAgencyType } from '../../../database/enums';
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
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;
  const getAgencies = jest.fn();
  const repo = {
    upsert: jest.fn(),
    find: jest.fn(),
    count: jest.fn(),
    countBy: jest.fn(),
  };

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

    const moduleRef = await Test.createTestingModule({
      providers: [
        AgenciesSyncService,
        { provide: OtpService, useValue: { getAgencies } },
        { provide: getRepositoryToken(Agency), useValue: repo },
      ],
    }).compile();

    service = moduleRef.get(AgenciesSyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('hasNewAgencies', () => {
    const tram = { ...fgc, gtfsId: 'tbx:1', name: 'TRAMBAIX' };

    it('is true when OTP has an agency that is not in the table', async () => {
      getAgencies.mockResolvedValue([fgc, tram]);
      repo.countBy.mockResolvedValue(1);

      await expect(service.hasNewAgencies()).resolves.toBe(true);
    });

    it('is false when every OTP agency is in the table', async () => {
      getAgencies.mockResolvedValue([fgc, tram]);
      repo.countBy.mockResolvedValue(2);

      await expect(service.hasNewAgencies()).resolves.toBe(false);
    });

    it('is false when OTP returns no agencies', async () => {
      getAgencies.mockResolvedValue([]);

      await expect(service.hasNewAgencies()).resolves.toBe(false);
      expect(repo.countBy).not.toHaveBeenCalled();
    });

    it('is false, without throwing, when OTP does not answer', async () => {
      getAgencies.mockRejectedValue(new Error('OTP is down'));

      await expect(service.hasNewAgencies()).resolves.toBe(false);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('OTP is down'));
    });
  });

  describe('sync', () => {
    it('upserts the OTP agencies by sourceId, with their feed', async () => {
      getAgencies.mockResolvedValue([fgc]);

      await service.sync();

      expect(repo.upsert).toHaveBeenCalledWith(
        [
          {
            sourceId: '2:2',
            otpFeedId: '2',
            agencyType: TAgencyType.TRANSIT,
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

    it('only looks for missing agencies among the transit ones', async () => {
      getAgencies.mockResolvedValue([fgc]);

      await service.sync();

      expect(repo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ agencyType: TAgencyType.TRANSIT }),
        }),
      );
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

  describe('isEmpty', () => {
    it('is true when there are no agencies', async () => {
      repo.count.mockResolvedValue(0);

      await expect(service.isEmpty()).resolves.toBe(true);
    });

    it('is false when there are agencies', async () => {
      repo.count.mockResolvedValue(125);

      await expect(service.isEmpty()).resolves.toBe(false);
    });
  });
});
