import { randomUUIDv7, type UUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '#lib/server/db/index.js';
import { pages } from '#lib/server/db/schema.js';
import { Folder } from './folder';

export class Page {
	private constructor(private readonly row: typeof pages.$inferSelect) {}

	public get id(): UUID {
		return this.row.id;
	}

	public get title(): string {
		return this.row.title;
	}

	public get content(): string | null {
		return this.row.content;
	}

	public get icon(): string | null {
		return this.row.icon;
	}

	public get createdAt(): Date {
		return this.row.createdAt;
	}

	public get lastModifiedAt(): Date | null {
		return this.row.lastModifiedAt;
	}

	public get lastModifiedBy(): UUID {
		return this.row.lastModifiedBy;
	}

	public static fromRow(this: void, row: typeof pages.$inferSelect): Page {
		return new Page(row);
	}

	public static async fetchAll(): Promise<Page[]> {
		const rows = await getDb().select().from(pages).orderBy(pages.title, pages.id);
		return rows.map(Page.fromRow);
	}

	public static async create(
		title: string,
		authorID: UUID,
		folderId: UUID,
		icon: string | null = null
	): Promise<Page> {
		const row = {
			id: randomUUIDv7(),
			folderId,
			createdAt: new Date(),
			lastModifiedAt: null,
			content: null,
			image: null,
			hidden: false,
			position: null,
			icon,
			title,
			lastModifiedBy: authorID
		};
		await getDb().insert(pages).values(row);
		return Page.fromRow(row);
	}

	public async getFolder(): Promise<Folder> {
		const folder = await Folder.findByPageId(this.id);
		if (!folder) throw new Error('Page not found');
		return folder;
	}

	public async setTitle(title: string, authorID: UUID): Promise<void> {
		await this.update({ title }, authorID);
	}

	public async setIcon(icon: string | null, authorID: UUID): Promise<void> {
		await this.update({ icon }, authorID);
	}

	private async update(
		changes: Partial<Pick<typeof pages.$inferSelect, 'title' | 'icon'>>,
		authorID: UUID
	): Promise<void> {
		const lastModifiedAt = new Date();
		const values = { ...changes, lastModifiedBy: authorID, lastModifiedAt };
		const updated = await getDb()
			.update(pages)
			.set(values)
			.where(eq(pages.id, this.id))
			.returning({ id: pages.id });
		if (updated.length === 0) throw new Error('Page not found');

		Object.assign(this.row, values);
	}
}
