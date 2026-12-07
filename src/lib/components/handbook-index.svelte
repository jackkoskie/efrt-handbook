<script lang="ts">
	import { resolve } from '$app/paths';
	import { ChevronRight, FileText, Folder, Icon } from '@lucide/svelte';
	import type { IndexedEntry } from '#lib/handbook.js';

	let { entries, showLocation = false }: { entries: IndexedEntry[]; showLocation?: boolean } =
		$props();

	const rowClass = 'flex min-h-14 items-center gap-3 px-3.5 py-2.5 wrap-break-word';
</script>

{#snippet label({ icon, kind, title, parents }: IndexedEntry)}
	{@const DefaultIcon = kind === 'Page' ? FileText : Folder}
	{#if icon}
		<Icon {icon} class="flex-none" size={20} aria-hidden="true" />
	{:else}
		<DefaultIcon class="flex-none" size={20} aria-hidden="true" />
	{/if}
	<span class="min-w-0">
		{title}
		{#if showLocation}
			<small class="block text-[0.875rem] font-normal text-handbook-muted">
				{kind}{#if parents.length}{` · ${parents.map(({ title }) => title).join(' / ')}`}{/if}
			</small>
		{/if}
	</span>
{/snippet}

<ul
	class="rounded-[0.375rem] border border-handbook-border bg-white [&>li+li]:border-t [&>li+li]:border-handbook-border"
	role="list"
>
	{#each entries as item (item.path)}
		<li>
			<a
				class={[rowClass, 'hover:bg-[#edf2f8]', item.kind === 'Folder' && 'font-semibold']}
				href={resolve('/[...path]', { path: item.path })}
			>
				{@render label(item)}
				<ChevronRight class="ms-auto flex-none" size={18} aria-hidden="true" />
			</a>
		</li>
	{:else}
		<li class={[rowClass, 'text-handbook-muted']}>Nothing has been added here yet.</li>
	{/each}
</ul>
