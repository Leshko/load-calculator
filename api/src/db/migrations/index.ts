import type { MigrationInterface } from 'typeorm';
import { Init1798049075383 } from './0001-init.js';

/** Every database change, oldest first. Add new ones to the end; never edit one that has shipped. */
export const MIGRATIONS: (new () => MigrationInterface)[] = [Init1798049075383];
