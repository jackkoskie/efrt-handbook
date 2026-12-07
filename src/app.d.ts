// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			user: import('#lib/server/auth.js').AuthUser | null;
		}
		// interface PageData {}
		// interface PageState {}
		interface Platform {
			env?: { HANDBOOK_IMAGES?: import('@cloudflare/workers-types').R2Bucket };
		}
	}
}

export {};
