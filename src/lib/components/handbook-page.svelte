<script lang="ts">
	let { title, html }: { title: string; html: string | null } = $props();
</script>

<article aria-labelledby="handbook-page-title">
	<h1 id="handbook-page-title" class="my-3 wrap-anywhere">{title}</h1>

	{#if html}
		<div class="prose wrap-anywhere text-inherit prose-a:text-handbook-navy">
			<!-- The server renderer disables raw HTML and escapes custom callout labels. -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html html}
		</div>
	{:else}
		<p class="text-handbook-muted">This page has no content yet.</p>
	{/if}
</article>
