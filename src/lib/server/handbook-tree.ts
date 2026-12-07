import type { UUID } from 'node:crypto';
import type { HandbookSortMode } from '#lib/handbook.js';
import type { getDb } from './db/index.js';
import { folders, handbookAliases, handbookSettings, pages } from './db/schema.js';

export type HandbookDatabase = ReturnType<typeof getDb>;
export type HandbookTransaction = Parameters<Parameters<HandbookDatabase['transaction']>[0]>[0];

const reservedRootPaths = new Set([
	'login',
	'change-password',
	'privacy-policy',
	'editor',
	'handbook-images',
	'offline-handbook'
]);

export function slugify(title: string) {
	return title
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replaceAll('&', ' and ')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

export async function readHandbook(tx: HandbookDatabase | HandbookTransaction) {
	if ('batch' in tx) {
		return unpack(
			...(await tx.batch([
				tx.select().from(folders),
				tx.select().from(pages),
				tx.select().from(handbookSettings),
				tx.select().from(handbookAliases)
			]))
		);
	}
	return unpack(
		await tx.select().from(folders),
		await tx.select().from(pages),
		await tx.select().from(handbookSettings),
		await tx.select().from(handbookAliases)
	);
}

function unpack(
	folderRows: (typeof folders.$inferSelect)[],
	pageRows: (typeof pages.$inferSelect)[],
	settingsRows: (typeof handbookSettings.$inferSelect)[],
	aliases: (typeof handbookAliases.$inferSelect)[]
) {
	return {
		entries: [
			...folderRows.map(({ name, ...row }) => ({ ...row, title: name, kind: 'Folder' as const })),
			...pageRows.map(({ folderId, ...row }) => ({
				...row,
				parentId: folderId,
				kind: 'Page' as const
			}))
		],
		settings: settingsRows.find(({ id }) => id === 1) ?? {
			id: 1,
			revision: 0,
			sortMode: 'asc' as const
		},
		aliases: new Map(aliases.map(({ path, entryId }) => [path, entryId]))
	};
}

export type HandbookSnapshot = Awaited<ReturnType<typeof readHandbook>>;
export type StoredHandbookEntry = HandbookSnapshot['entries'][number];

const titleCollator = new Intl.Collator('en', { sensitivity: 'base' });
const sqliteOrder = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

export function buildHandbookTree({ entries, aliases, settings }: HandbookSnapshot) {
	const children = Map.groupBy(entries, (entry) => entry.parentId);
	const byId = new Map<UUID, { path: string; hiddenByParent: boolean }>();
	const byPath = new Map<string, StoredHandbookEntry>();

	function visit(parentId: UUID | null, parentPath: string, hiddenByParent: boolean) {
		const siblings = children.get(parentId) ?? [];
		const bySlug = Map.groupBy(siblings, (entry) => slugify(entry.title));

		for (const entry of siblings) {
			const { id, title, hidden, kind } = entry;
			const slug = slugify(title);
			const prefix = parentPath ? `${parentPath}/` : '';
			const owner = aliases.get(prefix + slug);
			const useSlug =
				slug &&
				bySlug.get(slug)?.length === 1 &&
				(parentPath || !reservedRootPaths.has(slug)) &&
				(!owner || owner === id);
			const path = prefix + (useSlug ? slug : `${slug || 'entry'}--${id}`);
			byId.set(id, { path, hiddenByParent });
			byPath.set(path, entry);
			if (kind === 'Folder') visit(id, path, hiddenByParent || hidden);
		}
	}

	visit(null, '', false);

	function list(parentId: UUID | null, mode?: HandbookSortMode) {
		const parent = parentId && entries.find((entry) => entry.id === parentId);
		const sortMode =
			mode ?? (parent && parent.kind === 'Folder' ? parent.sortMode : settings.sortMode);
		return (children.get(parentId) ?? []).toSorted((a, b) => {
			const legacyOrder = () =>
				Number(a.kind === 'Page') - Number(b.kind === 'Page') ||
				sqliteOrder(a.title, b.title) ||
				sqliteOrder(a.id, b.id);
			// Keep the existing folder-first, SQLite title order as the default and for search.
			if (sortMode === 'asc') return legacyOrder();
			if (sortMode === 'desc') {
				return (
					Number(a.kind === 'Page') - Number(b.kind === 'Page') ||
					-sqliteOrder(a.title, b.title) ||
					sqliteOrder(a.id, b.id)
				);
			}
			return (
				(a.position ?? Infinity) - (b.position ?? Infinity) ||
				titleCollator.compare(a.title, b.title) ||
				legacyOrder()
			);
		});
	}

	function isPublic(entry: StoredHandbookEntry) {
		const location = byId.get(entry.id);
		return location !== undefined && !entry.hidden && !location.hiddenByParent;
	}

	return { byId, byPath, list, isPublic };
}
