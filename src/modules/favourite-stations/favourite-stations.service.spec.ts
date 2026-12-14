import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import {
  FAVOURITE_DOCKING_STATIONS_PK,
  FavouriteDockingStation,
} from '../../database/entities/user/favourite-docking-station.entity';
import {
  FAVOURITE_STOPS_PK,
  FavouriteStop,
} from '../../database/entities/user/favourite-stop.entity';
import { StationType } from './enums/station-type.enum';
import { FavouriteStationsService } from './favourite-stations.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const FGC = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const BICING = '2c3d4e5f-0000-4000-8000-0000000000b1';
const CATALUNYA = 'a1b2c3d4-0000-4000-8000-000000000001';
const BICING_1 = 'b1b2c3d4-0000-4000-8000-000000000001';
const UNKNOWN = 'c1b2c3d4-0000-4000-8000-000000000001';

const catalunya = {
  stopId: CATALUNYA,
  agencyId: FGC,
  stopName: 'Catalunya',
  geom: { type: 'Point', coordinates: [2.1689, 41.3866] },
} as unknown as Stop;

const bicing1 = {
  stationId: BICING_1,
  agencyId: BICING,
  name: 'GRAN VIA CORTS CATALANES, 760',
  geom: { type: 'Point', coordinates: [2.1805, 41.3979] },
} as unknown as DockingStation;

/** A favourite stop, as the repository returns it with its stop. */
const home = {
  userId: USER,
  stopId: CATALUNYA,
  name: 'Casa',
  color: 0x7a88bfff,
  stop: catalunya,
};

/** A favourite docking station, with its station. */
const work = {
  userId: USER,
  stationId: BICING_1,
  name: 'Feina',
  color: 0xff0000ff,
  station: bicing1,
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
    'INSERT INTO "favourite_stops"',
    [],
    Object.assign(new Error('duplicate key'), { code: '23505', constraint }),
  );
}

const favouriteRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  insert: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
});

