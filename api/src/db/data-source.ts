// Used only by the TypeORM command line to write a new migration after the entities change:
//   npm run migration:generate --name=WhatChanged
import { DataSource } from 'typeorm';
import { ensureDataDirs } from '../config.js';
import { dbOptions } from './options.js';

ensureDataDirs();
export default new DataSource(dbOptions);
