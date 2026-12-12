import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import type {
  EnvironmentVariables,
  GeocodingProviderName,
} from '../../config/env.validation';
import { GeocodingController } from './geocoding.controller';
import { GeocodingService } from './geocoding.service';
import { GEOCODING_THROTTLE } from './geocoding.throttle';
import {
  GEOCODING_PROVIDER,
  type GeocodingProvider,
} from './interfaces/geocoding-provider.interface';
import { IcgcGeocodingProvider } from './providers/icgc/icgc-geocoding.provider';

// Generic client name: nothing about the user or the project goes to the
// provider
const USER_AGENT = 'mobilicat-api';

/**
 * /geocoding: search, autocomplete and reverse search of addresses and
 * places. The provider is picked with GEOCODING_PROVIDER; adding one is a new
 * GeocodingProvider class and an entry in the factory below.
 */
@Module({
  imports: [
    HttpModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        baseURL: config.get('GEOCODING_URL', { infer: true }),
        timeout: config.get('GEOCODING_TIMEOUT_MS', { infer: true }),
        headers: { 'User-Agent': USER_AGENT },
      }),
    }),
    ThrottlerModule.forRoot(GEOCODING_THROTTLE),
  ],
  controllers: [GeocodingController],
  providers: [
    GeocodingService,
    IcgcGeocodingProvider,
    {
      provide: GEOCODING_PROVIDER,
      inject: [ConfigService, IcgcGeocodingProvider],
      useFactory: (
        config: ConfigService<EnvironmentVariables, true>,
        icgc: IcgcGeocodingProvider,
      ): GeocodingProvider => {
        const providers: Record<GeocodingProviderName, GeocodingProvider> = {
          icgc,
        };
        return providers[config.get('GEOCODING_PROVIDER', { infer: true })];
      },
    },
  ],
})
export class GeocodingModule {}
