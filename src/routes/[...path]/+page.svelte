<script lang="ts">
	import { resolve } from '$app/paths';
	import HandbookIndex from '#lib/components/handbook-index.svelte';
	import HandbookPage from '#lib/components/handbook-page.svelte';
	import { imageVersion } from '#lib/handbook-image.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.title} | UBC EFRT Handbook</title>
</svelte:head>

<nav aria-label="Breadcrumbs">
	<ol
		class="flex flex-wrap gap-x-2 gap-y-1 text-[0.875rem] text-handbook-muted [&_a]:underline [&_a]:underline-offset-[0.2em]"
		role="list"
	>
		<li><a href={resolve('/')}>Handbook</a></li>
		{#each data.trail as { title, path }, index (path)}
			<li class="before:me-2 before:content-['›'_/_'']">
				<a
					class="aria-[current=page]:font-semibold aria-[current=page]:text-handbook-navy"
					href={resolve('/[...path]', { path })}
					aria-current={index === data.trail.length - 1 ? 'page' : undefined}
				>
					{title}
				</a>
			</li>
		{/each}
	</ol>
</nav>

{#if data.kind === 'Folder'}
	<h1 class="my-3">{data.title}</h1>
	<HandbookIndex entries={data.entries} />
{:else if data.image}
	<article class="mt-3" aria-labelledby="handbook-image-title">
		<h1 id="handbook-image-title" class="sr-only">{data.title}</h1>
		<img
			class="mx-auto h-auto max-w-full"
			src={resolve('/handbook-images/[version]', { version: imageVersion(data.image.key) })}
			alt={data.image.alt}
			width={data.image.width}
			height={data.image.height}
			fetchpriority="high"
			aria-describedby={data.image.description ? 'handbook-image-description' : undefined}
		/>
		{#if data.image.description}
			<p id="handbook-image-description" hidden>{data.image.description}</p>
		{/if}
	</article>
{:else}
	<HandbookPage title={data.title} html={data.html} />
{/if}
