import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { HandlersHealthIndicator } from './handlers.health';
import { PostgisHealthIndicator } from './postgis.health';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: TypeOrmHealthIndicator,
    private readonly postgis: PostgisHealthIndicator,
    private readonly handlers: HandlersHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  @ApiOperation({
    summary: 'Health check',
    description:
      'Checks the PostgreSQL connection and the PostGIS extension. ' +
      'Returns 200 when everything is up and 503 otherwise.',
  })
  check() {
    return this.health.check([
      () => this.database.pingCheck('database'),
      () => this.postgis.isHealthy('postgis'),
    ]);
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({
    summary: 'Readiness check',
    description:
      'The checks of /health plus the data handlers. Returns 503 while any ' +
      'handler is stale or unavailable.',
  })
  ready() {
    return this.health.check([
      () => this.database.pingCheck('database'),
      () => this.postgis.isHealthy('postgis'),
      () => this.handlers.isHealthy('handlers'),
    ]);
  }
}
