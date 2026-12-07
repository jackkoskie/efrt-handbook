<script lang="ts">
	import { resolve } from '$app/paths';
	import HandbookIndex from '#lib/components/handbook-index.svelte';
	import HandbookPage from '#lib/components/handbook-page.svelte';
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
{:else}
	<HandbookPage title={data.title} html={data.html} />
{/if}
