import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Not, Repository } from 'typeorm';
import { RefreshTokenFamily } from '../../../database/entities/auth/refresh-token-family.entity';
import { RefreshToken } from '../../../database/entities/auth/refresh-token.entity';

/**
 * Refresh tokens of @nestjs/authentication in PostgreSQL. Without a store the
 * module keeps them in memory: every session is lost on restart, and in
 * production it refuses to start.
 */
@Injectable()
export class TypeOrmRefreshTokenStore implements RefreshTokenStore {
  constructor(
    @InjectRepository(RefreshToken)
    private readonly tokensRepo: Repository<RefreshToken>,
    @InjectRepository(RefreshTokenFamily)
    private readonly familiesRepo: Repository<RefreshTokenFamily>,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const token = await this.tokensRepo.findOne({
      where: { tokenHash: id },
      relations: { family: true },
    });
    if (!token) {
      return undefined;
    }
    const { family } = token;
    return {
      id: token.tokenHash,
      familyId: token.familyId,
      userId: family.userId,
      createdAt: token.createdAt,
      expiresAt: token.expiresAt,
      familyExpiresAt: family.expiresAt,
      // Optional fields are left out, never null
      ...(token.usedAt && { usedAt: token.usedAt }),
      ...(token.claims && { claims: token.claims }),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.familiesRepo.manager.transaction(async (manager) => {
      // Families past their absolute expiry are of no use: dropped, with their
      // tokens, so the tables stay bounded.
      await manager.delete(RefreshTokenFamily, {
        expiresAt: LessThanOrEqual(record.createdAt),
      });
      // The first token of a sign-in starts its family; rotations join it,
      // and a revoked family stays revoked.
      await manager
        .createQueryBuilder()
        .insert()
        .into(RefreshTokenFamily)
        .values({
          familyId: record.familyId,
          userId: record.userId,
          expiresAt: record.familyExpiresAt,
        })
        .orIgnore()
        .execute();
      await manager.insert(RefreshToken, {
        tokenHash: record.id,
        familyId: record.familyId,
        // The insert typing refuses unknown values, which jsonb stores as is
        claims: (record.claims ?? null) as object | null,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        usedAt: record.usedAt ?? null,
      });
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    // One conditional write: of concurrent calls, only one finds it unused
    const { affected } = await this.tokensRepo.update(
      { tokenHash: id, usedAt: IsNull() },
      { usedAt: at },
    );
    return affected === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.familiesRepo.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    return this.familiesRepo.existsBy({ familyId, revokedAt: Not(IsNull()) });
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.familiesRepo.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }
}
