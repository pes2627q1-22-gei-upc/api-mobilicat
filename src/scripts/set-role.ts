import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env.validation';
import { buildDataSourceOptions } from '../database/database.config';
import { TRole } from '../database/enums';
import { setUserRole } from './set-user-role';

const USAGE = 'Usage: npm run user:role -- <nickname or email> <ADMIN|USER>';

/**
 * Changes the role of an account that already exists. There is no endpoint
 * for it on purpose: whoever can run this already has access to the server.
 */
async function main([identifier, roleName]: string[]): Promise<void> {
  const role = Object.values(TRole).find(
    (value) => value === roleName?.toUpperCase(),
  );
  if (!identifier || !role) {
    throw new Error(USAGE);
  }
  // As in data-source.ts: the environment takes precedence over `.env`
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const db = new DataSource(
    buildDataSourceOptions({
      ...validateEnv(process.env),
      // Only the API runs the migrations
      DATABASE_RUN_MIGRATIONS: false,
    }),
  );
  await db.initialize();
  try {
    const user = await setUserRole(db, identifier, role);
    console.log(`${user.nickname} <${user.email}> is now ${role}`);
  } finally {
    await db.destroy();
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
