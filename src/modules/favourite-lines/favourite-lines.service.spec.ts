import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import {
  FAVOURITE_LINES_PK,
  FavouriteLine,
} from '../../database/entities/user/favourite-line.entity';
import { TRoute } from '../../database/enums';
import { FavouriteLinesService } from './favourite-lines.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const FGC = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const L7 = 'a1b2c3d4-0000-4000-8000-000000000001';

const l7 = {
  routeId: L7,
  agencyId: FGC,
  sourceId: 'L7',
  routeShortName: 'L7',
  routeLongName: 'Pl. Catalunya - Av. Tibidabo',
  routeType: TRoute.SUBWAY,
  routeColor: 0xaa8b2eff,
  routeTextColor: 0xffffffff,
  routeDesc: null,
};

// What the response embeds: the same fields as the line
const line = l7;

const school = {
  userId: USER,
  routeId: L7,
  name: 'Al cole',
  color: 0x7a88bfff,
};

const schoolResponse = {
  routeId: L7,
  name: 'Al cole',
  color: 0x7a88bfff,
  line,
};

function duplicate(constraint: string): QueryFailedError {
  return new QueryFailedError(
    'INSERT INTO "favourite_lines"',
    [],
    Object.assign(new Error('duplicate key'), { code: '23505', constraint }),
  );
}

