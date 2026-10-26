import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AgenciesSyncService } from './agencies/agencies-sync.service';
import { NetworkSyncService } from './network/network-sync.service';
import { SyncService } from './sync.service';

describe('SyncService', () => {
  let service: SyncService;
  let env: Record<string, unknown>;
  const calls: string[] = [];
  const agenciesSync = { sync: jest.fn(), isEmpty: jest.fn() };
  const networkSync = { sync: jest.fn(), isEmpty: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    calls.length = 0;
    agenciesSync.sync.mockImplementation(() => calls.push('agencies'));
    networkSync.sync.mockImplementation(() => calls.push('network'));
    env = { OTP_SYNC_ENABLED: true };

    const moduleRef = await Test.createTestingModule({
      providers: [
        SyncService,
        {
          provide: ConfigService,
          useValue: { get: (key: string) => env[key] },
        },
        { provide: AgenciesSyncService, useValue: agenciesSync },
        { provide: NetworkSyncService, useValue: networkSync },
      ],
    }).compile();

    service = moduleRef.get(SyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('syncAll', () => {
    it('syncs the agencies and then their lines and stops', async () => {
      await service.syncAll();

      expect(calls).toEqual(['agencies', 'network']);
    });

    it('does nothing when OTP_SYNC_ENABLED is false', async () => {
      env.OTP_SYNC_ENABLED = false;

      await service.syncAll();

      expect(calls).toEqual([]);
    });
  });

  describe('onApplicationBootstrap', () => {
    it('syncs when there are no agencies', async () => {
      const syncAll = jest.spyOn(service, 'syncAll').mockResolvedValue();
      agenciesSync.isEmpty.mockResolvedValue(true);

      await service.onApplicationBootstrap();

      expect(syncAll).toHaveBeenCalledTimes(1);
    });

    it('syncs when there are agencies but no stops', async () => {
      const syncAll = jest.spyOn(service, 'syncAll').mockResolvedValue();
      agenciesSync.isEmpty.mockResolvedValue(false);
      networkSync.isEmpty.mockResolvedValue(true);

      await service.onApplicationBootstrap();

      expect(syncAll).toHaveBeenCalledTimes(1);
    });

    it('does not sync on startup when both have data', async () => {
      const syncAll = jest.spyOn(service, 'syncAll').mockResolvedValue();
      agenciesSync.isEmpty.mockResolvedValue(false);
      networkSync.isEmpty.mockResolvedValue(false);

      await service.onApplicationBootstrap();

      expect(syncAll).not.toHaveBeenCalled();
    });

    it('does nothing when OTP_SYNC_ENABLED is false', async () => {
      const syncAll = jest.spyOn(service, 'syncAll').mockResolvedValue();
      env.OTP_SYNC_ENABLED = false;

      await service.onApplicationBootstrap();

      expect(agenciesSync.isEmpty).not.toHaveBeenCalled();
      expect(syncAll).not.toHaveBeenCalled();
    });
  });
});