describe('FavouriteStationsService', () => {
  let service: FavouriteStationsService;
  const favouriteStopsRepo = favouriteRepo();
  const favouriteDockingStationsRepo = favouriteRepo();
  const stopsRepo = { findOneBy: jest.fn() };
  const dockingStationsRepo = { findOneBy: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    favouriteStopsRepo.find.mockResolvedValue([]);
    favouriteDockingStationsRepo.find.mockResolvedValue([]);
    favouriteStopsRepo.findOne.mockResolvedValue(null);
    favouriteDockingStationsRepo.findOne.mockResolvedValue(null);
    favouriteStopsRepo.delete.mockResolvedValue({ affected: 0 });
    favouriteDockingStationsRepo.delete.mockResolvedValue({ affected: 0 });
    stopsRepo.findOneBy.mockResolvedValue(null);
    dockingStationsRepo.findOneBy.mockResolvedValue(null);

    const moduleRef = await Test.createTestingModule({
      providers: [
        FavouriteStationsService,
        {
          provide: getRepositoryToken(FavouriteStop),
          useValue: favouriteStopsRepo,
        },
        {
          provide: getRepositoryToken(FavouriteDockingStation),
          useValue: favouriteDockingStationsRepo,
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
      favouriteStopsRepo.find.mockResolvedValue([home]);
      favouriteDockingStationsRepo.find.mockResolvedValue([
        { ...work, name: 'Bici' },
      ]);

      await expect(service.findAll(USER)).resolves.toEqual([
        { ...workResponse, name: 'Bici' },
        homeResponse,
      ]);
      expect(favouriteStopsRepo.find).toHaveBeenCalledWith({
        where: { userId: USER },
        relations: { stop: true },
      });
      expect(favouriteDockingStationsRepo.find).toHaveBeenCalledWith({
        where: { userId: USER },
        relations: { station: true },
      });
    });

    it('returns an empty list', async () => {
      await expect(service.findAll(USER)).resolves.toEqual([]);
    });
  });

  describe('create', () => {
    const dto = { stationId: CATALUNYA, name: 'Casa', color: 0x7a88bfff };

    it('saves a stop as frequent', async () => {
      stopsRepo.findOneBy.mockResolvedValue(catalunya);

      await expect(service.create(USER, dto)).resolves.toEqual(homeResponse);
      expect(stopsRepo.findOneBy).toHaveBeenCalledWith({ stopId: CATALUNYA });
      expect(favouriteStopsRepo.insert).toHaveBeenCalledWith({
        userId: USER,
        stopId: CATALUNYA,
        name: 'Casa',
        color: 0x7a88bfff,
      });
      expect(favouriteDockingStationsRepo.insert).not.toHaveBeenCalled();
    });

    it('saves a docking station as frequent', async () => {
      dockingStationsRepo.findOneBy.mockResolvedValue(bicing1);

      await expect(
        service.create(USER, {
          stationId: BICING_1,
          name: 'Feina',
          color: 0xff0000ff,
        }),
      ).resolves.toEqual(workResponse);
      expect(favouriteDockingStationsRepo.insert).toHaveBeenCalledWith({
        userId: USER,
        stationId: BICING_1,
        name: 'Feina',
        color: 0xff0000ff,
      });
      expect(favouriteStopsRepo.insert).not.toHaveBeenCalled();
    });

    it('answers 404 for an id that is not a stop or a station', async () => {
      await expect(
        service.create(USER, { ...dto, stationId: UNKNOWN }),
      ).rejects.toThrow(NotFoundException);
      expect(favouriteStopsRepo.insert).not.toHaveBeenCalled();
      expect(favouriteDockingStationsRepo.insert).not.toHaveBeenCalled();
    });

    it.each([
      ['stop', FAVOURITE_STOPS_PK],
      ['docking station', FAVOURITE_DOCKING_STATIONS_PK],
    ])('answers 409 for a %s already saved', async (_, constraint) => {
      stopsRepo.findOneBy.mockResolvedValue(
        constraint === FAVOURITE_STOPS_PK ? catalunya : null,
      );
      dockingStationsRepo.findOneBy.mockResolvedValue(bicing1);
      favouriteStopsRepo.insert.mockRejectedValue(uniqueViolation(constraint));
      favouriteDockingStationsRepo.insert.mockRejectedValue(
        uniqueViolation(constraint),
      );

      await expect(service.create(USER, dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('rethrows other database errors', async () => {
      stopsRepo.findOneBy.mockResolvedValue(catalunya);
      const error = uniqueViolation('another_constraint');
      favouriteStopsRepo.insert.mockRejectedValue(error);

      await expect(service.create(USER, dto)).rejects.toBe(error);
    });
  });

  describe('update', () => {
    it('changes only the fields sent', async () => {
      favouriteStopsRepo.findOne.mockResolvedValue(home);

      await expect(
        service.update(USER, CATALUNYA, { name: 'Casa nova' }),
      ).resolves.toEqual({ ...homeResponse, name: 'Casa nova' });
      expect(favouriteStopsRepo.findOne).toHaveBeenCalledWith({
        where: { userId: USER, stopId: CATALUNYA },
        relations: { stop: true },
      });
      expect(favouriteStopsRepo.update).toHaveBeenCalledWith(
        { userId: USER, stopId: CATALUNYA },
        { name: 'Casa nova' },
      );
    });

    it('changes the color of a docking station', async () => {
      favouriteDockingStationsRepo.findOne.mockResolvedValue(work);

      await expect(
        service.update(USER, BICING_1, { color: 0x000000ff }),
      ).resolves.toEqual({ ...workResponse, color: 0x000000ff });
      expect(favouriteDockingStationsRepo.update).toHaveBeenCalledWith(
        { userId: USER, stationId: BICING_1 },
        { color: 0x000000ff },
      );
      expect(favouriteStopsRepo.update).not.toHaveBeenCalled();
    });

    it('an empty body is a read', async () => {
      favouriteStopsRepo.findOne.mockResolvedValue(home);

      await expect(service.update(USER, CATALUNYA, {})).resolves.toEqual(
        homeResponse,
      );
      expect(favouriteStopsRepo.update).not.toHaveBeenCalled();
    });

    it('answers 404 if the user has not saved it', async () => {
      await expect(
        service.update(USER, CATALUNYA, { name: 'Casa' }),
      ).rejects.toThrow(NotFoundException);
      expect(favouriteStopsRepo.update).not.toHaveBeenCalled();
      expect(favouriteDockingStationsRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it("deletes the user's favourite, whichever kind it is", async () => {
      favouriteStopsRepo.delete.mockResolvedValue({ affected: 1 });

      await expect(service.remove(USER, CATALUNYA)).resolves.toBeUndefined();
      expect(favouriteStopsRepo.delete).toHaveBeenCalledWith({
        userId: USER,
        stopId: CATALUNYA,
      });
      expect(favouriteDockingStationsRepo.delete).toHaveBeenCalledWith({
        userId: USER,
        stationId: CATALUNYA,
      });
    });

    it('answers 404 if the user has not saved it', async () => {
      await expect(service.remove(USER, CATALUNYA)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
