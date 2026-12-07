import { randomUUID, type UUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { handbookIcon } from '#lib/handbook-icons.js';
import { getHandbookMarkdownLinks } from '#lib/handbook-markdown.js';
import type { HandbookSortMode } from '#lib/handbook.js';
import type { ImageMetadata } from '#lib/handbook-image.js';
import { getDb } from './db/index.js';
import { folders, handbookAliases, handbookSettings, pages } from './db/schema.js';
import {
	buildHandbookTree,
	readHandbook,
	type HandbookTransaction,
	type StoredHandbookEntry
} from './handbook-tree.js';

type EntryFields = {
	title: string;
	parentId: UUID | null;
	hidden: boolean;
	content: string | null;
	icon?: string | null;
	image?: Pick<ImageMetadata, 'alt' | 'description'> & {
		replacement?: Omit<ImageMetadata, 'alt' | 'description'>;
	};
};
type Change =
	| { action: 'create'; kind: StoredHandbookEntry['kind']; fields: EntryFields }
	| { action: 'save'; id: UUID; fields: EntryFields }
	| { action: 'delete'; id: UUID }
	| { action: 'sort'; id: UUID | null; mode: HandbookSortMode; order: UUID[] };

export class HandbookEditError extends Error {
	constructor(
		message: string,
		readonly status: 400 | 404 | 409 | 413 | 503 = 400,
		readonly needsConfirmation = false
	) {
		super(message);
	}
}

export async function loadEditor(id: UUID | null) {
	const snapshot = await readHandbook(getDb());
	const tree = buildHandbookTree(snapshot);
	const entry = id ? snapshot.entries.find((row) => row.id === id) : null;
	if (id && !entry) return null;

	const folderChoices: { id: UUID; label: string; hidden: boolean }[] = [];
	function addFolderChoices(parentId: UUID | null, prefix: string) {
		for (const row of tree.list(parentId, 'asc')) {
			if (row.kind !== 'Folder' || row.id === id) continue;
			const label = prefix + row.title;
			folderChoices.push({ id: row.id, label, hidden: !tree.isPublic(row) });
			addFolderChoices(row.id, `${label} / `);
		}
	}
	addFolderChoices(null, '');

	const describe = (row: StoredHandbookEntry) => ({
		id: row.id,
		kind: row.kind,
		title: row.title,
		hidden: row.hidden,
		hiddenByParent: tree.byId.get(row.id)?.hiddenByParent ?? false
	});
	const isFolder = entry?.kind !== 'Page';
	const sortMode = entry?.kind === 'Folder' ? entry.sortMode : snapshot.settings.sortMode;
	const children = isFolder ? tree.list(id) : [];
	const custom = isFolder ? tree.list(id, 'custom') : [];
	return {
		revision: snapshot.settings.revision,
		entry: entry
			? {
					...describe(entry),
					parentId: entry.parentId,
					icon: entry.icon,
					iconPreview: handbookIcon(entry.icon),
					content: entry.kind === 'Page' ? entry.content : null,
					image: entry.kind === 'Page' ? entry.image : null
				}
			: null,
		children: children.map(describe),
		alphabetical: isFolder
			? {
					asc: tree.list(id, 'asc').map(({ id }) => id),
					desc: tree.list(id, 'desc').map(({ id }) => id)
				}
			: { asc: [], desc: [] },
		customOrder: custom.some(({ position }) => position !== null)
			? custom.map(({ id }) => id)
			: null,
		sortMode,
		folderChoices
	};
}

function linkTarget(
	tree: ReturnType<typeof buildHandbookTree>,
	aliases: Map<string, UUID>,
	path: string
) {
	const canonical = tree.byPath.get(path);
	if (canonical) return canonical.id;
	const id = aliases.get(path);
	return id && tree.byId.has(id) ? id : undefined;
}

function relativeLinks(content: string, path: string) {
	return getHandbookMarkdownLinks(content).flatMap((href) => {
		if (!href || /^(?:[a-z][a-z\d+.-]*:|\/|#|\?)/i.test(href)) return [];
		return [new URL(href, `https://handbook.invalid/${path}`).pathname.slice(1)];
	});
}

function checkRelativeLinks(
	before: ReturnType<typeof buildHandbookTree>,
	after: ReturnType<typeof buildHandbookTree>,
	entries: StoredHandbookEntry[],
	aliases: Map<string, UUID>
) {
	for (const row of entries) {
		if (row.kind !== 'Page' || !row.content) continue;
		const oldPath = before.byId.get(row.id)?.path;
		const newPath = after.byId.get(row.id)?.path;
		if (!oldPath || !newPath || oldPath === newPath) continue;
		const oldLinks = relativeLinks(row.content, oldPath);
		const newLinks = relativeLinks(row.content, newPath);
		for (const [index, oldLink] of oldLinks.entries()) {
			const target = linkTarget(before, aliases, oldLink);
			if (target && linkTarget(after, aliases, newLinks[index]) !== target) {
				throw new HandbookEditError(
					`Moving or renaming this entry would break a relative link in “${row.title}”. Update that link to a root-relative handbook URL first.`
				);
			}
		}
	}
}

async function writePosition(tx: HandbookTransaction, row: StoredHandbookEntry, position: number) {
	const table = row.kind === 'Folder' ? folders : pages;
	await tx.update(table).set({ position }).where(eq(table.id, row.id));
}

export async function changeHandbook(
	change: Change,
	revision: number,
	userId: UUID,
	confirmed: boolean
) {
	return getDb().transaction(async (tx) => {
		const snapshot = await readHandbook(tx);
		if (snapshot.settings.revision !== revision) {
			throw new HandbookEditError(
				'The handbook changed since you opened this editor. Open the latest version in another tab before retrying.',
				409
			);
		}
		const { entries, aliases } = snapshot;
		const before = buildHandbookTree(snapshot);
		const byId = new Map(entries.map((row) => [row.id, row]));
		const current = 'id' in change && change.id ? byId.get(change.id) : undefined;
		if ('id' in change && change.id && !current) {
			throw new HandbookEditError('Entry not found.', 404);
		}
		let destination = current?.id ?? null;
		let rootMode = snapshot.settings.sortMode;
		let pathsChanged = false;
		let retiredImageKey: string | undefined;

		if (change.action === 'sort') {
			if (current?.kind === 'Page') throw new HandbookEditError('Select a folder to sort.');
			const children = before.list(change.id);
			const ids = new Set(children.map(({ id }) => id));
			if (change.mode === 'custom') {
				if (change.order.length !== ids.size || change.order.some((id) => !ids.delete(id))) {
					throw new HandbookEditError('The custom order must include every child exactly once.');
				}
				for (const [position, id] of change.order.entries()) {
					await writePosition(tx, byId.get(id)!, position);
				}
			}
			if (current?.kind === 'Folder') {
				await tx.update(folders).set({ sortMode: change.mode }).where(eq(folders.id, current.id));
			} else {
				rootMode = change.mode;
			}
		} else if (change.action === 'delete') {
			if (!current) throw new HandbookEditError('Entry not found.', 404);
			if (before.list(current.id).length) throw new HandbookEditError('Empty this folder first.');
			if (!confirmed) throw new HandbookEditError('Confirm the deletion to continue.', 400, true);
			const table = current.kind === 'Folder' ? folders : pages;
			await tx.delete(table).where(eq(table.id, current.id));
			if (current.kind === 'Page') retiredImageKey = current.image?.key;
			entries.splice(entries.indexOf(current), 1);
			destination = current.parentId;
			pathsChanged = true;
		} else {
			const { title, parentId, hidden, content } = change.fields;
			const icon = change.fields.icon === undefined ? (current?.icon ?? null) : change.fields.icon;
			if (icon && icon !== current?.icon && !handbookIcon(icon)) {
				throw new HandbookEditError('Choose a valid Lucide icon.');
			}
			const kind = change.action === 'create' ? change.kind : current!.kind;
			const oldImage = current?.kind === 'Page' ? current.image : null;
			const imageEdit = change.fields.image;
			if (imageEdit && (kind !== 'Page' || (current && !oldImage))) {
				throw new HandbookEditError('This entry is not an image page.');
			}
			let image = oldImage;
			if (imageEdit) {
				const source = imageEdit.replacement ?? oldImage;
				if (!source) throw new HandbookEditError('Choose an image to upload.');
				image = { ...source, alt: imageEdit.alt, description: imageEdit.description };
				if (imageEdit.replacement) retiredImageKey = oldImage?.key;
			}
			const parent = parentId ? byId.get(parentId) : undefined;
			if ((parentId && parent?.kind !== 'Folder') || (!parentId && kind === 'Page')) {
				throw new HandbookEditError('Choose a valid destination folder.');
			}
			for (let ancestor = parent; ancestor; ancestor = byId.get(ancestor.parentId!)) {
				if (ancestor.id === current?.id) {
					throw new HandbookEditError('A folder cannot be moved into itself or a descendant.');
				}
			}

			const newlyPublic =
				current && !before.isPublic(current) && !hidden && (!parent || before.isPublic(parent));
			if (newlyPublic && !confirmed) {
				throw new HandbookEditError(
					kind === 'Folder'
						? 'This will make the folder and its non-hidden descendants public.'
						: 'This will make the page public.',
					400,
					true
				);
			}

			const id = current?.id ?? randomUUID();
			const now = new Date();
			const siblings = before.list(parentId, 'custom');
			const lastPosition = Math.max(-1, ...siblings.map(({ position }) => position ?? -1));
			const destinationSort = parent?.kind === 'Folder' ? parent.sortMode : rootMode;
			const position =
				current?.parentId === parentId
					? current.position
					: lastPosition >= 0 || destinationSort === 'custom'
						? lastPosition + 1
						: null;
			let row: StoredHandbookEntry;
			if (kind === 'Folder') {
				const fields = { name: title, parentId, hidden, position, icon };
				if (current) await tx.update(folders).set(fields).where(eq(folders.id, id));
				else await tx.insert(folders).values({ id, ...fields });
				row = {
					id,
					kind,
					title,
					parentId,
					hidden,
					position,
					icon,
					sortMode: current?.kind === 'Folder' ? current.sortMode : 'asc'
				};
			} else {
				const fields = {
					title,
					folderId: parentId!,
					hidden,
					position,
					content: image ? null : content,
					image,
					icon
				};
				const audit = { lastModifiedAt: now, lastModifiedBy: userId };
				if (current)
					await tx
						.update(pages)
						.set({ ...fields, ...audit })
						.where(eq(pages.id, id));
				else await tx.insert(pages).values({ id, createdAt: now, ...fields, ...audit });
				row = {
					...fields,
					...audit,
					kind,
					id,
					parentId: parentId!,
					createdAt: current?.kind === 'Page' ? current.createdAt : now
				};
			}
			if (current) entries.splice(entries.indexOf(current), 1, row);
			else entries.push(row);
			destination = id;
			pathsChanged = !current || current.title !== title || current.parentId !== parentId;
		}

		if (pathsChanged) {
			// Reserve old paths before computing the new ones. An existing URL always belongs
			// to the same entry, including when a previously colliding sibling is removed.
			const reserved = new Map(aliases);
			for (const [id, { path }] of before.byId) reserved.set(path, id);
			const after = buildHandbookTree({ ...snapshot, aliases: reserved });
			checkRelativeLinks(before, after, entries, reserved);
			for (const [id, { path }] of before.byId) {
				if (after.byId.get(id)?.path === path || aliases.has(path)) continue;
				await tx.insert(handbookAliases).values({ path, entryId: id });
			}
		}

		const settings = { sortMode: rootMode, revision: revision + 1 };
		await tx
			.insert(handbookSettings)
			.values({ id: 1, ...settings })
			.onConflictDoUpdate({ target: handbookSettings.id, set: settings });
		return { destination, retiredImageKey };
	});
}
