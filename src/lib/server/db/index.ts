import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from './schema';
import { DATABASE_URL, DATABASE_AUTH_TOKEN } from '$app/env/private';

let db: ReturnType<typeof drizzle<typeof schema>> | undefined;

export function getDb() {
	if (db) return db;
	if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
	if (!DATABASE_AUTH_TOKEN && !DATABASE_URL.startsWith('file:')) {
		throw new Error('DATABASE_AUTH_TOKEN is not set');
	}

	const client = createClient({ url: DATABASE_URL, authToken: DATABASE_AUTH_TOKEN });
	db = drizzle(client, { schema });
	return db;
}
