import { eq } from 'drizzle-orm';
import { handbookIcon } from '#lib/handbook-icons.js';
import type { ImageMetadata } from '#lib/handbook-image.js';
import type { HandbookLocation, IndexedEntry } from '#lib/handbook.js';
import { renderHandbookMarkdown } from '#lib/handbook-markdown.js';
import { getDb } from './db/index.js';
import { handbookSettings } from './db/schema.js';
import { buildHandbookTree, readHandbook, type StoredHandbookEntry } from './handbook-tree.js';

const cacheDuration = 60_000;
let cached: { expiresAt: number; index: Awaited<ReturnType<typeof loadIndex>> } | undefined;

async function loadIndex() {
	const snapshot = await readHandbook(getDb());
	const tree = buildHandbookTree(snapshot);
	const entriesByPath = new Map<string, IndexedEntry>();
	const childrenByPath = new Map<string, IndexedEntry[]>();
	const redirects = new Map<string, string>();
	const pageContent = new Map<string, string | null>();
	const pageHtml = new Map<string, string | null>();
	const pageImages = new Map<string, ImageMetadata>();
	const imagesByKey = new Map<string, ImageMetadata>();

	function listChildren(parentId: StoredHandbookEntry['parentId'], parents: HandbookLocation[]) {
		const indexed = new Map<StoredHandbookEntry['id'], IndexedEntry>();
		for (const row of tree.list(parentId, 'asc').filter(tree.isPublic)) {
			const { id, kind, title, icon } = row;
			const path = tree.byId.get(id)!.path;
			const entry: IndexedEntry = {
				kind,
				title,
				icon: handbookIcon(icon),
				path,
				parents
			};
			entriesByPath.set(path, entry);
			indexed.set(id, entry);

			if (kind === 'Folder') {
				childrenByPath.set(path, listChildren(id, [...parents, { title, path }]));
			} else {
				pageContent.set(path, row.content);
				if (row.image) {
					pageImages.set(path, row.image);
					imagesByKey.set(row.image.key, row.image);
				}
			}
		}
		return tree.list(parentId).flatMap(({ id }) => {
			const entry = indexed.get(id);
			return entry ? [entry] : [];
		});
	}

	const rootEntries = listChildren(null, []);
	for (const [alias, id] of snapshot.aliases) {
		const path = tree.byId.get(id)?.path;
		if (path && path !== alias && entriesByPath.has(path)) redirects.set(alias, path);
	}

	return {
		revision: snapshot.settings.revision,
		rootEntries,
		searchIndex: [...entriesByPath.values()],
		entriesByPath,
		childrenByPath,
		redirects,
		pageImages,
		imagesByKey,
		getPageHtml(this: void, path: string) {
			if (!pageContent.has(path)) return undefined;
			if (!pageHtml.has(path)) {
				const content = pageContent.get(path);
				pageHtml.set(path, content?.trim() ? renderHandbookMarkdown(content) : null);
			}
			return pageHtml.get(path);
		}
	};
}

export async function getHandbookIndex() {
	const [settings] = await getDb()
		.select({ revision: handbookSettings.revision })
		.from(handbookSettings)
		.where(eq(handbookSettings.id, 1));
	const revision = settings?.revision ?? 0;
	if (cached?.index.revision === revision && cached.expiresAt > Date.now()) return cached.index;

	const index = await loadIndex();
	if (!cached || cached.index.revision <= index.revision) {
		cached = { index, expiresAt: Date.now() + cacheDuration };
	}
	return cached.index;
}
