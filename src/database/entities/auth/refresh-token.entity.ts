import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { RefreshTokenFamily } from './refresh-token-family.entity';

// Single use: refreshing spends the token and saves its successor in the same
// family. Times come from @nestjs/authentication's clock, not the database's.
@Entity('refresh_tokens')
@Index('idx_refresh_tokens_family_id', ['familyId'])
export class RefreshToken {
  /** SHA-256 of the token (base64url). The token itself is never stored. */
  @PrimaryColumn('text')
  tokenHash: string;

  @Column('text')
  familyId: string;

  @ManyToOne(() => RefreshTokenFamily, (family) => family.tokens, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'family_id' })
  family: RefreshTokenFamily;

  /** Claims fixed at sign-in, copied to every token of the family. */
  @Column('jsonb', { nullable: true })
  claims: Record<string, unknown> | null;

  @Column('timestamptz')
  createdAt: Date;

  @Column('timestamptz')
  expiresAt: Date;

  /** Set when it is exchanged: presenting it again revokes the family. */
  @Column('timestamptz', { nullable: true })
  usedAt: Date | null;
}
