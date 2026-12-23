import { randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

/** Folder that holds everything worth keeping: the database, photos, backups. Map it to a volume. */
export const DATA_DIR = resolve(process.env.DATA_DIR ?? './data');
export const UPLOAD_DIR = join(DATA_DIR, 'uploads');
export const BACKUP_DIR = join(DATA_DIR, 'backups');
export const DB_FILE = join(DATA_DIR, 'load.db');
/** The built Angular app. */
export const WEB_DIR = resolve(
  process.env.WEB_DIR ?? join(import.meta.dirname, '..', 'public'),
);

export function ensureDataDirs(): void {
  for (const dir of [DATA_DIR, UPLOAD_DIR, BACKUP_DIR])
    mkdirSync(dir, { recursive: true });
}

let cachedSecret: string | undefined;

/** The key that signs logins. Made once and kept in the data folder so logins survive restarts. */
export function jwtSecret(): string {
  if (cachedSecret) return cachedSecret;
  if (process.env.JWT_SECRET) return (cachedSecret = process.env.JWT_SECRET);
  ensureDataDirs();
  const file = join(DATA_DIR, 'jwt-secret');
  if (!existsSync(file))
    writeFileSync(file, randomBytes(48).toString('hex'), { mode: 0o600 });
  return (cachedSecret = readFileSync(file, 'utf8').trim());
}

const BACKUP_NAME = /^load-\d{4}-\d{2}-\d{2}\.db$/;

/** Where today's backup goes, or null when it has already been taken. Also clears out all but the newest 14. */
function backupTarget(): string | null {
  ensureDataDirs();
  const old = readdirSync(BACKUP_DIR)
    .filter((f) => BACKUP_NAME.test(f))
    .sort()
    .reverse()
    .slice(14);
  for (const f of old) unlinkSync(join(BACKUP_DIR, f));
  const today = new Date().toISOString().slice(0, 10);
  const target = join(BACKUP_DIR, `load-${today}.db`);
  return existsSync(target) ? null : target;
}

/** One copy of the database per day, taken at startup before anything touches it. */
export function backupDatabase(): void {
  if (!existsSync(DB_FILE)) return;
  const target = backupTarget();
  if (target) copyFileSync(DB_FILE, target);
}

/**
 * The same daily copy for a server that stays up for weeks. The database is open, so SQLite writes
 * the copy itself (a consistent snapshot) instead of the file being copied from under it.
 */
export async function backupOpenDatabase(
  query: (sql: string, params: unknown[]) => Promise<unknown>,
): Promise<void> {
  const target = backupTarget();
  if (target) await query('VACUUM INTO ?', [target]);
}
