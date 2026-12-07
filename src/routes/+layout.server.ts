import { isOfflineCopy } from '#lib/server/offline-handbook.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = (event) => {
	event.setHeaders({ 'cache-control': 'no-store' });
	return { signedIn: event.locals.user !== null, offlineCopy: isOfflineCopy(event) };
};
