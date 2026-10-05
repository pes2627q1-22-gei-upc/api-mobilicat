import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env.validation';
import { buildDataSourceOptions } from './database.config';

// DataSource used by the TypeORM CLI (migrations). The app itself builds its
// connection through DatabaseModule, using the same options.
// Variables already set in the environment take precedence over `.env`.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default new DataSource(buildDataSourceOptions(validateEnv(process.env)));
