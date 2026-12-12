import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { QueryFailedError } from 'typeorm';
import { BlockAppeal } from '../../database/entities/community/block-appeal.entity';
import { UserBlock } from '../../database/entities/community/user-block.entity';
import { TAppealStatus } from '../../database/enums';
import { BlocksService } from './blocks.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const AT = new Date('2026-12-12T08:00:00Z');
const block = {
  blockId: 'b1',
  userId: USER,
  reason: 'Spam',
  blockedAt: AT,
  blockedUntil: null,
};
const restriction = { reason: 'Spam', blockedAt: AT, blockedUntil: null };
const appeal = {
  appealId: 'a1',
  status: TAppealStatus.PENDING,
  message: 'Ha estat un malentès',
  createdAt: AT,
  resolution: null,
};

describe('BlocksService', () => {
  let service: BlocksService;
  const blocksRepo = { findOne: jest.fn() };
  const appealsRepo = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    blocksRepo.findOne.mockResolvedValue(block);
    appealsRepo.create.mockImplementation((value: unknown) => value);
    appealsRepo.save.mockResolvedValue(appeal);
    const moduleRef = await Test.createTestingModule({
      providers: [
        BlocksService,
        { provide: getRepositoryToken(UserBlock), useValue: blocksRepo },
        { provide: getRepositoryToken(BlockAppeal), useValue: appealsRepo },
      ],
    }).compile();
    service = moduleRef.get(BlocksService);
  });

  it('lets an account without a block through', async () => {
    blocksRepo.findOne.mockResolvedValue(null);
    await expect(service.assertNotBlocked(USER)).resolves.toBeUndefined();
  });

  it('stops a blocked account with the code the app expects', async () => {
    await expect(service.assertNotBlocked(USER)).rejects.toMatchObject({
      status: 403,
      errorCode: 'account_blocked',
      restriction,
    });
  });

  it('gives the state of an account that is not blocked', async () => {
    blocksRepo.findOne.mockResolvedValue(null);
    await expect(service.status(USER)).resolves.toEqual({
      restriction: null,
      blockAppeal: null,
    });
  });

  it('gives the block and its last appeal', async () => {
    appealsRepo.findOne.mockResolvedValue({ ...appeal, resolvedById: null });
    await expect(service.status(USER)).resolves.toEqual({
      restriction,
      blockAppeal: appeal,
    });
    expect(appealsRepo.findOne).toHaveBeenCalledWith({
      where: { blockId: 'b1' },
      order: { createdAt: 'DESC' },
    });
  });

  it('saves the appeal of a blocked account', async () => {
    await expect(service.appeal(USER, appeal.message)).resolves.toEqual(appeal);
    expect(appealsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ blockId: 'b1', message: appeal.message }),
    );
  });

  it('answers 409 to an appeal of an account that is not blocked', async () => {
    blocksRepo.findOne.mockResolvedValue(null);
    await expect(service.appeal(USER, appeal.message)).rejects.toMatchObject({
      status: 409,
    });
    expect(appealsRepo.save).not.toHaveBeenCalled();
  });

  it('answers 409 to a second pending appeal', async () => {
    appealsRepo.save.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error(), {
          code: '23505',
          constraint: 'uq_block_appeals_block_id_pending',
        }),
      ),
    );
    await expect(service.appeal(USER, appeal.message)).rejects.toMatchObject({
      status: 409,
    });
  });
});
