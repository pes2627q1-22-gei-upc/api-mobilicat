import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../database/entities/user/user.entity';

/**
 * Authenticates `Authorization: Bearer <access token>`: verifies the JWT with
 * the module's `accessToken` options and loads its user. A deleted user is
 * not found (soft delete), which makes their tokens invalid.
 */
@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<User> {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): Promise<User | null> | null {
    return sub ? this.usersRepo.findOneBy({ userId: sub }) : null;
  }
}
