import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HandlersModule } from '../handlers/handlers.module';
import { HandlersHealthIndicator } from './handlers.health';
import { HealthController } from './health.controller';
import { PostgisHealthIndicator } from './postgis.health';

@Module({
  imports: [TerminusModule, HandlersModule],
  controllers: [HealthController],
  providers: [PostgisHealthIndicator, HandlersHealthIndicator],
})
export class HealthModule {}