describe('FavouriteLinesService', () => {
  let service: FavouriteLinesService;
  const favouritesRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const routesRepo = { findOneBy: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    favouritesRepo.create.mockImplementation(
      (fields: Partial<FavouriteLine>) => ({ ...fields }),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        FavouriteLinesService,
        {
          provide: getRepositoryToken(FavouriteLine),
          useValue: favouritesRepo,
        },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
      ],
    }).compile();

    service = moduleRef.get(FavouriteLinesService);
  });

  describe('findAll', () => {
    it("returns the user's lines, with the line, by name", async () => {
      favouritesRepo.find.mockResolvedValue([{ ...school, route: l7 }]);

      await expect(service.findAll(USER)).resolves.toEqual([schoolResponse]);
      expect(favouritesRepo.find).toHaveBeenCalledWith({
        where: { userId: USER },
        relations: { route: true },
        order: { name: 'ASC' },
      });
    });

    it('returns an empty list', async () => {
      favouritesRepo.find.mockResolvedValue([]);

      await expect(service.findAll(USER)).resolves.toEqual([]);
    });
  });

  describe('create', () => {
    const dto = { routeId: L7, name: 'Al cole', color: 0x7a88bfff };

    beforeEach(() => {
      routesRepo.findOneBy.mockResolvedValue(l7);
    });

    it('saves a line as frequent', async () => {
      await expect(service.create(USER, dto)).resolves.toEqual(schoolResponse);
      expect(routesRepo.findOneBy).toHaveBeenCalledWith({ routeId: L7 });
      expect(favouritesRepo.insert).toHaveBeenCalledWith(school);
      expect(favouritesRepo.save).not.toHaveBeenCalled();
    });

    it('takes the color of the line if none is sent', async () => {
      await expect(
        service.create(USER, { routeId: L7, name: 'Al cole' }),
      ).resolves.toEqual({ ...schoolResponse, color: 0xaa8b2eff });
    });

    it('takes the short name of the line if none is sent', async () => {
      await expect(
        service.create(USER, { routeId: L7, color: 0x7a88bfff }),
      ).resolves.toEqual({ ...schoolResponse, name: 'L7' });
    });

    it('takes the long name of a line without a short name', async () => {
      routesRepo.findOneBy.mockResolvedValue({ ...l7, routeShortName: null });

      await expect(service.create(USER, { routeId: L7 })).resolves.toEqual(
        expect.objectContaining({
          name: 'Pl. Catalunya - Av. Tibidabo',
          color: 0xaa8b2eff,
        }),
      );
    });

    it('stores and returns the id as Postgres gives it', async () => {
      await expect(
        service.create(USER, { ...dto, routeId: L7.toUpperCase() }),
      ).resolves.toEqual(schoolResponse);
      expect(favouritesRepo.insert).toHaveBeenCalledWith(school);
    });

    it('answers 404 for an unknown line', async () => {
      routesRepo.findOneBy.mockResolvedValue(null);

      await expect(service.create(USER, dto)).rejects.toThrow(
        NotFoundException,
      );
      expect(favouritesRepo.insert).not.toHaveBeenCalled();
    });

    it('answers 409 for a line already saved', async () => {
      favouritesRepo.insert.mockRejectedValue(duplicate(FAVOURITE_LINES_PK));

      await expect(service.create(USER, dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('rethrows other database errors', async () => {
      const error = duplicate('another_constraint');
      favouritesRepo.insert.mockRejectedValue(error);

      await expect(service.create(USER, dto)).rejects.toBe(error);
    });
  });

  describe('update', () => {
    const changed = (fields: Partial<FavouriteLine>) => ({
      ...school,
      ...fields,
      route: l7,
    });

    afterEach(() => {
      // Never findOne + save: it undoes concurrent edits and recreates rows
      expect(favouritesRepo.save).not.toHaveBeenCalled();
      expect(favouritesRepo.insert).not.toHaveBeenCalled();
    });

    it('writes only the name when only the name is sent', async () => {
      favouritesRepo.update.mockResolvedValue({ affected: 1 });
      favouritesRepo.findOne.mockResolvedValue(changed({ name: 'Feina' }));

      await expect(
        service.update(USER, L7, { name: 'Feina' }),
      ).resolves.toEqual({ ...schoolResponse, name: 'Feina' });
      expect(favouritesRepo.update).toHaveBeenCalledWith(
        { userId: USER, routeId: L7 },
        { name: 'Feina' },
      );
      expect(favouritesRepo.findOne).toHaveBeenCalledWith({
        where: { userId: USER, routeId: L7 },
        relations: { route: true },
      });
    });

    it('writes only the color when only the color is sent', async () => {
      favouritesRepo.update.mockResolvedValue({ affected: 1 });
      favouritesRepo.findOne.mockResolvedValue(changed({ color: 0x000000ff }));

      await expect(
        service.update(USER, L7, { color: 0x000000ff }),
      ).resolves.toEqual({ ...schoolResponse, color: 0x000000ff });
      expect(favouritesRepo.update).toHaveBeenCalledWith(
        { userId: USER, routeId: L7 },
        { color: 0x000000ff },
      );
    });

    it('writes both fields when both are sent', async () => {
      favouritesRepo.update.mockResolvedValue({ affected: 1 });
      favouritesRepo.findOne.mockResolvedValue(
        changed({ name: 'Feina', color: 0 }),
      );

      await service.update(USER, L7, { name: 'Feina', color: 0 });
      expect(favouritesRepo.update).toHaveBeenCalledWith(
        { userId: USER, routeId: L7 },
        { name: 'Feina', color: 0 },
      );
    });

    it('answers 404 if the user has not saved it (or it was deleted)', async () => {
      favouritesRepo.update.mockResolvedValue({ affected: 0 });

      await expect(service.update(USER, L7, { name: 'Feina' })).rejects.toThrow(
        NotFoundException,
      );
      expect(favouritesRepo.findOne).not.toHaveBeenCalled();
    });

    it('answers 404 if it is deleted right after the update', async () => {
      favouritesRepo.update.mockResolvedValue({ affected: 1 });
      favouritesRepo.findOne.mockResolvedValue(null);

      await expect(service.update(USER, L7, { name: 'Feina' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('treats an empty body as a read', async () => {
      favouritesRepo.findOne.mockResolvedValue(changed({}));

      await expect(service.update(USER, L7, {})).resolves.toEqual(
        schoolResponse,
      );
      expect(favouritesRepo.update).not.toHaveBeenCalled();
    });

    it('answers 404 to an empty body if the user has not saved it', async () => {
      favouritesRepo.findOne.mockResolvedValue(null);

      await expect(service.update(USER, L7, {})).rejects.toThrow(
        NotFoundException,
      );
      expect(favouritesRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it("deletes the user's favourite", async () => {
      favouritesRepo.delete.mockResolvedValue({ affected: 1 });

      await expect(service.remove(USER, L7)).resolves.toBeUndefined();
      expect(favouritesRepo.delete).toHaveBeenCalledWith({
        userId: USER,
        routeId: L7,
      });
    });

    it('answers 404 if the user has not saved it', async () => {
      favouritesRepo.delete.mockResolvedValue({ affected: 0 });

      await expect(service.remove(USER, L7)).rejects.toThrow(NotFoundException);
    });
  });
});
