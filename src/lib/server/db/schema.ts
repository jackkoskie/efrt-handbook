import { index, integer, sqliteTable, text, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { UUID } from 'node:crypto';
import { handbookSortModes } from '../../handbook.ts';
import type { ImageMetadata } from '../../handbook-image.ts';

export const users = sqliteTable('users', {
	id: text('id').$type<UUID>().primaryKey(),
	name: text('name').notNull(),
	username: text('username').unique(),
	passwordHash: text('password_hash'),
	sessionVersion: integer('session_version').notNull().default(0)
});

export const signInLimits = sqliteTable(
	'sign_in_limits',
	{
		key: text('key').primaryKey(),
		attempts: integer('attempts').notNull(),
		expiresAt: integer('expires_at').notNull()
	},
	(table) => [index('sign_in_limits_expires_at_idx').on(table.expiresAt)]
);

export const folders = sqliteTable(
	'folders',
	{
		id: text('id').$type<UUID>().primaryKey(),
		name: text('name').notNull(),
		icon: text('icon'),
		hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false),
		position: integer('position'),
		sortMode: text('sort_mode', { enum: handbookSortModes }).notNull().default('asc'),
		parentId: text('parent_id')
			.$type<UUID>()
			.references((): AnySQLiteColumn => folders.id, { onDelete: 'cascade' })
	},
	(table) => [index('folders_parent_id_idx').on(table.parentId)]
);

export const pages = sqliteTable(
	'pages',
	{
		id: text('id').$type<UUID>().primaryKey(),
		folderId: text('folder_id')
			.$type<UUID>()
			.notNull()
			.references(() => folders.id, { onDelete: 'cascade' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
		lastModifiedAt: integer('last_modified_at', { mode: 'timestamp_ms' }),
		content: text('content'),
		image: text('image', { mode: 'json' }).$type<ImageMetadata>(),
		icon: text('icon'),
		hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false),
		position: integer('position'),
		title: text('title').notNull(),
		lastModifiedBy: text('last_modified_by').$type<UUID>().notNull()
	},
	(table) => [index('pages_folder_id_idx').on(table.folderId)]
);

export const handbookSettings = sqliteTable('handbook_settings', {
	id: integer('id').primaryKey(),
	revision: integer('revision').notNull().default(0),
	sortMode: text('sort_mode', { enum: handbookSortModes }).notNull().default('asc')
});

export const handbookAliases = sqliteTable('handbook_aliases', {
	path: text('path').primaryKey(),
	entryId: text('entry_id').$type<UUID>().notNull()
});
