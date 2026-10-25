import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AgenciesSyncService } from './agencies/agencies-sync.service';
import { SyncService } from './sync.service';

describe('SyncService', () => {
  let service: SyncService;
  let env: Record<string, unknown>;
  const sync = jest.fn();

  beforeEach(async () => {
    sync.mockReset();
    env = { OTP_SYNC_ENABLED: true };

    const moduleRef = await Test.createTestingModule({
      providers: [
        SyncService,
        {
          provide: ConfigService,
          useValue: { get: (key: string) => env[key] },
        },
        { provide: AgenciesSyncService, useValue: { sync } },
      ],
    }).compile();

    service = moduleRef.get(SyncService);
  });

  it('syncs the agencies', async () => {
    await service.syncAll();

    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('does nothing when OTP_SYNC_ENABLED is false', async () => {
    env.OTP_SYNC_ENABLED = false;

    await service.syncAll();

    expect(sync).not.toHaveBeenCalled();
  });
});
