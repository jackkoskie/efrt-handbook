<script lang="ts">
	import { FileText, Folder, Icon, type LucideIconData } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';

	let {
		value = $bindable(''),
		kind,
		initialPreview = null,
		disabled = false
	}: {
		value?: string;
		kind: 'Folder' | 'Page';
		initialPreview?: LucideIconData | null;
		disabled?: boolean;
	} = $props();

	const id = $props.id();
	const pageSize = 48;
	let dialog: HTMLDialogElement;
	let catalog = $state<typeof import('#lib/handbook-icons.js')>();
	let loadFailed = $state(false);
	let query = $state('');
	let page = $state(0);
	const DefaultIcon = $derived(kind === 'Folder' ? Folder : FileText);
	const preview = $derived(
		initialPreview?.name === value ? initialPreview : (catalog?.handbookIcon(value) ?? null)
	);
	const matches = $derived.by(() => {
		const terms = query
			.toLowerCase()
			.split(/[\s-]+/)
			.filter(Boolean);
		return (
			catalog?.handbookIconNames.filter((name) => terms.every((term) => name.includes(term))) ?? []
		);
	});
	const options = $derived(matches.slice(page * pageSize, (page + 1) * pageSize));

	async function loadCatalog() {
		loadFailed = false;
		try {
			catalog ??= await import('#lib/handbook-icons.js');
		} catch {
			loadFailed = true;
		}
	}

	function open() {
		query = '';
		page = 0;
		dialog.showModal();
		void loadCatalog();
	}

	function choose(name: string) {
		value = name;
		dialog.close();
	}
</script>

<input type="hidden" name="icon" {value} />
<div class="flex flex-wrap items-center gap-2">
	<Button type="button" variant="outline" {disabled} aria-haspopup="dialog" onclick={open}>
		{#if preview}
			<Icon icon={preview} aria-hidden="true" />
		{:else}
			<DefaultIcon aria-hidden="true" />
		{/if}
		Choose {kind.toLowerCase()} icon
	</Button>
	<span class="text-sm text-handbook-muted">{value || 'Default icon'}</span>
</div>

<dialog
	bind:this={dialog}
	aria-labelledby={`${id}-title`}
	class="m-auto h-[min(32rem,calc(100dvh-2rem))] w-[min(36rem,calc(100%-2rem))] overflow-auto rounded border border-handbook-border bg-white p-4 text-handbook-navy"
>
	<h1 id={`${id}-title`} class="mb-3 text-xl">Choose a Lucide icon</h1>
	<label for={`${id}-search`} class="mb-1 block">Search icons</label>
	<Input
		id={`${id}-search`}
		type="search"
		autofocus
		bind:value={query}
		oninput={() => {
			page = 0;
		}}
	/>
	<div class="my-3 flex flex-wrap gap-2">
		<Button type="button" variant="outline" onclick={() => choose('')}>Use default icon</Button>
		<Button type="button" variant="outline" onclick={() => dialog.close()}>Close</Button>
	</div>

	{#if loadFailed}
		<p role="status">Could not load the icon catalog.</p>
		<Button type="button" variant="outline" onclick={loadCatalog}>Try again</Button>
	{:else if !catalog}
		<p role="status">Loading icons…</p>
	{:else if matches.length === 0}
		<p role="status">No matching icons.</p>
	{:else}
		<p role="status" class="mb-2 text-sm">
			Showing {page * pageSize + 1}–{page * pageSize + options.length} of {matches.length} icons
		</p>
		<ul role="list" class="grid grid-cols-2 gap-2 sm:grid-cols-4">
			{#each options as name (name)}
				<li>
					<Button
						type="button"
						variant={name === value ? 'default' : 'outline'}
						class="h-auto min-h-14 w-full flex-col gap-1 py-2 text-center text-xs wrap-anywhere whitespace-normal"
						onclick={() => choose(name)}
					>
						<Icon icon={catalog.handbookIcon(name)!} aria-hidden="true" />
						{name}
					</Button>
				</li>
			{/each}
		</ul>
		<div class="mt-3 flex flex-wrap gap-2">
			<Button
				type="button"
				variant="outline"
				aria-disabled={page === 0}
				onclick={() => {
					if (page > 0) page--;
				}}
			>
				Previous icons
			</Button>
			<Button
				type="button"
				variant="outline"
				aria-disabled={(page + 1) * pageSize >= matches.length}
				onclick={() => {
					if ((page + 1) * pageSize < matches.length) page++;
				}}
			>
				Next icons
			</Button>
		</div>
	{/if}
</dialog>

<style>
	dialog:modal {
		overscroll-behavior: contain;
	}
	dialog::backdrop {
		overflow: hidden;
		overscroll-behavior: contain;
		background: rgb(0 0 0 / 50%);
	}
</style>
