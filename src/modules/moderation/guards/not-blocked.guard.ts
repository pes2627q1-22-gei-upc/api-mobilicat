import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { User } from '../../../database/entities/user/user.entity';
import { BlocksService } from '../blocks.service';

/** Keeps blocked accounts out, after the guard of @Auth(). */
@Injectable()
export class NotBlockedGuard implements CanActivate {
  constructor(private readonly blocks: BlocksService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context.switchToHttp().getRequest<{ user: User }>();
    await this.blocks.assertNotBlocked(user.userId);
    return true;
  }
}
