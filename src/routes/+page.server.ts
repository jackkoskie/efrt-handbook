import { redirect } from '@sveltejs/kit';
import { signOut } from '#lib/server/auth.js';
import { getHandbookIndex } from '#lib/server/handbook.js';
import { markOfflineCopy } from '#lib/server/offline-handbook.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { rootEntries, searchIndex, revision } = await getHandbookIndex();
	markOfflineCopy(event, revision);
	return { rootEntries, searchIndex };
};

export const actions: Actions = {
	signOut: async (event) => {
		await signOut(event);
		redirect(303, '/login');
	}
};
