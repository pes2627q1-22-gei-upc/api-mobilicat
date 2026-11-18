import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In, QueryFailedError } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { FavouriteLocation } from '../../database/entities/user/favourite-location.entity';
import { StationType } from './enums/station-type.enum';
import { FavouriteStationsService } from './favourite-stations.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const FGC = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const BICING = '2c3d4e5f-0000-4000-8000-0000000000b1';
const CATALUNYA = 'a1b2c3d4-0000-4000-8000-000000000001';
const BICING_1 = 'b1b2c3d4-0000-4000-8000-000000000001';
const PARKING = 'c1b2c3d4-0000-4000-8000-000000000001';

const catalunya = {
  locationId: CATALUNYA,
  agencyId: FGC,
  stopName: 'Catalunya',
  location: {
    locationId: CATALUNYA,
    geom: { type: 'Point', coordinates: [2.1689, 41.3866] },
  },
} as unknown as Stop;

const bicing1 = {
  locationId: BICING_1,
  agencyId: BICING,
  name: 'GRAN VIA CORTS CATALANES, 760',
  location: {
    locationId: BICING_1,
    geom: { type: 'Point', coordinates: [2.1805, 41.3979] },
  },
} as unknown as DockingStation;

const home = {
  favLocId: 'f0000000-0000-4000-8000-000000000001',
  userId: USER,
  locationId: CATALUNYA,
  name: 'Casa',
  color: 0x7a88bfff,
};

const work = {
  favLocId: 'f0000000-0000-4000-8000-000000000002',
  userId: USER,
  locationId: BICING_1,
  name: 'Feina',
  color: 0xff0000ff,
};

const homeResponse = {
  stationId: CATALUNYA,
  type: StationType.STOP,
  name: 'Casa',
  color: 0x7a88bfff,
  stationName: 'Catalunya',
  agencyId: FGC,
  geom: { type: 'Point', coordinates: [2.1689, 41.3866] },
};

const workResponse = {
  stationId: BICING_1,
  type: StationType.DOCKING_STATION,
  name: 'Feina',
  color: 0xff0000ff,
  stationName: 'GRAN VIA CORTS CATALANES, 760',
  agencyId: BICING,
  geom: { type: 'Point', coordinates: [2.1805, 41.3979] },
};

function uniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError(
    'INSERT INTO "favourite_locations"',
    [],
    Object.assign(new Error('duplicate key'), { code: '23505', constraint }),
  );
}

