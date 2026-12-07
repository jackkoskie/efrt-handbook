<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import { dev } from '$app/env';
	import { asset, resolve } from '$app/paths';
	import { page } from '$app/state';
	import roundel from '#lib/assets/efrt-roundel.png';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { OfflineDownloadRequest, OfflineDownloadStatus } from '#lib/offline-handbook.js';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
	const readingHandbook = $derived(page.route.id === '/' || page.route.id === '/[...path]');
	let downloadStatus = $state<OfflineDownloadStatus>();

	function requestDownload(retry = false) {
		if (!readingHandbook || !navigator.onLine) return;
		const message: OfflineDownloadRequest = { type: 'download-handbook', retry };
		navigator.serviceWorker.controller?.postMessage(message);
	}

	onMount(() => {
		if (dev || !('serviceWorker' in navigator)) return;

		const serviceWorker = navigator.serviceWorker;
		const receiveStatus = (event: MessageEvent<{ status?: OfflineDownloadStatus }>) => {
			if (event.source === serviceWorker.controller) downloadStatus = event.data.status;
		};
		const checkDownload = () => requestDownload();
		const checkWhenVisible = () => {
			if (document.visibilityState === 'visible') checkDownload();
		};

		serviceWorker.addEventListener('message', receiveStatus);
		serviceWorker.addEventListener('controllerchange', checkDownload);
		window.addEventListener('online', checkDownload);
		document.addEventListener('visibilitychange', checkWhenVisible);
		checkDownload();

		return () => {
			serviceWorker.removeEventListener('message', receiveStatus);
			serviceWorker.removeEventListener('controllerchange', checkDownload);
			window.removeEventListener('online', checkDownload);
			document.removeEventListener('visibilitychange', checkWhenVisible);
		};
	});
</script>

<svelte:head>
	<link rel="icon" type="image/png" href={roundel} />
	<link rel="manifest" href={asset('manifest.webmanifest')} />
	<link rel="apple-touch-icon" sizes="180x180" href={asset('icons/efrt-apple-180.png')} />
	<meta name="apple-mobile-web-app-title" content="EFRT Handbook" />
	<meta name="theme-color" content="#1c2e4a" />
</svelte:head>

<div class="handbook flex min-h-dvh flex-col bg-handbook-surface text-handbook-navy">
	<header class="bg-handbook-navy py-4 text-white">
		<div class="handbook-frame flex justify-center-safe">
			<a
				class="inline-flex items-center gap-3 text-[clamp(1.5rem,1rem+3vw,3.5rem)] leading-[1.05] font-bold text-balance [--handbook-focus:currentColor]"
				href={resolve('/')}
				data-sveltekit-reload
			>
				<img
					class="aspect-[296/300] h-auto w-[clamp(3rem,2.5rem+2vw,4rem)] flex-none"
					src={roundel}
					width="296"
					height="300"
					alt=""
				/>
				<span>UBC EFRT Handbook</span>
			</a>
		</div>
	</header>

	<main
		class="handbook-frame pt-[clamp(1.125rem,3vw,2rem)]"
		data-sveltekit-reload={readingHandbook ? '' : undefined}
	>
		{@render children()}
	</main>

	<footer
		class="handbook-frame mt-auto flex flex-wrap items-baseline justify-center-safe gap-x-4 py-4 text-center text-[0.875rem] text-handbook-muted"
	>
		<p class="[@media(max-width:30rem)]:basis-full">© 2026 Jack Koskie</p>
		{#if readingHandbook}
			<p role="status">
				{#if data.offlineCopy}
					Viewing the saved handbook.
				{:else if downloadStatus === 'ready'}
					Handbook ready offline.
				{:else if downloadStatus === 'downloading'}
					Downloading the handbook for offline use…
				{:else if downloadStatus === 'unavailable'}
					The offline download is unavailable.
				{/if}
			</p>
			{#if !data.offlineCopy && downloadStatus === 'unavailable'}
				<Button variant="link" type="button" onclick={() => requestDownload(true)}>
					Retry offline download
				</Button>
			{/if}
		{/if}
		<div
			class="flex flex-wrap items-baseline justify-center-safe gap-x-4 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:underline [&_a]:underline-offset-[0.2em] [@media(max-width:30rem)]:gap-x-2"
			data-sveltekit-reload={readingHandbook ? '' : undefined}
		>
			<a href={resolve('/privacy-policy')}>Privacy Policy</a>
			{#if !data.offlineCopy && data.signedIn}
				{#if page.route.id !== '/editor/[[id]]'}
					<a href={resolve('/editor/[[id]]', {})}>Edit handbook</a>
				{/if}
				{#if page.route.id !== '/change-password'}
					<a href={resolve('/change-password')}>Change password</a>
				{/if}
				<form action={`${resolve('/')}?/signOut`} method="POST">
					<Button variant="link" type="submit" class="min-h-11 px-0 text-inherit underline">
						Sign out
					</Button>
				</form>
			{:else if !data.offlineCopy && page.route.id !== '/login'}
				<a href={resolve('/login')}>Editor sign in</a>
			{/if}
		</div>
	</footer>
</div>
