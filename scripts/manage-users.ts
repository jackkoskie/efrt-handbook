import { createClient } from '@libsql/client';
import { and, DrizzleQueryError, eq, isNull, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { randomBytes, randomUUIDv7, type UUID } from 'node:crypto';
import {
	hashPassword,
	isUsername,
	normalizeUsername,
	suggestUsername
} from '../src/lib/server/credentials.ts';
import { users } from '../src/lib/server/db/schema.ts';

const usage = `Usage:
  pnpm user:manage create "Full Name" [username]
  pnpm user:manage enroll <existing-user-uuid> <username>
  pnpm user:manage reset <username>
  pnpm user:manage disable <username>`;

async function main(): Promise<void> {
	const [command, target, override, ...extra] = process.argv.slice(2);
	if (!target?.trim() || extra.length) throw new Error(usage);

	let candidate: string;
	switch (command) {
		case 'create':
			candidate = override ?? suggestUsername(target);
			break;
		case 'enroll':
			if (!override) throw new Error(usage);
			candidate = override;
			break;
		case 'reset':
		case 'disable':
			if (override !== undefined) throw new Error(usage);
			candidate = target;
			break;
		default:
			throw new Error(usage);
	}

	const username = normalizeUsername(candidate);
	if (!isUsername(username)) {
		throw new Error(
			'Supply a valid username (up to 64 letters, numbers, dots, underscores, or hyphens).'
		);
	}

	const { DATABASE_URL, DATABASE_AUTH_TOKEN } = process.env;
	if (!DATABASE_URL) throw new Error('DATABASE_URL is not set.');
	const client = createClient({ url: DATABASE_URL, authToken: DATABASE_AUTH_TOKEN });
	const db = drizzle(client);

	try {
		const password = command === 'disable' ? null : randomBytes(24).toString('base64url');
		const passwordHash = password === null ? null : await hashPassword(password);
		const sessionVersion = sql`${users.sessionVersion} + 1`;
		const account =
			command === 'create'
				? await db
						.insert(users)
						.values({ id: randomUUIDv7(), name: target.trim(), username, passwordHash })
						.onConflictDoNothing({ target: users.username })
						.returning({ id: users.id })
				: await db
						.update(users)
						.set({ username, passwordHash, sessionVersion })
						.where(
							command === 'enroll'
								? and(eq(users.id, target as UUID), isNull(users.username))
								: eq(users.username, username)
						)
						.returning({ id: users.id });

		if (!account.length) {
			if (command === 'create') throw new Error('Username is taken. Choose another username.');
			if (command === 'enroll') throw new Error('No unprovisioned user found with that ID.');
			throw new Error('Username not found.');
		}

		console.log(`Username: ${username}`);
		if (password === null) console.log('Account disabled.');
		else console.log(`Password: ${password}`);
	} finally {
		client.close();
	}
}

main().catch((error: unknown) => {
	const cause = error instanceof DrizzleQueryError ? error.cause : error;
	console.error(cause instanceof Error ? cause.message : 'Account management failed.');
	process.exitCode = 1;
});
