import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  type EntityManager,
  type FindOptionsWhere,
  In,
  IsNull,
  MoreThan,
  Repository,
} from 'typeorm';
import { isUniqueViolation } from '../../common/helpers/unique-violation.helper';
import { BlockAppeal } from '../../database/entities/community/block-appeal.entity';
import { UserBlock } from '../../database/entities/community/user-block.entity';
import { TAppealStatus } from '../../database/enums';
import { AccountBlockedException } from './account-blocked.exception';
import type {
  BlockAppealResponseDto,
  ModerationStatusResponseDto,
  RestrictionResponseDto,
} from './dto/moderation-status-response.dto';

export function toRestriction(block: UserBlock): RestrictionResponseDto {
  return {
    reason: block.reason,
    blockedAt: block.blockedAt,
    blockedUntil: block.blockedUntil,
  };
}

export function toAppealResponse(appeal: BlockAppeal): BlockAppealResponseDto {
  return {
    appealId: appeal.appealId,
    status: appeal.status,
    message: appeal.message,
    createdAt: appeal.createdAt,
    resolution: appeal.resolution,
  };
}

/** Conditions of a `find` for the blocks in force at `now` (an OR). */
export function activeBlockWhere(now: Date): FindOptionsWhere<UserBlock>[] {
  return [
    { liftedAt: IsNull(), blockedUntil: IsNull() },
    { liftedAt: IsNull(), blockedUntil: MoreThan(now) },
  ];
}

/** Blocked accounts, and their requests to be unblocked. */
@Injectable()
export class BlocksService {
  constructor(
    @InjectRepository(UserBlock)
    private readonly blocksRepo: Repository<UserBlock>,
    @InjectRepository(BlockAppeal)
    private readonly appealsRepo: Repository<BlockAppeal>,
  ) {}

  /** The block of the user in force now, or null. */
  findActive(userId: string): Promise<UserBlock | null> {
    return this.blocksRepo.findOne({
      where: activeBlockWhere(new Date()).map((where) => ({
        ...where,
        userId,
      })),
    });
  }

  /** The blocks in force now of these users. */
  findActiveOf(userIds: string[]): Promise<UserBlock[]> {
    return this.blocksRepo.find({
      where: activeBlockWhere(new Date()).map((where) => ({
        ...where,
        userId: In(userIds),
      })),
    });
  }

  /** Which of these users are blocked now. Nulls are ignored. */
  async findBlockedIds(userIds: (string | null)[]): Promise<Set<string>> {
    const ids = [...new Set(userIds.filter((id) => id !== null))];
    if (ids.length === 0) {
      return new Set();
    }
    const blocks = await this.findActiveOf(ids);
    return new Set(blocks.map((block) => block.userId));
  }

  /** Blocks a user: 409 if they already are. */
  async block(
    userId: string,
    adminId: string,
    { reason, blockedUntil }: Pick<UserBlock, 'reason' | 'blockedUntil'>,
  ): Promise<void> {
    if (await this.findActive(userId)) {
      throw alreadyBlocked();
    }
    try {
      await this.blocksRepo.manager.transaction(async (manager) => {
        // One that ended by itself is still not lifted
        await this.liftIn(manager, userId, adminId);
        await manager.insert(UserBlock, {
          userId,
          reason,
          blockedUntil,
          blockedById: adminId,
        });
      });
    } catch (error) {
      // Two administrators at the same time
      if (isUniqueViolation(error, 'uq_user_blocks_user_id_not_lifted')) {
        throw alreadyBlocked();
      }
      throw error;
    }
  }

  /**
   * Unblocks a user, accepting their pending appeal. False if they were not
   * blocked.
   */
  lift(userId: string, adminId: string): Promise<boolean> {
    return this.blocksRepo.manager.transaction((manager) =>
      this.liftIn(manager, userId, adminId),
    );
  }

  /** Like lift(), inside the transaction of `manager`. */
  async liftIn(
    manager: EntityManager,
    userId: string,
    adminId: string,
  ): Promise<boolean> {
    const block = await manager.findOneBy(UserBlock, {
      userId,
      liftedAt: IsNull(),
    });
    if (!block) {
      return false;
    }
    const now = new Date();
    const { blockId } = block;
    await manager.update(UserBlock, { blockId }, { liftedAt: now });
    await manager.update(
      BlockAppeal,
      { blockId, status: TAppealStatus.PENDING },
      {
        status: TAppealStatus.ACCEPTED,
        resolvedAt: now,
        resolvedById: adminId,
      },
    );
    return true;
  }

  /** Throws the 403 `account_blocked` if the user is blocked. */
  async assertNotBlocked(userId: string): Promise<void> {
    const block = await this.findActive(userId);
    if (block) {
      throw new AccountBlockedException(toRestriction(block));
    }
  }

  /** Whether the user is blocked, with their last appeal of this block. */
  async status(userId: string): Promise<ModerationStatusResponseDto> {
    const block = await this.findActive(userId);
    if (!block) {
      return { restriction: null, blockAppeal: null };
    }
    const appeal = await this.appealsRepo.findOne({
      where: { blockId: block.blockId },
      order: { createdAt: 'DESC' },
    });
    return {
      restriction: toRestriction(block),
      blockAppeal: appeal && toAppealResponse(appeal),
    };
  }

  /**
   * Asks to be unblocked: 409 if the account is not blocked or already has a
   * request waiting for an answer.
   */
  async appeal(
    userId: string,
    message: string,
  ): Promise<BlockAppealResponseDto> {
    const block = await this.findActive(userId);
    if (!block) {
      throw new ConflictException('Your account is not blocked');
    }
    try {
      return toAppealResponse(
        await this.appealsRepo.save(
          this.appealsRepo.create({
            blockId: block.blockId,
            message,
            status: TAppealStatus.PENDING,
            resolution: null,
          }),
        ),
      );
    } catch (error) {
      // The index also covers two requests at the same time
      if (isUniqueViolation(error, 'uq_block_appeals_block_id_pending')) {
        throw new ConflictException('You already have a pending appeal');
      }
      throw error;
    }
  }
}

function alreadyBlocked(): ConflictException {
  return new ConflictException('The account is already blocked');
}
