import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { getHandbookIndex } from '#lib/server/handbook.js';
import { markOfflineCopy } from '#lib/server/offline-handbook.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { params, url } = event;
	const { entriesByPath, childrenByPath, getPageHtml, redirects, revision, pageImages } =
		await getHandbookIndex();
	const entry = entriesByPath.get(params.path);
	const destination = redirects.get(params.path);
	if (!entry && destination)
		redirect(302, resolve('/[...path]', { path: destination }) + url.search);
	if (!entry) error(404, 'Handbook entry not found');

	const { title, path, parents, kind } = entry;
	const trail = [...parents, { title, path }];

	markOfflineCopy(event, revision);
	if (kind === 'Folder') {
		return { kind, title, trail, entries: childrenByPath.get(path) ?? [] };
	}

	const html = getPageHtml(path);
	if (html === undefined) error(404, 'Handbook page not found');
	return { kind, title, trail, html, image: pageImages.get(path) ?? null };
};
