import { AuthenticationModule } from '@nestjs/authentication';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { EnvironmentVariables } from '../../config/env.validation';
import { RefreshTokenFamily } from '../../database/entities/auth/refresh-token-family.entity';
import { RefreshToken } from '../../database/entities/auth/refresh-token.entity';
import { User } from '../../database/entities/user/user.entity';
import { JWT_AUDIENCE, JWT_ISSUER } from './auth.constants';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleIdTokenService } from './google-id-token.service';
import { JwtAuthProvider } from './providers/jwt-auth.provider';
import { PasswordService } from './password.service';
import { TypeOrmRefreshTokenStore } from './stores/typeorm-refresh-token.store';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, RefreshToken, RefreshTokenFamily]),
    // Global, so @Auth() works in every module. globalGuard off: routes are
    // public unless they use @Auth().
    AuthenticationModule.forRootAsync({
      globalGuard: false,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        accessToken: {
          key: config.get('JWT_ACCESS_SECRET', { infer: true }),
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
          ttl: config.get('JWT_ACCESS_EXPIRES_IN', { infer: true }),
        },
        refreshToken: {
          ttl: config.get('JWT_REFRESH_EXPIRES_IN', { infer: true }),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    GoogleIdTokenService,
    JwtAuthProvider,
    TypeOrmRefreshTokenStore,
  ],
})
export class AuthModule {}
