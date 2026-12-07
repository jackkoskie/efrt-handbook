import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';

function requiredAtRuntime(value: string | undefined) {
	if (value === undefined && !building) throw new Error('Value is missing.');
	return value;
}

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'The database connection string.',
		schema: requiredAtRuntime
	},
	DATABASE_AUTH_TOKEN: {
		description: 'Auth token for the [Turso](https://turso.tech) database.',
		schema: requiredAtRuntime
	},
	AUTH_SESSION_SECRET: {
		description: 'Secret used to encrypt authentication cookies.',
		schema: requiredAtRuntime
	}
});
