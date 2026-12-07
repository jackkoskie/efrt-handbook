import { fail, redirect } from '@sveltejs/kit';
import { allowSignIn, signIn } from '#lib/server/auth.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, '/');
	return { passwordChanged: url.searchParams.get('passwordChanged') === '1' };
};

export const actions: Actions = {
	default: async (event) => {
		if (!(await allowSignIn(event.getClientAddress()))) {
			return fail(429, {
				username: '',
				error: 'Too many sign-in attempts. Try again in a few minutes.'
			});
		}

		const fields = await event.request.formData();
		const username = fields.get('username');
		const password = fields.get('password');
		if (
			typeof username !== 'string' ||
			typeof password !== 'string' ||
			!(await signIn(event, username, password))
		) {
			return fail(400, {
				username: typeof username === 'string' ? username.slice(0, 128) : '',
				error: 'Invalid username or password.'
			});
		}
		redirect(303, '/');
	}
};
