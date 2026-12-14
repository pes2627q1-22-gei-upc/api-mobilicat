import {
  BadRequestException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserAvatar } from '../../database/entities/user/user-avatar.entity';
import { JPEG, PNG } from './helpers/image.fixture';
import { UserAvatarService } from './user-avatar.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';

describe('UserAvatarService', () => {
  let service: UserAvatarService;
  const avatarsRepo = {
    upsert: jest.fn(),
    delete: jest.fn(),
    findOneBy: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        UserAvatarService,
        { provide: getRepositoryToken(UserAvatar), useValue: avatarsRepo },
      ],
    }).compile();

    service = moduleRef.get(UserAvatarService);
  });

  describe('set', () => {
    it('saves the image with its type, replacing the old one', async () => {
      await service.set(USER, 'image/jpeg', JPEG);

      expect(avatarsRepo.upsert).toHaveBeenCalledWith(
        {
          userId: USER,
          contentType: 'image/jpeg',
          image: JPEG,
          updatedAt: expect.any(Date) as Date,
        },
        ['userId'],
      );
    });

    it('stores the type without parameters, in lowercase', async () => {
      await service.set(USER, 'Image/PNG; foo=bar', PNG);

      expect(avatarsRepo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ contentType: 'image/png' }),
        ['userId'],
      );
    });

    it.each([
      ['no Content-Type', undefined],
      ['a GIF', 'image/gif'],
      ['JSON', 'application/json'],
    ])('answers 415 to %s', async (_, contentType) => {
      await expect(service.set(USER, contentType, JPEG)).rejects.toThrow(
        UnsupportedMediaTypeException,
      );
      expect(avatarsRepo.upsert).not.toHaveBeenCalled();
    });

    it.each([
      ['an empty body', Buffer.alloc(0)],
      ['a body that is not a Buffer', {}],
      ['a PNG sent as a JPEG', PNG],
      ['bytes that are no image', Buffer.from('hola')],
    ])('answers 400 to %s', async (_, body) => {
      await expect(service.set(USER, 'image/jpeg', body)).rejects.toThrow(
        BadRequestException,
      );
      expect(avatarsRepo.upsert).not.toHaveBeenCalled();
    });
  });

  it('removes the picture of the user', async () => {
    await service.remove(USER);

    expect(avatarsRepo.delete).toHaveBeenCalledWith({ userId: USER });
  });

  it('finds the picture of the user', async () => {
    const avatar = { userId: USER, contentType: 'image/png', image: PNG };
    avatarsRepo.findOneBy.mockResolvedValue(avatar);

    await expect(service.find(USER)).resolves.toBe(avatar);
    expect(avatarsRepo.findOneBy).toHaveBeenCalledWith({ userId: USER });
  });
});
