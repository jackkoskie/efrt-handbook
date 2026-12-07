import type { Handle } from '@sveltejs/kit/hooks';
import { getAuthUser } from '#lib/server/auth.js';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await getAuthUser(event);
	const response = await resolve(event);
	if (event.route.id === '/editor/[[id]]') {
		response.headers.set('cache-control', 'no-store');
		response.headers.set('x-robots-tag', 'noindex');
	}
	return response;
};
