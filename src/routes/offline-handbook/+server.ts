import { version } from '$app/env';
import { resolve } from '$app/paths';
import { json } from '@sveltejs/kit';
import { imageVersion } from '#lib/handbook-image.js';
import type { OfflineManifest } from '#lib/offline-handbook.js';
import { getHandbookIndex } from '#lib/server/handbook.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const { entriesByPath, imagesByKey, revision } = await getHandbookIndex();
	const manifest: OfflineManifest = {
		version,
		revision,
		pages: [
			resolve('/'),
			...Array.from(entriesByPath.keys(), (path) => resolve('/[...path]', { path }))
		].map((path) => new URL(path, url).pathname),
		images: Array.from(
			imagesByKey.keys(),
			(key) =>
				new URL(resolve('/handbook-images/[version]', { version: imageVersion(key) }), url).pathname
		)
	};
	return json(manifest, { headers: { 'cache-control': 'no-store' } });
};
