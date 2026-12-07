import { version } from '$app/env';
import type { RequestEvent } from '@sveltejs/kit';
import { offlineCopyHeader, offlineCopyTag } from '#lib/offline-handbook.js';

export function isOfflineCopy({ request, locals, route, url, isDataRequest }: RequestEvent) {
	return (
		request.method === 'GET' &&
		!isDataRequest &&
		!url.search &&
		(route.id === '/' || route.id === '/[...path]') &&
		locals.user === null &&
		!request.headers.has('cookie') &&
		request.headers.get('accept') === 'text/html' &&
		request.headers.has(offlineCopyHeader)
	);
}

export function markOfflineCopy(event: RequestEvent, revision: number) {
	if (!isOfflineCopy(event)) return;

	const tag = offlineCopyTag(version, revision);
	if (event.request.headers.get(offlineCopyHeader) === tag) {
		event.setHeaders({ [offlineCopyHeader]: tag });
	}
}
