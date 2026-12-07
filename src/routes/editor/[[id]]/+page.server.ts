import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { UUID } from 'node:crypto';
import { handbookSortModes, type HandbookSortMode } from '#lib/handbook.js';
import { renderHandbookMarkdown } from '#lib/handbook-markdown.js';
import { changeHandbook, HandbookEditError, loadEditor } from '#lib/server/handbook-editor.js';
import type { Actions, PageServerLoad } from './$types';

function entryId(value: string | null | undefined): UUID | null {
	if (!value) return null;
	if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) {
		throw new HandbookEditError('Invalid entry ID.');
	}
	return value as UUID;
}

function field(fields: FormData, name: string) {
	const value = fields.get(name);
	return typeof value === 'string' ? value : '';
}

function markdown(fields: FormData) {
	const content = field(fields, 'content');
	if (content.length > 250_000)
		throw new HandbookEditError('Page content exceeds 250,000 characters.');
	return content;
}

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(303, resolve('/login'));
	const id = params.id;
	const data = await loadEditor(
		id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ? (id as UUID) : null
	);
	if (!data || (id && !data.entry)) error(404, 'Entry not found.');
	return data;
};

export const actions: Actions = {
	preview: async ({ locals, request }) => {
		if (!locals.user) return fail(401, { message: 'Sign in again to preview.' });
		try {
			return { html: renderHandbookMarkdown(markdown(await request.formData())) };
		} catch (error) {
			if (error instanceof HandbookEditError) return fail(error.status, { message: error.message });
			throw error;
		}
	},
	change: async ({ locals, request, params }) => {
		if (!locals.user) return fail(401, { message: 'Sign in again before saving.' });
		const fields = await request.formData();
		try {
			const id = entryId(params.id);
			const revisionField = field(fields, 'revision');
			const revision = Number(revisionField);
			if (!/^\d+$/.test(revisionField) || !Number.isSafeInteger(revision)) {
				throw new HandbookEditError('Invalid handbook revision.');
			}
			const confirmed = field(fields, 'confirmed') === 'yes';
			const action = field(fields, 'operation');
			let destination: UUID | null;
			if (action === 'sort') {
				const mode = field(fields, 'sortMode') as HandbookSortMode;
				if (!handbookSortModes.includes(mode)) throw new HandbookEditError('Invalid sort mode.');
				const order = field(fields, 'order').split(',').filter(Boolean).map(entryId);
				destination = await changeHandbook(
					{ action, id, mode, order: order.filter((id): id is UUID => id !== null) },
					revision,
					locals.user.id,
					confirmed
				);
			} else if (action === 'delete' && id) {
				destination = await changeHandbook({ action, id }, revision, locals.user.id, confirmed);
			} else if (action === 'create' || (action === 'save' && id)) {
				const title = field(fields, 'title').trim();
				const kind = field(fields, 'kind');
				if (!title || title.length > 160 || /\p{Cc}/u.test(title)) {
					throw new HandbookEditError('Enter a name between 1 and 160 characters.');
				}
				if (kind !== 'Folder' && kind !== 'Page') {
					throw new HandbookEditError('Choose a valid entry type.');
				}
				const values = {
					title,
					icon: fields.has('icon') ? field(fields, 'icon') || null : undefined,
					parentId: entryId(field(fields, 'parentId')),
					hidden: field(fields, 'hidden') === 'on',
					content: fields.has('content') ? markdown(fields) : null
				};
				destination = await changeHandbook(
					action === 'create'
						? { action, kind, fields: values }
						: { action, id: id!, fields: values },
					revision,
					locals.user.id,
					confirmed
				);
			} else {
				throw new HandbookEditError('Invalid editor action.');
			}
			return { saved: true, destination };
		} catch (error) {
			if (error instanceof HandbookEditError) {
				return fail(error.status, {
					message: error.message,
					needsConfirmation: error.needsConfirmation
				});
			}
			throw error;
		}
	}
};
