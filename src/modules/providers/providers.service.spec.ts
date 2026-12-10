import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { TAgencyType } from '../../database/enums';
import { ProviderResponseDto } from './dto/provider-response.dto';
import { ProvidersService } from './providers.service';

const fgc = {
  agencyId: '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01',
  sourceId: '2:2',
  agencyType: TAgencyType.TRANSIT,
  agencyName: 'FGC',
  agencyUrl: 'https://www.fgc.cat',
  agencyTimezone: 'Europe/Madrid',
  agencyPhone: null,
  agencyFareUrl: null,
  agencyEmail: null,
  routes: [],
} as unknown as Agency;

describe('ProvidersService', () => {
  let service: ProvidersService;
  const repo = { find: jest.fn(), findOneBy: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        ProvidersService,
        { provide: getRepositoryToken(Agency), useValue: repo },
      ],
    }).compile();

    service = moduleRef.get(ProvidersService);
  });

  describe('findAll', () => {
    it('returns every agency keyed by agencyId, without relations', async () => {
      repo.find.mockResolvedValue([fgc]);

      const providers = await service.findAll();

      expect(repo.find).toHaveBeenCalledWith({ order: { agencyName: 'ASC' } });
      expect(Object.keys(providers)).toEqual([fgc.agencyId]);
      expect(providers[fgc.agencyId]).toBeInstanceOf(ProviderResponseDto);
      expect(providers[fgc.agencyId]).toEqual({
        agencyId: fgc.agencyId,
        sourceId: '2:2',
        agencyType: TAgencyType.TRANSIT,
        agencyName: 'FGC',
        agencyUrl: 'https://www.fgc.cat',
        agencyTimezone: 'Europe/Madrid',
        agencyPhone: null,
        agencyFareUrl: null,
        agencyEmail: null,
      });
    });

    it('returns an empty object when there are no agencies', async () => {
      repo.find.mockResolvedValue([]);

      await expect(service.findAll()).resolves.toEqual({});
    });
  });

  describe('findOneOrFail', () => {
    it('returns the agency', async () => {
      repo.findOneBy.mockResolvedValue(fgc);

      await expect(service.findOneOrFail(fgc.agencyId)).resolves.toBe(fgc);
      expect(repo.findOneBy).toHaveBeenCalledWith({ agencyId: fgc.agencyId });
    });

    it('throws NotFoundException when it does not exist', async () => {
      repo.findOneBy.mockResolvedValue(null);

      await expect(service.findOneOrFail(fgc.agencyId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
