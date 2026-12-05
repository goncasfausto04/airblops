/**
 * Pick the account store: PostgreSQL when DATABASE_URL is set (Render +
 * Supabase), otherwise a JSON file for local development.
 */
import { createLocalStore } from './local.js';
import { createPostgresStore } from './postgres.js';

export function createStore(config) {
  if (config.databaseUrl) return createPostgresStore(config.databaseUrl, { caCert: config.databaseCaCert });
  return createLocalStore(config.accountsFile);
}
