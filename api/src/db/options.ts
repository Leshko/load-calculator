import type { DataSourceOptions } from 'typeorm';
import { DB_FILE } from '../config.js';
import { ENTITIES } from './entities.js';
import { MIGRATIONS } from './migrations/index.js';

/**
 * The database is one SQLite file in the data folder.
 * Its tables are created and changed only by the numbered migrations, which run at startup.
 */
export const dbOptions: DataSourceOptions = {
  type: 'better-sqlite3',
  database: DB_FILE,
  entities: ENTITIES,
  migrations: MIGRATIONS,
  migrationsRun: true,
  synchronize: false,
  enableWAL: true,
};
