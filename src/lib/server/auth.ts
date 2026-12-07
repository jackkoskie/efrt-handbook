import { dev } from '$app/env';
import { AUTH_SESSION_SECRET } from '$app/env/private';
import type { RequestEvent } from '@sveltejs/kit';
import { and, eq, isNotNull, lt, lte, sql } from 'drizzle-orm';
import { getIronSession, type CookieStore } from 'iron-session';
import { createHmac, type UUID } from 'node:crypto';
import { hashNewPassword, isUsername, normalizeUsername, verifyPassword } from './credentials.js';
import { getDb } from './db/index.js';
import { signInLimits, users } from './db/schema.js';

type Session = { userId?: UUID; version?: number };
export type AuthUser = { id: UUID; name: string };

function sessionSecret(): string {
	if (!AUTH_SESSION_SECRET || AUTH_SESSION_SECRET.length < 32) {
		throw new Error('AUTH_SESSION_SECRET must be at least 32 characters.');
	}
	return AUTH_SESSION_SECRET;
}

function sessionCookie(event: RequestEvent) {
	return !dev || event.url.protocol === 'https:' ? '__Host-efrt-session' : 'efrt-session';
}

function getSession(event: RequestEvent) {
	const secure = !dev || event.url.protocol === 'https:';
	const store: CookieStore = {
		get(name) {
			const value = event.cookies.get(name);
			if (value !== undefined) return { name, value };
		},
		set(name, value, { expires, ...options }) {
			event.cookies.set(name, value, {
				...options,
				expires: typeof expires === 'number' ? new Date(expires) : expires,
				path: '/'
			});
		}
	};

	return getIronSession<Session>(store, {
		cookieName: sessionCookie(event),
		password: sessionSecret(),
		ttl: 60 * 60 * 12,
		cookieOptions: { httpOnly: true, secure, sameSite: 'lax', path: '/' }
	});
}

export async function getAuthUser(event: RequestEvent): Promise<AuthUser | null> {
	if (!event.cookies.get(sessionCookie(event))) return null;
	const session = await getSession(event);
	if (!session.userId || session.version === undefined) return null;

	const [user] = await getDb()
		.select({ id: users.id, name: users.name })
		.from(users)
		.where(
			and(
				eq(users.id, session.userId),
				eq(users.sessionVersion, session.version),
				isNotNull(users.passwordHash)
			)
		);
	return user ?? null;
}

export async function allowSignIn(address: string): Promise<boolean> {
	const now = Date.now();
	const key = createHmac('sha256', sessionSecret()).update(`sign-in:${address}`).digest('hex');
	const db = getDb();

	await db.delete(signInLimits).where(lte(signInLimits.expiresAt, now));
	const [limit] = await db
		.insert(signInLimits)
		.values({ key, attempts: 1, expiresAt: now + 5 * 60_000 })
		.onConflictDoUpdate({
			target: signInLimits.key,
			set: { attempts: sql`${signInLimits.attempts} + 1` },
			setWhere: lt(signInLimits.attempts, 30)
		})
		.returning({ key: signInLimits.key });
	return limit !== undefined;
}

export async function signIn(
	event: RequestEvent,
	username: string,
	password: string
): Promise<boolean> {
	username = normalizeUsername(username);
	if (!isUsername(username) || !password) return false;

	const [user] = await getDb()
		.select({ id: users.id, passwordHash: users.passwordHash, version: users.sessionVersion })
		.from(users)
		.where(eq(users.username, username));
	const valid = await verifyPassword(user?.passwordHash ?? null, password);
	if (!user || !valid) return false;

	const session = await getSession(event);
	session.userId = user.id;
	session.version = user.version;
	await session.save();
	return true;
}

export async function changePassword(event: RequestEvent, password: string): Promise<boolean> {
	const session = await getSession(event);
	if (!session.userId || session.version === undefined) return false;

	const passwordHash = await hashNewPassword(password);
	const [updated] = await getDb()
		.update(users)
		.set({ passwordHash, sessionVersion: sql`${users.sessionVersion} + 1` })
		.where(
			and(
				eq(users.id, session.userId),
				eq(users.sessionVersion, session.version),
				isNotNull(users.passwordHash)
			)
		)
		.returning({ id: users.id });
	if (!updated) return false;

	session.destroy();
	return true;
}

export async function signOut(event: RequestEvent): Promise<void> {
	if (!event.cookies.get(sessionCookie(event))) return;
	const session = await getSession(event);
	session.destroy();
}
