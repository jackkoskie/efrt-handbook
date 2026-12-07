import { version } from '$app/env';
import { error } from '@sveltejs/kit';
import { offlineCopyHeader, offlineCopyTag } from '#lib/offline-handbook.js';
import { getHandbookIndex } from '#lib/server/handbook.js';
import { serveHandbookImage } from '#lib/server/handbook-images.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request }) => {
	const { imagesByKey, revision } = await getHandbookIndex();
	const image = imagesByKey.get(`images/${params.version}`);
	if (!image) error(404, 'Handbook image not found.');
	const headers = new Headers();
	const tag = offlineCopyTag(version, revision);
	if (request.headers.get(offlineCopyHeader) === tag) headers.set(offlineCopyHeader, tag);
	return serveHandbookImage(image, headers);
};
