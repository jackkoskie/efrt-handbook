import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { UUID } from 'node:crypto';
import { getDb } from '#lib/server/db/index.js';
import { pages } from '#lib/server/db/schema.js';
import { serveHandbookImage } from '#lib/server/handbook-images.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) error(404, 'Handbook image not found.');
	const [page] = await getDb()
		.select({ image: pages.image })
		.from(pages)
		.where(eq(pages.id, params.id as UUID));
	if (!page?.image || page.image.key !== `images/${params.version}`) {
		error(404, 'Handbook image not found.');
	}
	return serveHandbookImage(page.image, { 'x-robots-tag': 'noindex' });
};
