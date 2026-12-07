import { randomUUIDv7, type UUID } from 'node:crypto';
import { getDb } from '#lib/server/db/index.js';
import { users } from '#lib/server/db/schema.js';
import { hashPassword, isUsername, normalizeUsername } from '#lib/server/credentials.js';

export class User {
	private id: UUID;
	private name: string;
	private username: string;

	private constructor(name: string, username: string) {
		this.id = randomUUIDv7();
		this.name = name;
		this.username = username;
	}

	public static async create(name: string, username: string, password: string): Promise<User> {
		username = normalizeUsername(username);
		if (!name.trim() || !isUsername(username))
			throw new Error('A name and valid username are required.');

		const user = new User(name.trim(), username);
		await getDb()
			.insert(users)
			.values({
				id: user.id,
				name: user.name,
				username: user.username,
				passwordHash: await hashPassword(password)
			});
		return user;
	}
}
