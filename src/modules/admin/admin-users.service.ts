import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import { containsPattern } from '../../common/validation/escape-like';
import { BlockAppeal } from '../../database/entities/community/block-appeal.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { User } from '../../database/entities/user/user.entity';
import { TAppealStatus, TReportStatus, TRole } from '../../database/enums';
import { BlocksService, toRestriction } from '../moderation/blocks.service';
import { BlockUserDto, ResolveAppealDto } from './dto/admin-actions.dto';
import { pageWindow } from './dto/admin-page-query.dto';
import {
  AdminAppealsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin-queries.dto';
import type {
  AdminAppealsPageDto,
  AdminUserDto,
  AdminUsersPageDto,
} from './dto/admin-responses.dto';
import { toUserRef } from './helpers/admin-names.helper';

// A block in force now, for a query on users
const BLOCKED_NOW =
  'EXISTS (SELECT 1 FROM "user_blocks" "b" ' +
  'WHERE "b"."user_id" = "user"."user_id" AND "b"."lifted_at" IS NULL ' +
  'AND ("b"."blocked_until" IS NULL OR "b"."blocked_until" > now()))';

/** Accounts for the panel: who they are, their blocks and their appeals. */
@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    @InjectRepository(ContentReport)
    private readonly reportsRepo: Repository<ContentReport>,
    @InjectRepository(BlockAppeal)
    private readonly appealsRepo: Repository<BlockAppeal>,
    private readonly blocks: BlocksService,
  ) {}

  /** A page of active accounts, by nickname. */
  async findPage(query: AdminUsersQueryDto): Promise<AdminUsersPageDto> {
    const { skip, take } = pageWindow(query);
    const builder = this.usersRepo
      .createQueryBuilder('user')
      .orderBy('user.nickname', 'ASC')
      .skip(skip)
      .take(take);
    if (query.search) {
      const pattern = containsPattern(query.search);
      builder.andWhere(
        new Brackets((where) =>
          where
            .where('user.nickname ILIKE :pattern', { pattern })
            .orWhere('user.preferredName ILIKE :pattern', { pattern })
            .orWhere('user.email ILIKE :pattern', { pattern }),
        ),
      );
    }
    if (query.blocked) {
      builder.andWhere(BLOCKED_NOW);
    }
    const [users, total] = await builder.getManyAndCount();
    return { items: await this.toResponses(users), total };
  }

  /** Accounts blocked now. */
  countBlocked(): Promise<number> {
    return this.usersRepo
      .createQueryBuilder('user')
      .where(BLOCKED_NOW)
      .getCount();
  }

  /**
   * Blocks an account: 404 if it does not exist, 403 if it is an
   * administrator, 409 if it is already blocked.
   */
  async block(
    adminId: string,
    userId: string,
    { reason, blockedUntil }: BlockUserDto,
  ): Promise<AdminUserDto> {
    const until = blockedUntil ? new Date(blockedUntil) : null;
    if (until && until <= new Date()) {
      throw new BadRequestException('blockedUntil must be in the future');
    }
    const user = await this.findOneOrFail(userId);
    // Also keeps administrators from blocking themselves
    if (user.role === TRole.ADMIN) {
      throw new ForbiddenException('An administrator cannot be blocked');
    }
    await this.blocks.block(userId, adminId, {
      reason: reason || null,
      blockedUntil: until,
    });
    return this.toResponse(user);
  }

  /** Lifts the block of an account: 404 without one, 409 if not blocked. */
  async unblock(adminId: string, userId: string): Promise<AdminUserDto> {
    const user = await this.findOneOrFail(userId);
    if (!(await this.blocks.lift(userId, adminId))) {
      throw new ConflictException('The account is not blocked');
    }
    return this.toResponse(user);
  }

  /** A page of appeals. The pending ones, the oldest first. */
  async findAppeals(query: AdminAppealsQueryDto): Promise<AdminAppealsPageDto> {
    const pending = query.status === TAppealStatus.PENDING;
    const [appeals, total] = await this.appealsOf(query.status)
      .innerJoinAndSelect('block.user', 'user')
      .orderBy('appeal.createdAt', pending ? 'ASC' : 'DESC')
      .skip(pageWindow(query).skip)
      .take(query.limit)
      .getManyAndCount();
    const blocked = await this.blocks.findBlockedIds(
      appeals.map(({ block }) => block.userId),
    );
    return {
      items: appeals.map((appeal) => ({
        appealId: appeal.appealId,
        status: appeal.status,
        message: appeal.message,
        createdAt: appeal.createdAt,
        resolution: appeal.resolution,
        // Not null: the join leaves out the deleted accounts
        user: toUserRef(appeal.block.user, blocked)!,
        restriction: toRestriction(appeal.block),
      })),
      total,
    };
  }

  countPendingAppeals(): Promise<number> {
    return this.appealsOf(TAppealStatus.PENDING)
      .innerJoin('block.user', 'user')
      .getCount();
  }

  /**
   * Answers an appeal; accepting it also unblocks the account. 404 if it does
   * not exist, 409 if it already had an answer.
   */
  async resolveAppeal(
    adminId: string,
    appealId: string,
    { accept, resolution }: ResolveAppealDto,
  ): Promise<void> {
    const appeal = await this.appealsRepo.findOne({
      where: { appealId },
      relations: { block: true },
    });
    if (!appeal) {
      throw new NotFoundException(`Appeal ${appealId} not found`);
    }
    // An appeal is never accepted without unblocking the account
    await this.appealsRepo.manager.transaction(async (manager) => {
      // One conditional write: of two administrators, only one answers
      const { affected } = await manager.update(
        BlockAppeal,
        { appealId, status: TAppealStatus.PENDING },
        {
          status: accept ? TAppealStatus.ACCEPTED : TAppealStatus.REJECTED,
          resolution: resolution || null,
          resolvedAt: new Date(),
          resolvedById: adminId,
        },
      );
      if (!affected) {
        throw new ConflictException('The appeal already has an answer');
      }
      if (accept) {
        await this.blocks.liftIn(manager, appeal.block.userId, adminId);
      }
    });
  }

  /** The appeals in a state. Pending ones, only of blocks still in force. */
  private appealsOf(status: TAppealStatus) {
    const builder = this.appealsRepo
      .createQueryBuilder('appeal')
      .innerJoinAndSelect('appeal.block', 'block')
      .where('appeal.status = :status', { status });
    if (status === TAppealStatus.PENDING) {
      builder.andWhere(
        '(block.blockedUntil IS NULL OR block.blockedUntil > now())',
      );
    }
    return builder;
  }

  private async findOneOrFail(userId: string): Promise<User> {
    // A soft-deleted user is not found
    const user = await this.usersRepo.findOneBy({ userId });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  private async toResponse(user: User): Promise<AdminUserDto> {
    const [response] = await this.toResponses([user]);
    return response;
  }

  private async toResponses(users: User[]): Promise<AdminUserDto[]> {
    if (users.length === 0) {
      return [];
    }
    const ids = users.map((user) => user.userId);
    const [blocks, removed] = await Promise.all([
      this.blocks.findActiveOf(ids),
      this.reportsRepo
        .createQueryBuilder('report')
        .select('report.author_id', 'userId')
        .addSelect(
          'COUNT(DISTINCT (report.target_type, report.target_id))',
          'total',
        )
        .where({ authorId: In(ids), status: TReportStatus.RESOLVED })
        .groupBy('report.author_id')
        .getRawMany<{ userId: string; total: string }>(),
    ]);
    const blockOf = new Map(blocks.map((block) => [block.userId, block]));
    const removedOf = new Map(
      removed.map(({ userId, total }) => [userId, Number(total)]),
    );
    return users.map((user) => {
      const block = blockOf.get(user.userId);
      return {
        userId: user.userId,
        nickname: user.nickname,
        preferredName: user.preferredName,
        email: user.email,
        role: user.role,
        restriction: block ? toRestriction(block) : null,
        removedContents: removedOf.get(user.userId) ?? 0,
      };
    });
  }
}
