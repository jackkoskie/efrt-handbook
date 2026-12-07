import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { randomUUID, type UUID } from 'node:crypto';
import { handbookSortModes, type HandbookSortMode } from '#lib/handbook.js';
import { renderHandbookMarkdown } from '#lib/handbook-markdown.js';
import {
	imageAltLimit,
	imageDescriptionLimit,
	imageUploadLimit,
	type ImageMetadata
} from '#lib/handbook-image.js';
import { inspectHandbookImage } from '#lib/inspect-handbook-image.js';
import { changeHandbook, HandbookEditError, loadEditor } from '#lib/server/handbook-editor.js';
import { discardUnreferencedImage, imageBucket } from '#lib/server/handbook-images.js';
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
		if (Number(request.headers.get('content-length')) > imageUploadLimit + 1024 * 1024) {
			return fail(413, { message: 'The upload is too large. Images can be up to 8 MB.' });
		}
		let uploadedKey: string | undefined;
		try {
			const fields = await request.formData();
			const id = entryId(params.id);
			const revisionField = field(fields, 'revision');
			const revision = Number(revisionField);
			if (!/^\d+$/.test(revisionField) || !Number.isSafeInteger(revision)) {
				throw new HandbookEditError('Invalid handbook revision.');
			}
			const confirmed = field(fields, 'confirmed') === 'yes';
			const action = field(fields, 'operation');
			let result: Awaited<ReturnType<typeof changeHandbook>>;
			if (action === 'sort') {
				const mode = field(fields, 'sortMode') as HandbookSortMode;
				if (!handbookSortModes.includes(mode)) throw new HandbookEditError('Invalid sort mode.');
				const order = field(fields, 'order').split(',').filter(Boolean).map(entryId);
				result = await changeHandbook(
					{ action, id, mode, order: order.filter((id): id is UUID => id !== null) },
					revision,
					locals.user.id,
					confirmed
				);
			} else if (action === 'delete' && id) {
				result = await changeHandbook({ action, id }, revision, locals.user.id, confirmed);
			} else if (action === 'create' || (action === 'save' && id)) {
				const title = field(fields, 'title').trim();
				const kind = field(fields, 'kind');
				if (!title || title.length > 160 || /\p{Cc}/u.test(title)) {
					throw new HandbookEditError('Enter a name between 1 and 160 characters.');
				}
				if (kind !== 'Folder' && kind !== 'Page') {
					throw new HandbookEditError('Choose a valid entry type.');
				}
				let image;
				if (field(fields, 'pageType') === 'image') {
					if (kind !== 'Page') throw new HandbookEditError('Choose a valid page type.');
					const alt = field(fields, 'imageAlt').trim();
					const description = field(fields, 'imageDescription').trim();
					if (!alt || alt.length > imageAltLimit || description.length > imageDescriptionLimit) {
						throw new HandbookEditError(
							'Enter alt text and keep it within 500 characters. The text equivalent can be up to 12,000 characters.'
						);
					}
					const file = fields.get('imageFile');
					let replacement: Omit<ImageMetadata, 'alt' | 'description'> | undefined;
					if (file instanceof File && file.size) {
						if (file.size > imageUploadLimit) {
							throw new HandbookEditError('Images can be up to 8 MB after compression.', 413);
						}
						const bytes = await file.arrayBuffer();
						let details;
						try {
							details = inspectHandbookImage(new Uint8Array(bytes));
						} catch (error) {
							throw new HandbookEditError((error as Error).message);
						}
						uploadedKey = `images/${randomUUID()}`;
						try {
							await imageBucket().put(uploadedKey, bytes);
						} catch (error) {
							console.error('Could not upload handbook image', error);
							throw new HandbookEditError('Image storage is unavailable. Try saving again.', 503);
						}
						replacement = { key: uploadedKey, ...details };
					} else if (action === 'create' || (file instanceof File && file.name)) {
						throw new HandbookEditError('Choose a non-empty image to upload.');
					}
					image = { alt, description, replacement };
				}
				const values = {
					title,
					icon: fields.has('icon') ? field(fields, 'icon') || null : undefined,
					parentId: entryId(field(fields, 'parentId')),
					hidden: field(fields, 'hidden') === 'on',
					content: fields.has('content') ? markdown(fields) : null,
					image
				};
				result = await changeHandbook(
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
			if (result.retiredImageKey) await discardUnreferencedImage(result.retiredImageKey);
			return { saved: true, destination: result.destination };
		} catch (error) {
			if (error instanceof HandbookEditError) {
				if (uploadedKey) await discardUnreferencedImage(uploadedKey);
				return fail(error.status, {
					message: error.message,
					needsConfirmation: error.needsConfirmation
				});
			}
			// A transport error can obscure a successful commit. Leave the upload intact.
			throw error;
		}
	}
};
