import { fail, redirect } from '@sveltejs/kit';
import { changePassword } from '#lib/server/auth.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
};

export const actions: Actions = {
	default: async (event) => {
		if (!event.locals.user) redirect(303, '/login');

		const fields = await event.request.formData();
		const password = fields.get('password');
		if (typeof password !== 'string' || password === '') {
			return fail(400, { field: 'password', error: 'Enter a new password.' });
		}
		if (password !== fields.get('confirmPassword')) {
			return fail(400, { field: 'confirm-password', error: 'The passwords must match.' });
		}

		if (!(await changePassword(event, password))) redirect(303, '/login');
		redirect(303, '/login?passwordChanged=1');
	}
};
