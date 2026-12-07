import { expect, test } from 'vitest';
import { hashNewPassword, verifyPassword } from './credentials.js';

test('verifies passwords hashed by the previous native Argon2 implementation', async () => {
	const hash =
		'$argon2id$v=19$m=19456,t=2,p=1$dByIxlXIbbVjf+z4bhEDHg$UXmmXssKWy9+JowCyknuPSH0MKBwHz3McpEWQK3NLhg';

	expect(await verifyPassword(hash, 'local compatibility test')).toBe(true);
	expect(await verifyPassword(hash, 'wrong password')).toBe(false);
});

test('verifies newly generated hashes and rejects unknown accounts', async () => {
	const password = 'example test password';
	const hash = await hashNewPassword(password);

	expect(await verifyPassword(hash, password)).toBe(true);
	expect(await verifyPassword(null, password)).toBe(false);
});
