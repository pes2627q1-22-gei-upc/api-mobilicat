import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { DataSource } from 'typeorm';

const POSTGIS_CHECK_TIMEOUT_MS = 3000;

/**
 * Reports `up` only if the PostGIS extension is installed and its library
 * loads: `postgis_lib_version()` does not exist without the extension.
 */
@Injectable()
export class PostgisHealthIndicator {
  constructor(
    private readonly dataSource: DataSource,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  isHealthy<const Key extends string>(key: Key) {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const rows: { version: string }[] = await this.dataSource.query(
          'SELECT postgis_lib_version() AS version',
        );
        return { version: rows[0].version };
      })
      .withTimeout(POSTGIS_CHECK_TIMEOUT_MS);
  }
}
