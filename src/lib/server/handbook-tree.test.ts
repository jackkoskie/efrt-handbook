import type { UUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
	buildHandbookTree,
	type HandbookSnapshot,
	type StoredHandbookEntry
} from './handbook-tree';

const folderId = '00000000-0000-0000-0000-000000000001';
const childId = '00000000-0000-0000-0000-000000000002';
const pageId = '00000000-0000-0000-0000-000000000003';
const otherId = '00000000-0000-0000-0000-000000000004';

function fixture(): HandbookSnapshot {
	return {
		settings: { id: 1, revision: 0, sortMode: 'asc' },
		aliases: new Map(),
		entries: [
			{
				kind: 'Folder',
				id: folderId,
				title: 'Reference',
				parentId: null,
				icon: null,
				hidden: false,
				position: null,
				sortMode: 'custom'
			},
			{
				kind: 'Folder',
				id: childId,
				title: 'Nested',
				parentId: folderId,
				icon: null,
				hidden: false,
				position: 1,
				sortMode: 'asc'
			},
			page(pageId, 'Page', folderId, 0),
			page(otherId, 'Nested page', childId, null)
		]
	};
}

function page(
	id: UUID,
	title: string,
	parentId: UUID,
	position: number | null
): StoredHandbookEntry {
	return {
		kind: 'Page',
		id,
		title,
		parentId,
		position,
		hidden: false,
		icon: null,
		createdAt: new Date(0),
		lastModifiedAt: null,
		lastModifiedBy: id,
		image: null,
		content: null
	};
}

describe('handbook tree', () => {
	it('hides all descendants and keeps independent visibility and order when unhidden', () => {
		const snapshot = fixture();
		snapshot.entries[0].hidden = true;
		snapshot.entries[2].hidden = true;
		let tree = buildHandbookTree(snapshot);
		expect(snapshot.entries.filter(tree.isPublic)).toEqual([]);
		expect(tree.byId.get(otherId)?.hiddenByParent).toBe(true);
		expect(tree.list(folderId).map(({ id }) => id)).toEqual([pageId, childId]);

		snapshot.entries[0].hidden = false;
		tree = buildHandbookTree(snapshot);
		expect(snapshot.entries.filter(tree.isPublic).map(({ id }) => id)).toEqual([
			folderId,
			childId,
			otherId
		]);
		expect(tree.byId.get(pageId)?.path).toBe('reference/page');
	});

	it('keeps alphabetical folder-first listings and allows custom interleaving', () => {
		const tree = buildHandbookTree(fixture());
		expect(tree.list(folderId, 'asc').map(({ id }) => id)).toEqual([childId, pageId]);
		expect(tree.list(folderId).map(({ id }) => id)).toEqual([pageId, childId]);
	});

	it('does not let a new entry claim a historical path', () => {
		const snapshot = fixture();
		snapshot.aliases.set('reference/page', otherId);
		const tree = buildHandbookTree(snapshot);
		expect(tree.byId.get(pageId)?.path).toBe(`reference/page--${pageId}`);
	});
});
