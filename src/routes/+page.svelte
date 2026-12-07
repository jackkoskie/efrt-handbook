<script lang="ts">
	import { Search, X } from '@lucide/svelte';
	import HandbookIndex from '#lib/components/handbook-index.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let query = $state('');
	let searchInput = $state<HTMLInputElement | null>(null);
	let searchTerm = $derived(query.trim().toLowerCase());
	let results = $derived(
		searchTerm
			? data.searchIndex.filter(({ title }) => title.toLowerCase().includes(searchTerm))
			: []
	);

	function clearSearch() {
		query = '';
		searchInput?.focus();
	}
</script>

<svelte:head>
	<title>UBC EFRT Handbook</title>
	<meta name="description" content="Browse and search the UBC EFRT Handbook." />
</svelte:head>

<h1 class="sr-only">UBC EFRT Handbook</h1>

<search
	class="flex items-center rounded-[0.375rem] border border-[#a7b2c2] bg-white ps-3.5 text-handbook-muted"
>
	<Search class="flex-none" size={20} aria-hidden="true" />
	<label class="sr-only" for="handbook-search">Search</label>
	<Input
		id="handbook-search"
		type="search"
		class="h-auto min-h-12 flex-1 border-0 px-3 text-base shadow-none placeholder:text-handbook-muted focus-visible:ring-0 md:text-base [&::-webkit-search-cancel-button]:hidden"
		placeholder="Search..."
		bind:value={query}
		bind:ref={searchInput}
	/>
	{#if query}
		<Button
			variant="ghost"
			size="icon"
			class="size-11 rounded-none text-inherit"
			aria-label="Clear search"
			onclick={clearSearch}
		>
			<X aria-hidden="true" />
		</Button>
	{/if}
</search>

<p class="sr-only" role="status">
	{#if searchTerm}
		{results.length === 1 ? '1 result' : `${results.length} results`}
	{/if}
</p>

{#if searchTerm}
	<section aria-labelledby="results-heading">
		<h2 id="results-heading" class="mt-6 mb-2.5">Search results</h2>
		{#if results.length}
			<HandbookIndex entries={results} showLocation />
		{:else}
			<p
				class="rounded-[0.375rem] border border-handbook-border bg-white p-3.5 text-handbook-muted"
			>
				No folders or pages match your search.
			</p>
		{/if}
	</section>
{:else}
	<section class="mt-4" aria-label="Folders">
		<HandbookIndex entries={data.rootEntries} />
	</section>
{/if}
