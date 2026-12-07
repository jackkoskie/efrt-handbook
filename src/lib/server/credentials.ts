import { hash, verify, type Options } from '@node-rs/argon2';
import { randomBytes } from 'node:crypto';

const hashOptions: Options = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
let dummyHash: Promise<string> | undefined;

export const maxPasswordLength = 256;

export function normalizeUsername(username: string): string {
	return username.trim().normalize('NFKC').toLowerCase().normalize('NFKC');
}

export function isUsername(username: string): boolean {
	return /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._-]{0,63}$/u.test(username);
}

export function suggestUsername(name: string): string {
	const parts = name.trim().split(/\s+/u);
	if (parts.length < 2) return '';
	const firstInitial = Array.from(parts[0])[0];
	return normalizeUsername(`${firstInitial}${parts.at(-1)}`).replace(/[^\p{L}\p{M}\p{N}._-]/gu, '');
}

export function hashPassword(password: string): Promise<string> {
	if (password.length < 15 || password.length > maxPasswordLength) {
		throw new Error(`Passwords must be between 15 and ${maxPasswordLength} characters.`);
	}
	return hashNewPassword(password);
}

export function hashNewPassword(password: string): Promise<string> {
	return hash(password, hashOptions);
}

export async function verifyPassword(
	passwordHash: string | null,
	password: string
): Promise<boolean> {
	// Do the same expensive check for unknown and disabled accounts.
	const candidate = passwordHash ?? (await (dummyHash ??= hash(randomBytes(32), hashOptions)));
	const valid = await verify(candidate, password);
	return passwordHash !== null && valid;
}
