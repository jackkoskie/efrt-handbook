import { argon2id } from '@noble/hashes/argon2.js';
import { Buffer } from 'node:buffer';
import { randomBytes, timingSafeEqual } from 'node:crypto';

const hashOptions = { m: 19456, t: 2, p: 1, dkLen: 32 };
const hashPrefix = `$argon2id$v=19$m=${hashOptions.m},t=${hashOptions.t},p=${hashOptions.p}$`;
const encodedHash = /^([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/;
let dummyHash: Promise<string> | undefined;

async function hash(password: string | Uint8Array): Promise<string> {
	const salt = randomBytes(16);
	const digest = argon2id(password, salt, hashOptions);
	return `${hashPrefix}${salt.toString('base64').slice(0, -2)}$${Buffer.from(digest).toString('base64').slice(0, -1)}`;
}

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
	return hash(password);
}

export async function verifyPassword(
	passwordHash: string | null,
	password: string
): Promise<boolean> {
	// Do the same expensive check for unknown and disabled accounts.
	const candidate = passwordHash ?? (await (dummyHash ??= hash(randomBytes(32))));
	if (!candidate.startsWith(hashPrefix)) return false;
	const match = encodedHash.exec(candidate.slice(hashPrefix.length));
	if (!match) return false;
	const salt = Buffer.from(match[1], 'base64');
	const expected = Buffer.from(match[2], 'base64');
	const valid = timingSafeEqual(argon2id(password, salt, hashOptions), expected);
	return passwordHash !== null && valid;
}
