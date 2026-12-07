import { env } from 'cloudflare:workers';
import { sql } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import type { ImageMetadata } from '#lib/handbook-image.js';
import { getDb } from './db/index.js';
import { pages } from './db/schema.js';

export function imageBucket() {
	const bucket = (getRequestEvent().platform?.env ?? env).HANDBOOK_IMAGES;
	if (!bucket) error(503, 'Handbook image storage is unavailable.');
	return bucket;
}

export async function discardUnreferencedImage(key: string) {
	try {
		const [reference] = await getDb()
			.select({ id: pages.id })
			.from(pages)
			.where(sql`json_extract(${pages.image}, '$.key') = ${key}`)
			.limit(1);
		if (!reference) await imageBucket().delete(key);
	} catch (error) {
		console.error(`Could not clean up handbook image ${key}`, error);
	}
}

export async function serveHandbookImage(image: ImageMetadata, headers: HeadersInit = {}) {
	const object = await imageBucket().get(image.key);
	if (!object) error(503, 'Handbook image is unavailable.');
	const responseHeaders = new Headers(headers);
	responseHeaders.set('content-type', image.format);
	responseHeaders.set('content-length', String(object.size));
	responseHeaders.set('x-content-type-options', 'nosniff');
	responseHeaders.set('cache-control', 'no-store');
	return new Response(object.body as unknown as ReadableStream, { headers: responseHeaders });
}
