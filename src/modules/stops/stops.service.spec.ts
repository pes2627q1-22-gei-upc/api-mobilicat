import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import { NearbyQueryDto } from '../../common/dto/nearby-query.dto';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { TRoute } from '../../database/enums';
import { LineResponseDto } from '../lines/dto/line-response.dto';
import { ProvidersService } from '../providers/providers.service';
import { StopsService } from './stops.service';

const FGC = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const TMB = '0b7c4e1a-5d2f-4a3b-8c9d-1e2f3a4b5c6d';

const catalunyaRow = {
  locationId: 'a1b2c3d4-0000-4000-8000-000000000001',
  agencyId: FGC,
  sourceId: 'PC',
  stopCode: '101',
  stopName: 'Catalunya',
  stopDesc: null,
  isWheelchairBoarding: true,
  location: {
    locationId: 'a1b2c3d4-0000-4000-8000-000000000001',
    geom: { type: 'Point', coordinates: [2.1689, 41.3866] },
  },
};
const catalunya = catalunyaRow as unknown as Stop;

const diagonal = {
  ...catalunyaRow,
  locationId: 'a1b2c3d4-0000-4000-8000-000000000002',
  agencyId: TMB,
  sourceId: '1.326',
  stopCode: null,
  stopName: 'Diagonal',
  isWheelchairBoarding: null,
  location: {
    locationId: 'a1b2c3d4-0000-4000-8000-000000000002',
    geom: { type: 'Point', coordinates: [2.1611, 41.3959] },
  },
} as unknown as Stop;

const catalunyaResponse = {
  stopId: catalunya.locationId,
  agencyId: FGC,
  sourceId: 'PC',
  stopCode: '101',
  stopName: 'Catalunya',
  stopDesc: null,
  isWheelchairBoarding: true,
  geom: { type: 'Point', coordinates: [2.1689, 41.3866] },
};

const l6 = {
  routeId: 'f0e1d2c3-0000-4000-8000-000000000006',
  agencyId: FGC,
  sourceId: 'L6',
  routeShortName: 'L6',
  routeLongName: 'Reina Elisenda - Pl. Catalunya',
  routeType: TRoute.SUBWAY,
  routeColor: 0x7a88bfff,
  routeTextColor: 0x000000ff,
  routeDesc: null,
  trips: [],
};

function nearby(query: Partial<NearbyQueryDto> = {}): NearbyQueryDto {
  return Object.assign(new NearbyQueryDto(), query);
}

describe('StopsService', () => {
  let service: StopsService;
  const qb = {
    innerJoinAndSelect: jest.fn(),
    andWhere: jest.fn(),
    addSelect: jest.fn(),
    setParameters: jest.fn(),
    orderBy: jest.fn(),
    getMany: jest.fn(),
    getRawAndEntities: jest.fn(),
  };
  const stopsRepo = {
    createQueryBuilder: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
  };
  const stopRoutesRepo = { find: jest.fn() };
  const findOneOrFail = jest.fn();

  beforeEach(async () => {
    jest.resetAllMocks();
    for (const method of [
      'innerJoinAndSelect',
      'andWhere',
      'addSelect',
      'setParameters',
      'orderBy',
    ] as const) {
      qb[method].mockReturnValue(qb);
    }
    stopsRepo.createQueryBuilder.mockReturnValue(qb);

    const moduleRef = await Test.createTestingModule({
      providers: [
        StopsService,
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: getRepositoryToken(StopRoute), useValue: stopRoutesRepo },
        { provide: ProvidersService, useValue: { findOneOrFail } },
      ],
    }).compile();

    service = moduleRef.get(StopsService);
  });

  describe('findAll', () => {
    it('returns every stop keyed by agencyId, ordered by name', async () => {
      qb.getMany.mockResolvedValue([catalunya, diagonal]);

      const stops = await service.findAll(nearby());

      expect(qb.orderBy).toHaveBeenCalledWith('stop.stopName', 'ASC');
      expect(qb.andWhere).not.toHaveBeenCalled();
      expect(Object.keys(stops)).toEqual([FGC, TMB]);
      expect(stops[FGC]).toEqual([catalunyaResponse]);
      expect(stops[TMB][0].stopId).toBe(diagonal.locationId);
    });

    it('with lat and lon, only returns the stops within the radius', async () => {
      qb.getRawAndEntities.mockResolvedValue({
        entities: [catalunya],
        raw: [{ stop_location_id: catalunya.locationId, distance: 152.7 }],
      });

      const stops = await service.findAll(
        nearby({ lat: 41.3851, lon: 2.1734, radius: 300 }),
      );

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('ST_DWithin(location.geom'),
      );
      expect(qb.setParameters).toHaveBeenCalledWith({
        lat: 41.3851,
        lon: 2.1734,
        radius: 300,
      });
      expect(qb.orderBy).toHaveBeenCalledWith('distance', 'ASC');
      expect(stops[FGC]).toEqual([{ ...catalunyaResponse, distance: 153 }]);
    });
  });

  describe('findByAgency', () => {
    it('returns the stops of the agency', async () => {
      qb.getMany.mockResolvedValue([catalunya]);

      await expect(service.findByAgency(FGC, nearby())).resolves.toEqual([
        catalunyaResponse,
      ]);
      expect(findOneOrFail).toHaveBeenCalledWith(FGC);
      expect(qb.andWhere).toHaveBeenCalledWith('stop.agencyId = :agencyId', {
        agencyId: FGC,
      });
    });

    it('throws NotFoundException when the agency does not exist', async () => {
      findOneOrFail.mockRejectedValue(new NotFoundException());

      await expect(service.findByAgency(FGC, nearby())).rejects.toThrow(
        NotFoundException,
      );
      expect(stopsRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('returns the stop with the lines that call at it', async () => {
      stopsRepo.findOne.mockResolvedValue(catalunya);
      stopRoutesRepo.find.mockResolvedValue([
        { stopId: catalunya.locationId, routeId: l6.routeId, route: l6 },
      ]);

      const stop = await service.findOne(FGC, catalunya.locationId);

      expect(stopsRepo.findOne).toHaveBeenCalledWith({
        relations: { location: true },
        where: { agencyId: FGC, locationId: catalunya.locationId },
      });
      expect(stopRoutesRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { stopId: catalunya.locationId } }),
      );
      expect(stop).toEqual({
        ...catalunyaResponse,
        lines: [
          {
            routeId: l6.routeId,
            agencyId: FGC,
            sourceId: 'L6',
            routeShortName: 'L6',
            routeLongName: 'Reina Elisenda - Pl. Catalunya',
            routeType: TRoute.SUBWAY,
            routeColor: 0x7a88bfff,
            routeTextColor: 0x000000ff,
            routeDesc: null,
          },
        ],
      });
      expect(stop.lines[0]).toBeInstanceOf(LineResponseDto);
    });

    it('throws NotFoundException when the stop does not exist', async () => {
      stopsRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne(FGC, catalunya.locationId)).rejects.toThrow(
        NotFoundException,
      );
      expect(stopRoutesRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('findByIds', () => {
    it('returns the summaries of the given stops', async () => {
      stopsRepo.find.mockResolvedValue([catalunya]);

      await expect(service.findByIds([catalunya.locationId])).resolves.toEqual([
        catalunyaResponse,
      ]);
      expect(stopsRepo.find).toHaveBeenCalledWith({
        relations: { location: true },
        where: { locationId: In([catalunya.locationId]) },
      });
    });

    it('does not query the database without ids', async () => {
      await expect(service.findByIds([])).resolves.toEqual([]);
      expect(stopsRepo.find).not.toHaveBeenCalled();
    });
  });
});
