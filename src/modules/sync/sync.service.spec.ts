import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AgenciesSyncService } from './agencies/agencies-sync.service';
import { BikeSharingSyncService } from './bike-sharing/bike-sharing-sync.service';
import { NetworkSyncService } from './network/network-sync.service';
import { SyncService } from './sync.service';

describe('SyncService', () => {
  let service: SyncService;
  let env: Record<string, unknown>;
  const calls: string[] = [];
  const agenciesSync = {
    sync: jest.fn(),
    isEmpty: jest.fn(),
    hasNewAgencies: jest.fn(),
  };
  const networkSync = { sync: jest.fn(), isEmpty: jest.fn() };
  const bikeSharingSync = { sync: jest.fn(), isEmpty: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    calls.length = 0;
    agenciesSync.sync.mockImplementation(() => calls.push('agencies'));
    networkSync.sync.mockImplementation(() => calls.push('network'));
    bikeSharingSync.sync.mockImplementation(() => calls.push('bike-sharing'));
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
        { provide: BikeSharingSyncService, useValue: bikeSharingSync },
      ],
    }).compile();

    service = moduleRef.get(SyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('syncAll', () => {
    it('syncs the agencies, their lines and stops, then bike sharing', async () => {
      await service.syncAll();

      expect(calls).toEqual(['agencies', 'network', 'bike-sharing']);
    });

    it('does nothing when OTP_SYNC_ENABLED is false', async () => {
      env.OTP_SYNC_ENABLED = false;

      await service.syncAll();

      expect(calls).toEqual([]);
    });
  });

  describe('onApplicationBootstrap', () => {
    // The syncs run in the background: let them finish before checking
    const bootstrap = async (): Promise<void> => {
      await service.onApplicationBootstrap();
      await new Promise((resolve) => setImmediate(resolve));
    };

    it('syncs the transit data when there are no agencies', async () => {
      agenciesSync.isEmpty.mockResolvedValue(true);

      await bootstrap();

      expect(calls).toEqual(['agencies', 'network']);
    });

    it('syncs the transit data when there are agencies but no stops', async () => {
      agenciesSync.isEmpty.mockResolvedValue(false);
      networkSync.isEmpty.mockResolvedValue(true);

      await bootstrap();

      expect(calls).toEqual(['agencies', 'network']);
    });

    it('only syncs bike sharing when only docking stations are missing', async () => {
      agenciesSync.isEmpty.mockResolvedValue(false);
      networkSync.isEmpty.mockResolvedValue(false);
      bikeSharingSync.isEmpty.mockResolvedValue(true);

      await bootstrap();

      expect(calls).toEqual(['bike-sharing']);
    });

    it('syncs both when everything is empty', async () => {
      agenciesSync.isEmpty.mockResolvedValue(true);
      networkSync.isEmpty.mockResolvedValue(true);
      bikeSharingSync.isEmpty.mockResolvedValue(true);

      await bootstrap();

      expect(calls).toEqual(
        expect.arrayContaining(['agencies', 'network', 'bike-sharing']),
      );
      expect(calls.indexOf('agencies')).toBeLessThan(calls.indexOf('network'));
    });

    it('syncs the transit data when OTP has new agencies', async () => {
      agenciesSync.isEmpty.mockResolvedValue(false);
      networkSync.isEmpty.mockResolvedValue(false);
      bikeSharingSync.isEmpty.mockResolvedValue(false);
      agenciesSync.hasNewAgencies.mockResolvedValue(true);

      await bootstrap();

      expect(calls).toEqual(['agencies', 'network']);
    });

    it('does not sync on startup when all have data', async () => {
      agenciesSync.isEmpty.mockResolvedValue(false);
      agenciesSync.hasNewAgencies.mockResolvedValue(false);
      networkSync.isEmpty.mockResolvedValue(false);
      bikeSharingSync.isEmpty.mockResolvedValue(false);

      await bootstrap();

      expect(calls).toEqual([]);
    });

    it('does nothing when OTP_SYNC_ENABLED is false', async () => {
      env.OTP_SYNC_ENABLED = false;

      await bootstrap();

      expect(agenciesSync.isEmpty).not.toHaveBeenCalled();
      expect(bikeSharingSync.isEmpty).not.toHaveBeenCalled();
      expect(calls).toEqual([]);
    });
  });
});
