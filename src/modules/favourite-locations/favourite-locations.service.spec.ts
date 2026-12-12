import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import {
  FavouriteLocation,
  UNIQUE_FAVOURITE_LOCATION_POINT,
} from '../../database/entities/user/favourite-location.entity';
import { FavouriteLocationsService } from './favourite-locations.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const HOME = 'f0000000-0000-4000-8000-000000000001';
const WORK = 'f0000000-0000-4000-8000-000000000002';

const point = (lon: number, lat: number) => ({
  type: 'Point' as const,
  coordinates: [lon, lat],
});

const home = {
  favouriteLocationId: HOME,
  userId: USER,
  name: 'Casa',
  color: 0x7a88bfff,
  geom: point(2.1734, 41.3851),
};

const work = {
  favouriteLocationId: WORK,
  userId: USER,
  name: 'Feina',
  color: 0xff0000ff,
  geom: point(2.1744, 41.4036),
};

const homeResponse = {
  favouriteLocationId: HOME,
  name: 'Casa',
  color: 0x7a88bfff,
  geom: point(2.1734, 41.3851),
};

function uniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError(
    'INSERT INTO "favourite_locations"',
    [],
    Object.assign(new Error('duplicate key'), { code: '23505', constraint }),
  );
}

describe('FavouriteLocationsService', () => {
  let service: FavouriteLocationsService;
  const favouritesRepo = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    // Like TypeORM: the generated id is set on the entity by insert()
    favouritesRepo.create.mockImplementation(
      (fields: Partial<FavouriteLocation>) => ({ ...fields }),
    );
    favouritesRepo.insert.mockImplementation((row: FavouriteLocation) => {
      row.favouriteLocationId = HOME;
      return Promise.resolve({});
    });
    favouritesRepo.update.mockResolvedValue({ affected: 1 });

    const moduleRef = await Test.createTestingModule({
      providers: [
        FavouriteLocationsService,
        {
          provide: getRepositoryToken(FavouriteLocation),
          useValue: favouritesRepo,
        },
      ],
    }).compile();

    service = moduleRef.get(FavouriteLocationsService);
  });

  describe('findAll', () => {
    it("returns the user's favourite locations, by name", async () => {
      favouritesRepo.find.mockResolvedValue([home, work]);

      await expect(service.findAll(USER)).resolves.toEqual([
        homeResponse,
        {
          favouriteLocationId: WORK,
          name: 'Feina',
          color: 0xff0000ff,
          geom: point(2.1744, 41.4036),
        },
      ]);
      expect(favouritesRepo.find).toHaveBeenCalledWith({
        where: { userId: USER },
        order: { name: 'ASC' },
      });
    });

    it('returns an empty list', async () => {
      favouritesRepo.find.mockResolvedValue([]);

      await expect(service.findAll(USER)).resolves.toEqual([]);
    });
  });

  describe('create', () => {
    const dto = { name: 'Casa', color: 0x7a88bfff, lat: 41.3851, lon: 2.1734 };

    it('saves the favourite with its point (GeoJSON order)', async () => {
      await expect(service.create(USER, dto)).resolves.toEqual(homeResponse);
      expect(favouritesRepo.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: USER,
          name: 'Casa',
          color: 0x7a88bfff,
          geom: point(2.1734, 41.3851),
        }),
      );
    });

    it('answers 409 for a point the user already saved', async () => {
      favouritesRepo.insert.mockRejectedValue(
        uniqueViolation(UNIQUE_FAVOURITE_LOCATION_POINT),
      );

      await expect(service.create(USER, dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('rethrows other database errors', async () => {
      const error = uniqueViolation('another_constraint');
      favouritesRepo.insert.mockRejectedValue(error);

      await expect(service.create(USER, dto)).rejects.toBe(error);
    });
  });

  describe('update', () => {
    it('updates only the fields sent', async () => {
      favouritesRepo.findOneBy.mockResolvedValue({
        ...home,
        name: 'Casa nova',
      });

      await expect(
        service.update(USER, HOME, { name: 'Casa nova' }),
      ).resolves.toEqual({ ...homeResponse, name: 'Casa nova' });
      expect(favouritesRepo.update).toHaveBeenCalledWith(
        { userId: USER, favouriteLocationId: HOME },
        { name: 'Casa nova' },
      );
    });

    it('moves the point', async () => {
      favouritesRepo.findOneBy.mockResolvedValue({
        ...home,
        geom: point(2.1744, 41.4036),
      });

      await service.update(USER, HOME, { lat: 41.4036, lon: 2.1744 });

      expect(favouritesRepo.update).toHaveBeenCalledWith(
        { userId: USER, favouriteLocationId: HOME },
        { geom: point(2.1744, 41.4036) },
      );
    });

    it('changes everything at once', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(home);

      await service.update(USER, HOME, {
        name: 'Platja',
        color: 0,
        lat: 41.38,
        lon: 2.19,
      });

      expect(favouritesRepo.update).toHaveBeenCalledWith(
        { userId: USER, favouriteLocationId: HOME },
        { name: 'Platja', color: 0, geom: point(2.19, 41.38) },
      );
    });

    it('returns the favourite as it is after the change', async () => {
      favouritesRepo.findOneBy.mockResolvedValue({ ...home, color: 0 });

      await expect(
        service.update(USER, HOME, { name: 'Casa' }),
      ).resolves.toEqual({ ...homeResponse, color: 0 });
      expect(favouritesRepo.findOneBy).toHaveBeenCalledWith({
        userId: USER,
        favouriteLocationId: HOME,
      });
    });

    it('treats an empty body as a read', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(home);

      await expect(service.update(USER, HOME, {})).resolves.toEqual(
        homeResponse,
      );
      expect(favouritesRepo.update).not.toHaveBeenCalled();
    });

    it('answers 409 when moved onto another favourite point', async () => {
      favouritesRepo.update.mockRejectedValue(
        uniqueViolation(UNIQUE_FAVOURITE_LOCATION_POINT),
      );

      await expect(
        service.update(USER, HOME, { lat: 41.4036, lon: 2.1744 }),
      ).rejects.toThrow(ConflictException);
    });

    it('answers 404 for a favourite that is not there', async () => {
      favouritesRepo.update.mockResolvedValue({ affected: 0 });

      await expect(
        service.update(USER, HOME, { name: 'Casa' }),
      ).rejects.toThrow(NotFoundException);
      expect(favouritesRepo.findOneBy).not.toHaveBeenCalled();
    });

    it('answers 404 to an empty body for a favourite that is not there', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(null);

      await expect(service.update(USER, HOME, {})).rejects.toThrow(
        NotFoundException,
      );
    });

    it('answers 404 if it was deleted right after the update', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.update(USER, HOME, { name: 'Casa' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it("deletes the user's favourite", async () => {
      favouritesRepo.delete.mockResolvedValue({ affected: 1 });

      await expect(service.remove(USER, HOME)).resolves.toBeUndefined();
      expect(favouritesRepo.delete).toHaveBeenCalledWith({
        userId: USER,
        favouriteLocationId: HOME,
      });
    });

    it('answers 404 for a favourite that is not there', async () => {
      favouritesRepo.delete.mockResolvedValue({ affected: 0 });

      await expect(service.remove(USER, HOME)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
