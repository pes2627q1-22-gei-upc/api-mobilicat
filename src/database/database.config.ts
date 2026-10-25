import { extname, join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import type { EnvironmentVariables } from '../config/env.validation';
import { SnakeNamingStrategy } from './snake-naming.strategy';

export type DatabaseEnv = Pick<
  EnvironmentVariables,
  | 'DATABASE_HOST'
  | 'DATABASE_PORT'
  | 'DATABASE_USER'
  | 'DATABASE_PASSWORD'
  | 'DATABASE_NAME'
  | 'DATABASE_RUN_MIGRATIONS'
>;

// `.ts` when running from sources (ts-node, Jest) and `.js` once compiled to
// dist. Matching only the current extension avoids loading the `.d.ts` files
// that the build emits next to the compiled migrations.
const ext = extname(__filename);

export function buildDataSourceOptions(env: DatabaseEnv): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.DATABASE_HOST,
    port: env.DATABASE_PORT,
    username: env.DATABASE_USER,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME,
    entities: [join(__dirname, '..', '**', `*.entity${ext}`)],
    migrations: [join(__dirname, 'migrations', `*${ext}`)],
    migrationsRun: env.DATABASE_RUN_MIGRATIONS,
    synchronize: false,
    namingStrategy: new SnakeNamingStrategy(),
    // Generated uuid columns default to gen_random_uuid(), built into
    // PostgreSQL 13+, so no extension is needed. TypeORM would otherwise
    // create extensions on connect; only migrations do it (EnablePostgis).
    uuidExtension: 'pgcrypto',
    installExtensions: false,
  };
}
