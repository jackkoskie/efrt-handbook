import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { imageFormats, publicImageDirectory, type ImageFormat } from '#lib/handbook-image.js';
import {
	offlineCopyHeader,
	offlineCopyTag,
	type OfflineDownloadRequest,
	type OfflineDownloadStatus,
	type OfflineManifest
} from '#lib/offline-handbook.js';

const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const scope = worker.registration.scope;
const cachePrefix = `efrt-handbook:${new URL(scope).pathname}:`;
const metadataCache = `${cachePrefix}metadata`;
const metadataKey = new URL('offline-handbook?metadata', scope).href;
const manifestUrl = new URL('offline-handbook', scope).href;
const refreshInterval = 15 * 60_000;
const retryInterval = 60_000;
const downloadBatchSize = 6;

const assetUrl = (path: string) => new URL(path.replace(/^\//, ''), scope).href;
const buildAssets = new Set(immutable.map(({ path }) => assetUrl(path)));
const staticAssets = new Set(assets.map(({ path }) => assetUrl(path)));
const rootPath = new URL(scope).pathname;
const immutablePrefix = assetUrl('_app/immutable/');
const publicImagePrefix = assetUrl(`${publicImageDirectory}/`);

type Snapshot = { cacheName: string; version: string; revision: number };
type DownloadState = {
	current?: Snapshot;
	previousBuild?: Snapshot;
	checkedVersion?: string;
	checkAgainAt: number;
};

let download: Promise<OfflineDownloadStatus> | undefined;

function documentKey(pathname: string) {
	const url = new URL(pathname, scope);
	url.search = '?efrt-offline-document';
	return url.href;
}

async function readState(): Promise<DownloadState> {
	const metadata = await caches.match(metadataKey, { cacheName: metadataCache });
	return metadata ? ((await metadata.json()) as DownloadState) : { checkAgainAt: 0 };
}

async function writeState(state: DownloadState) {
	const metadata = await caches.open(metadataCache);
	await metadata.put(metadataKey, Response.json(state));
}

function downloadResponse(url: string, headers?: HeadersInit) {
	return fetch(url, {
		headers,
		credentials: 'omit',
		redirect: 'error',
		cache: 'no-store',
		signal: AbortSignal.timeout(20_000)
	});
}

async function saveSnapshot(manifest: OfflineManifest, state: DownloadState) {
	const cacheName = `${cachePrefix}snapshot:${crypto.randomUUID()}`;
	const cache = await caches.open(cacheName);
	const tag = offlineCopyTag(manifest.version, manifest.revision);
	const paths = manifest.pages.map((path) => new URL(path, scope));
	const downloads = [
		...paths.map((url) => async () => {
			if (
				url.origin !== worker.location.origin ||
				!url.href.startsWith(scope) ||
				url.search ||
				url.hash
			) {
				throw new Error('Invalid offline handbook URL');
			}
			const response = await downloadResponse(url.href, {
				accept: 'text/html',
				[offlineCopyHeader]: tag
			});
			if (
				!response.ok ||
				response.headers.get(offlineCopyHeader) !== tag ||
				!response.headers.get('content-type')?.startsWith('text/html')
			) {
				throw new Error('The published handbook changed or a page could not be downloaded');
			}
			await cache.put(documentKey(url.pathname), response);
		}),
		...manifest.images.map((path) => async () => {
			const url = new URL(path, scope);
			if (!url.href.startsWith(publicImagePrefix) || url.search || url.hash) {
				throw new Error('Invalid offline image URL');
			}
			const response = await downloadResponse(url.href, {
				accept: 'image/*',
				[offlineCopyHeader]: tag
			});
			if (
				!response.ok ||
				response.headers.get(offlineCopyHeader) !== tag ||
				!imageFormats.includes(response.headers.get('content-type') as ImageFormat)
			) {
				throw new Error('The published handbook changed or an image could not be downloaded');
			}
			await cache.put(url.href, response);
		}),
		...[...buildAssets, ...staticAssets].map((url) => async () => {
			const existing =
				buildAssets.has(url) && state.current?.version === version
					? await caches.match(url, { cacheName: state.current.cacheName })
					: undefined;
			const response = existing ?? (await downloadResponse(url));
			if (!response.ok) throw new Error('A handbook asset could not be downloaded');
			await cache.put(url, response);
		})
	];

	try {
		for (let offset = 0; offset < downloads.length; offset += downloadBatchSize) {
			const results = await Promise.allSettled(
				downloads.slice(offset, offset + downloadBatchSize).map((save) => save())
			);
			const failure = results.find((result) => result.status === 'rejected');
			if (failure) throw failure.reason;
		}

		const previousBuild = state.current?.version === version ? state.previousBuild : state.current;
		await writeState({
			current: { cacheName, version, revision: manifest.revision },
			previousBuild,
			checkedVersion: version,
			checkAgainAt: Date.now() + refreshInterval
		});
		return { cacheName, previousBuild };
	} catch (error) {
		await caches.delete(cacheName);
		throw error;
	}
}

async function refreshHandbook(state: DownloadState) {
	state = { ...state, checkedVersion: version };
	await writeState({ ...state, checkAgainAt: Date.now() + retryInterval });

	const response = await downloadResponse(manifestUrl, { accept: 'application/json' });
	if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) {
		throw new Error('The offline handbook index is unavailable');
	}
	const manifest = (await response.json()) as OfflineManifest;
	if (manifest.version !== version || !manifest.pages.includes(rootPath)) {
		throw new Error('The offline index does not match this app version');
	}

	if (state.current?.version === version && state.current.revision === manifest.revision) {
		await writeState({ ...state, checkAgainAt: Date.now() + refreshInterval });
		return;
	}

	const { cacheName, previousBuild } = await saveSnapshot(manifest, state);
	await Promise.all(
		(await caches.keys())
			.filter(
				(name) =>
					name.startsWith(`${cachePrefix}snapshot:`) &&
					name !== cacheName &&
					name !== previousBuild?.cacheName
			)
			.map((name) => caches.delete(name))
	);
}

async function ensureHandbook(retry: boolean, report: (status: OfflineDownloadStatus) => void) {
	const state = await readState();
	if (
		state.current &&
		!(await caches.match(documentKey(rootPath), { cacheName: state.current.cacheName }))
	) {
		state.current = undefined;
		state.checkAgainAt = 0;
	}
	if (state.current) report('ready');

	if (!retry && state.checkedVersion === version && state.checkAgainAt > Date.now()) {
		return state.current ? 'ready' : 'unavailable';
	}

	if (!state.current) report('downloading');
	try {
		await refreshHandbook(state);
		return 'ready';
	} catch {
		return state.current ? 'ready' : 'unavailable';
	}
}

worker.addEventListener('activate', (event) => {
	event.waitUntil(worker.clients.claim());
});

worker.addEventListener('message', (event) => {
	const message = event.data as OfflineDownloadRequest | undefined;
	if (message?.type !== 'download-handbook') return;
	const report = (status: OfflineDownloadStatus) => event.source?.postMessage({ status });
	download ??= ensureHandbook(message.retry, report).finally(() => {
		download = undefined;
	});
	event.waitUntil(download.then(report, () => report('unavailable')));
});

async function savedDocument(url: URL) {
	try {
		const { current } = await readState();
		if (!current) return;

		const cacheName = current.cacheName;
		const saved = await caches.match(documentKey(url.pathname), { cacheName });
		if (saved) {
			// Use the navigation URL as the document URL, including its query and fragment.
			// Otherwise a cached fetch response can give SvelteKit a different document URL.
			return new Response(saved.body, {
				headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
			});
		}
		if (url.pathname !== rootPath && url.pathname.endsWith('/')) {
			const canonical = url.pathname.slice(0, -1);
			if (await caches.match(documentKey(canonical), { cacheName })) {
				return Response.redirect(new URL(canonical + url.search, scope).href, 302);
			}
		}
	} catch {
		// The browser may deny or clear offline storage.
	}
}

function connectionUnavailable() {
	return new Response(
		`<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8">
		<meta name="viewport" content="width=device-width, initial-scale=1">
		<title>Page unavailable offline | EFRT Handbook</title>
	</head>
	<body>
		<main>
			<h1>This page isn't available offline</h1>
			<p>Reconnect and reload to try again, or return to the saved handbook if you've downloaded it.</p>
			<a href="${scope}">Go to the handbook</a>
		</main>
	</body>
</html>`,
		{
			status: 503,
			headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
		}
	);
}

async function navigate(request: Request, url: URL) {
	const online = await fetch(request).catch(() => undefined);
	if (online && (online.status < 500 || online.status > 599)) return online;
	return (await savedDocument(url)) ?? online ?? connectionUnavailable();
}

async function savedAsset(request: Request, includePreviousBuild = true) {
	try {
		const { current, previousBuild } = await readState();
		for (const snapshot of [current, includePreviousBuild ? previousBuild : undefined]) {
			if (!snapshot) continue;
			// The download has no Origin header, while module requests can include one.
			// These same-origin assets are public files fetched without credentials.
			const response = await caches.match(request, {
				cacheName: snapshot.cacheName,
				ignoreVary: true
			});
			if (response) return response;
		}
	} catch {
		// Let the network handle the request when offline storage is unavailable.
	}
}

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== worker.location.origin) return;

	if (request.mode === 'navigate') {
		event.respondWith(navigate(request, url));
	} else if (url.href.startsWith(immutablePrefix) && !request.headers.has('range')) {
		event.respondWith(savedAsset(request).then((response) => response ?? fetch(request)));
	} else if (url.href.startsWith(publicImagePrefix) && !request.headers.has('range')) {
		event.respondWith(
			fetch(request)
				.catch(() => undefined)
				.then(async (response) => {
					if (response && response.status < 500) return response;
					// A current 404 can mean the image was hidden. Only fall back on connection errors.
					return (await savedAsset(request, false)) ?? response ?? Response.error();
				})
		);
	} else if (staticAssets.has(url.href) && !request.headers.has('range')) {
		event.respondWith(
			fetch(request).catch(async () => (await savedAsset(request)) ?? Response.error())
		);
	}
});