describe('FavouriteStationsService', () => {
  let service: FavouriteStationsService;
  const favouritesRepo = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const stopsRepo = { find: jest.fn() };
  const dockingStationsRepo = { find: jest.fn() };

  /** Makes the station lookups find these rows (and nothing else). */
  function givenStations(stops: Stop[], dockingStations: DockingStation[]) {
    stopsRepo.find.mockResolvedValue(stops);
    dockingStationsRepo.find.mockResolvedValue(dockingStations);
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    favouritesRepo.create.mockImplementation(
      (fields: Partial<FavouriteLocation>) => ({ ...fields }),
    );
    favouritesRepo.save.mockImplementation((row: FavouriteLocation) => row);
    givenStations([], []);

    const moduleRef = await Test.createTestingModule({
      providers: [
        FavouriteStationsService,
        {
          provide: getRepositoryToken(FavouriteLocation),
          useValue: favouritesRepo,
        },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        {
          provide: getRepositoryToken(DockingStation),
          useValue: dockingStationsRepo,
        },
      ],
    }).compile();

    service = moduleRef.get(FavouriteStationsService);
  });

  describe('findAll', () => {
    it("returns the user's stops and docking stations, by name", async () => {
      favouritesRepo.find.mockResolvedValue([home, work]);
      givenStations([catalunya], [bicing1]);

      await expect(service.findAll(USER)).resolves.toEqual([
        homeResponse,
        workResponse,
      ]);
      expect(favouritesRepo.find).toHaveBeenCalledWith({
        where: { userId: USER },
        order: { name: 'ASC' },
      });
      const where = { locationId: In([CATALUNYA, BICING_1]) };
      expect(stopsRepo.find).toHaveBeenCalledWith({
        relations: { location: true },
        where,
      });
      expect(dockingStationsRepo.find).toHaveBeenCalledWith({
        relations: { location: true },
        where,
      });
    });

    it('leaves out favourite locations that are not stations', async () => {
      favouritesRepo.find.mockResolvedValue([
        home,
        { ...home, locationId: PARKING, name: 'Parking' },
      ]);
      givenStations([catalunya], []);

      await expect(service.findAll(USER)).resolves.toEqual([homeResponse]);
    });

    it('returns an empty list without looking up stations', async () => {
      favouritesRepo.find.mockResolvedValue([]);

      await expect(service.findAll(USER)).resolves.toEqual([]);
      expect(stopsRepo.find).not.toHaveBeenCalled();
      expect(dockingStationsRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    const dto = { stationId: CATALUNYA, name: 'Casa', color: 0x7a88bfff };

    it('saves a stop as frequent', async () => {
      givenStations([catalunya], []);

      await expect(service.create(USER, dto)).resolves.toEqual(homeResponse);
      expect(favouritesRepo.save).toHaveBeenCalledWith({
        userId: USER,
        locationId: CATALUNYA,
        name: 'Casa',
        color: 0x7a88bfff,
      });
    });

    it('saves a docking station as frequent', async () => {
      givenStations([], [bicing1]);

      await expect(
        service.create(USER, {
          stationId: BICING_1,
          name: 'Feina',
          color: 0xff0000ff,
        }),
      ).resolves.toEqual(workResponse);
    });

    it('answers 404 for a location that is not a station', async () => {
      await expect(
        service.create(USER, { ...dto, stationId: PARKING }),
      ).rejects.toThrow(NotFoundException);
      expect(favouritesRepo.save).not.toHaveBeenCalled();
    });

    it('answers 409 for a station already saved', async () => {
      givenStations([catalunya], []);
      favouritesRepo.save.mockRejectedValue(
        uniqueViolation('uq_favourite_locations_user_id_location_id'),
      );

      await expect(service.create(USER, dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('rethrows other database errors', async () => {
      givenStations([catalunya], []);
      const error = uniqueViolation('another_constraint');
      favouritesRepo.save.mockRejectedValue(error);

      await expect(service.create(USER, dto)).rejects.toBe(error);
    });
  });

  describe('update', () => {
    it('changes only the fields sent', async () => {
      favouritesRepo.findOneBy.mockResolvedValue({ ...home });
      givenStations([catalunya], []);

      await expect(
        service.update(USER, CATALUNYA, { name: 'Casa nova' }),
      ).resolves.toEqual({ ...homeResponse, name: 'Casa nova' });
      expect(favouritesRepo.findOneBy).toHaveBeenCalledWith({
        userId: USER,
        locationId: CATALUNYA,
      });
      expect(favouritesRepo.save).toHaveBeenCalledWith({
        ...home,
        name: 'Casa nova',
      });
    });

    it('changes the color', async () => {
      favouritesRepo.findOneBy.mockResolvedValue({ ...home });
      givenStations([catalunya], []);

      await expect(
        service.update(USER, CATALUNYA, { color: 0x000000ff }),
      ).resolves.toEqual({ ...homeResponse, color: 0x000000ff });
    });

    it('answers 404 if the user has not saved it', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.update(USER, CATALUNYA, { name: 'Casa' }),
      ).rejects.toThrow(NotFoundException);
      expect(favouritesRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it("deletes the user's favourite", async () => {
      favouritesRepo.delete.mockResolvedValue({ affected: 1 });

      await expect(service.remove(USER, CATALUNYA)).resolves.toBeUndefined();
      expect(favouritesRepo.delete).toHaveBeenCalledWith({
        userId: USER,
        locationId: CATALUNYA,
      });
    });

    it('answers 404 if the user has not saved it', async () => {
      favouritesRepo.delete.mockResolvedValue({ affected: 0 });

      await expect(service.remove(USER, CATALUNYA)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
