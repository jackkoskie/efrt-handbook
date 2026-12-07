import { createHash, type UUID } from 'node:crypto';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { searchIndex } from './handbook-fixture.ts';
import { folders, pages, users } from '../src/lib/server/db/schema.ts';

const pageContent: Record<string, string> = {
	'reference-index': `:::note[Demo content]
This fictional index is for previewing the handbook layout. It contains no clinical guidance.
:::

## In this section

- **Quick Reference** — a sample folder for short cards.
- **Reference Index** — this example page.

> Sample entries are here to demonstrate headings, lists, and callouts.`,
	'reference-card': `:::tip[Layout preview]
This fictional card demonstrates how short reference pages can be formatted.
:::

## At a glance

| Label | Example |
| --- | --- |
| Card ID | DEMO-01 |
| Category | Layout sample |
| Status | Draft |`,
	'team-directory': `:::note[Fictional directory]
These are placeholder roles, not real contacts or assignments.
:::

## Example roles

| Role | Display name |
| --- | --- |
| Demo coordinator | Avery Example |
| Demo note taker | Jordan Sample |
| Demo reviewer | Casey Placeholder |`,
	inventory: `:::note[Sample inventory]
The quantities below are made up for this demo.
:::

## Demo tote

| Item | Quantity |
| --- | ---: |
| Blank name tags | 12 |
| Dry-erase markers | 4 |
| Clipboards | 3 |`,
	'event-brief': `:::important[Fictional event]
The Campus Lantern Fair is an example event for previewing the handbook.
:::

## Demo agenda

1. **16:00** — Set up the display table.
2. **17:00** — Open the mock information booth.
3. **19:00** — Pack up the signs and display materials.`,
	'training-schedule': `:::tip[Sample schedule]
These are fictional handbook practice sessions.
:::

## Example sessions

- **Tuesday:** Tour the demo handbook.
- **Thursday:** Practice writing a callout and a table.
- **Saturday:** Review draft pages with a partner.`
};

// Stable IDs let reruns fill in missing fixture rows without overwriting edits.
function seedId(key: string): UUID {
	const hex = createHash('sha256').update(`efrt-handbook-fixture:${key}`).digest('hex');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function main() {
	const { DATABASE_URL, DATABASE_AUTH_TOKEN } = process.env;
	if (!DATABASE_URL) throw new Error('DATABASE_URL is not set.');

	const authorId = seedId('author');
	const createdAt = new Date();
	const client = createClient({ url: DATABASE_URL, authToken: DATABASE_AUTH_TOKEN });
	const db = drizzle(client);

	try {
		const entries = searchIndex.map(({ entry, path, parents }) => {
			const parentPath = parents.at(-1)?.path;
			const folderId = parentPath ? seedId(`folder:${parentPath}`) : null;
			if (entry.kind === 'Folder') {
				return db
					.insert(folders)
					.values({
						id: seedId(`folder:${path}`),
						name: entry.title,
						parentId: folderId,
						icon: entry.icon
					})
					.onConflictDoNothing({ target: folders.id });
			}

			const content = pageContent[entry.slug];
			if (!folderId || !content) throw new Error(`Incomplete page fixture: ${path}`);
			return db
				.insert(pages)
				.values({
					id: seedId(`page:${path}`),
					folderId,
					title: entry.title,
					content,
					icon: entry.icon,
					createdAt,
					lastModifiedBy: authorId
				})
				.onConflictDoNothing({ target: pages.id });
		});

		await db.batch([
			db
				.insert(users)
				.values({ id: authorId, name: 'Handbook Demo' })
				.onConflictDoNothing({ target: users.id }),
			...entries
		]);
		console.log(`Handbook seed complete (${entries.length} folders and pages).`);
	} finally {
		client.close();
	}
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : 'Handbook seed failed.');
	process.exitCode = 1;
});
