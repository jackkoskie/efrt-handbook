import { randomUUIDv7, type UUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { getDb } from '#lib/server/db/index.js';
import { folders, pages } from '#lib/server/db/schema.js';
import { Page } from './page';

export class Folder {
	private constructor(
		public readonly id: UUID,
		public readonly name: string,
		public readonly parentId: UUID | null,
		private iconKey: string | null
	) {}

	public get icon(): string | null {
		return this.iconKey;
	}

	private static fromRow(
		this: void,
		row: Pick<typeof folders.$inferSelect, 'id' | 'name' | 'parentId' | 'icon'>
	): Folder {
		return new Folder(row.id, row.name, row.parentId, row.icon);
	}

	public static async fetchAll(): Promise<Folder[]> {
		const rows = await getDb().select().from(folders).orderBy(folders.name, folders.id);
		return rows.map(Folder.fromRow);
	}

	public async fetchChildren(): Promise<{ folders: Folder[]; pages: Page[] }> {
		const db = getDb();
		const [childFolders, childPages] = await db.batch([
			db
				.select()
				.from(folders)
				.where(eq(folders.parentId, this.id))
				.orderBy(folders.name, folders.id),
			db.select().from(pages).where(eq(pages.folderId, this.id)).orderBy(pages.title, pages.id)
		]);

		return { folders: childFolders.map(Folder.fromRow), pages: childPages.map(Page.fromRow) };
	}

	public static async create(
		name: string,
		parentId: UUID | null = null,
		icon: string | null = null
	): Promise<Folder> {
		const row = { id: randomUUIDv7(), name, parentId, icon };
		await getDb().insert(folders).values(row);
		return Folder.fromRow(row);
	}

	public addPage(title: string, authorID: UUID, icon: string | null = null): Promise<Page> {
		return Page.create(title, authorID, this.id, icon);
	}

	public async setIcon(icon: string | null): Promise<void> {
		const updated = await getDb()
			.update(folders)
			.set({ icon })
			.where(eq(folders.id, this.id))
			.returning({ id: folders.id });
		if (updated.length === 0) throw new Error('Folder not found');

		this.iconKey = icon;
	}

	public static async findByPageId(pageId: UUID): Promise<Folder | undefined> {
		const [folder] = await getDb()
			.select({
				id: folders.id,
				name: folders.name,
				parentId: folders.parentId,
				icon: folders.icon
			})
			.from(pages)
			.innerJoin(folders, eq(pages.folderId, folders.id))
			.where(eq(pages.id, pageId));

		if (folder) return Folder.fromRow(folder);
	}

	public static async movePage(pageId: UUID, fromFolderId: UUID, toFolderId: UUID): Promise<void> {
		const updated = await getDb()
			.update(pages)
			.set({ folderId: toFolderId })
			.where(and(eq(pages.id, pageId), eq(pages.folderId, fromFolderId)))
			.returning({ id: pages.id });

		if (updated.length === 0) throw new Error('Page not found in the source folder');
	}
}
