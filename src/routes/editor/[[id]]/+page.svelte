<script lang="ts">
	import { beforeNavigate, goto, refreshAll } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import HandbookPage from '#lib/components/handbook-page.svelte';
	import HandbookIconPicker from '#lib/components/handbook-icon-picker.svelte';
	import HandbookImageEditor from '#lib/components/handbook-image-editor.svelte';
	import HandbookVisualEditor from '#lib/components/handbook-visual-editor.svelte';
	import { imageVersion } from '#lib/handbook-image.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let title = $state(untrack(() => data.entry?.title ?? ''));
	let parentId = $state(untrack(() => data.entry?.parentId ?? ''));
	let hidden = $state(untrack(() => data.entry?.hidden ?? false));
	let icon = $state(untrack(() => data.entry?.icon ?? ''));
	let content = $state(untrack(() => data.entry?.content ?? ''));
	let visualSource = $state(untrack(() => data.entry?.content ?? ''));
	let mode = $state<'visual' | 'markdown' | 'preview'>('visual');
	let visual = $state<{ sync(): void }>();
	let visualNotice = $state('');
	let previewHtml = $state<string | null>(null);
	let sortMode = $state(untrack(() => data.sortMode));
	let customOrder = $state<string[]>(
		untrack(() => data.customOrder ?? data.children.map(({ id }) => id))
	);
	let createKind = $state<'Folder' | 'Page' | null>(null);
	let createPageType = $state<'text' | 'image'>('text');
	let entryImageDirty = $state(false);
	let createImageEditor = $state<{ addImage(fields: FormData): boolean }>();
	let entryImageEditor = $state<{ addImage(fields: FormData): boolean }>();
	let createTitle = $state('');
	let createIcon = $state('');
	let createHidden = $state(false);
	let message = $state('');
	let saved = $state('');
	let conflict = $state(false);
	let pending = $state(false);
	let ready = $state(false);
	let dialog: HTMLDialogElement;
	let confirmation = $state('');
	let confirmedForm: FormData | null = null;

	const editorUrl = (id?: string | null) => resolve('/editor/[[id]]', id ? { id } : {});
	const inputClass = 'w-full rounded border border-handbook-border bg-white px-3 py-2';
	const initialOrder = $derived(data.customOrder ?? data.children.map(({ id }) => id));
	const childrenById = $derived(new Map(data.children.map((child) => [child.id as string, child])));
	const children = $derived(
		(sortMode === 'custom' ? customOrder : data.alphabetical[sortMode]).flatMap((id) => {
			const child = childrenById.get(id);
			return child ? [child] : [];
		})
	);
	const entryDirty = $derived(
		data.entry !== null &&
			(title !== data.entry.title ||
				parentId !== (data.entry.parentId ?? '') ||
				hidden !== data.entry.hidden ||
				icon !== (data.entry.icon ?? '') ||
				content !== (data.entry.content ?? '') ||
				entryImageDirty)
	);
	const sortDirty = $derived(
		sortMode !== data.sortMode ||
			(sortMode === 'custom' && customOrder.join(',') !== initialOrder.join(','))
	);
	const createDirty = $derived(
		createKind !== null &&
			(createTitle.trim() !== '' ||
				createHidden ||
				createIcon !== '' ||
				(createKind === 'Page' && createPageType === 'image'))
	);
	let savedNavigation = false;

	$effect(() => {
		ready = true;
		const { entry, sortMode: savedSort } = data;
		title = entry?.title ?? '';
		parentId = entry?.parentId ?? '';
		hidden = entry?.hidden ?? false;
		icon = entry?.icon ?? '';
		const storedContent = entry?.content ?? '';
		content = storedContent;
		visualSource = storedContent;
		mode = 'visual';
		sortMode = savedSort;
		customOrder = initialOrder;
		visualNotice = '';
		createKind = null;
		createPageType = 'text';
		entryImageDirty = false;
		createTitle = '';
		createIcon = '';
		createHidden = false;
	});

	beforeNavigate(({ cancel, willUnload }) => {
		if (savedNavigation) return;
		visual?.sync();
		if (!entryDirty && !sortDirty && !createDirty) return;
		if (willUnload || !window.confirm('Leave without saving your changes?')) cancel();
	});

	function move(index: number, offset: number) {
		const changed = [...customOrder];
		const [id] = changed.splice(index, 1);
		changed.splice(index + offset, 0, id);
		customOrder = changed;
		saved = `${childrenById.get(id)?.title ?? 'Entry'} moved to position ${index + offset + 1}.`;
	}

	function selectSort(event: Event) {
		const next = (event.currentTarget as HTMLSelectElement).value as typeof sortMode;
		if (
			next === 'custom' &&
			!data.customOrder &&
			customOrder.join(',') === initialOrder.join(',')
		) {
			customOrder = children.map(({ id }) => id);
		}
		sortMode = next;
	}

	async function send(action: 'change' | 'preview', fields: FormData) {
		const response = await fetch(`?/${action}`, {
			method: 'POST',
			body: fields,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		return deserialize(await response.text());
	}

	async function change(fields: FormData) {
		if (pending) return;
		pending = true;
		message = '';
		saved = '';
		conflict = false;
		try {
			const result = await send('change', fields);
			if (result.type === 'success' && result.data?.saved) {
				const operation = fields.get('operation');
				savedNavigation = true;
				const destination = result.data.destination;
				if (destination === (data.entry?.id ?? null)) {
					await refreshAll();
				} else {
					await goto(editorUrl(typeof destination === 'string' ? destination : null));
				}
				saved = operation === 'delete' ? 'Deleted.' : 'Saved.';
			} else if (result.type === 'failure') {
				message =
					typeof result.data?.message === 'string'
						? result.data.message
						: 'The change could not be saved.';
				conflict = result.status === 409;
				if (result.data?.needsConfirmation) {
					confirmedForm = fields;
					confirmation = message;
					message = '';
					dialog.showModal();
				}
			} else {
				message = 'The change could not be saved. Reload in another tab to check the handbook.';
			}
		} catch {
			message = 'Could not reach the handbook. Your changes are still here.';
		} finally {
			savedNavigation = false;
			pending = false;
		}
	}

	function submit(event: SubmitEvent, operation: 'create' | 'save' | 'sort' | 'delete') {
		event.preventDefault();
		visual?.sync();
		if (pending) return;
		const fields = new FormData(event.currentTarget as HTMLFormElement);
		fields.set('operation', operation);
		fields.set('revision', String(data.revision));
		if (operation === 'create' && createImageEditor && !createImageEditor.addImage(fields)) return;
		if (operation === 'save' && entryImageEditor && !entryImageEditor.addImage(fields)) return;
		if (operation === 'save' && data.entry?.kind === 'Page') {
			if (content !== (data.entry.content ?? '')) fields.set('content', content);
			else if (data.entry.content !== null) fields.set('content', data.entry.content);
		}
		if (operation === 'sort') fields.set('order', customOrder.join(','));
		if (operation === 'delete') {
			confirmedForm = fields;
			confirmation = `Permanently delete “${data.entry?.title}”?`;
			dialog.showModal();
			return;
		}
		if (
			((operation !== 'save' && entryDirty) ||
				(operation !== 'sort' && sortDirty) ||
				(operation !== 'create' && createDirty)) &&
			!window.confirm('Discard changes in the other editor form?')
		)
			return;
		void change(fields);
	}

	async function switchMode(next: typeof mode) {
		visual?.sync();
		if (next === 'visual') {
			visualSource = content;
			visualNotice = '';
		}
		if (next !== 'preview') {
			mode = next;
			return;
		}
		if (pending) return;
		pending = true;
		message = '';
		const fields = new FormData();
		fields.set('content', content);
		try {
			const result = await send('preview', fields);
			if (result.type === 'success') {
				previewHtml = typeof result.data?.html === 'string' ? result.data.html : null;
				mode = 'preview';
			} else {
				message =
					result.type === 'failure' && typeof result.data?.message === 'string'
						? result.data.message
						: 'Preview unavailable.';
			}
		} catch {
			message = 'Could not reach the handbook to generate a preview.';
		} finally {
			pending = false;
		}
	}

	function confirm() {
		const fields = confirmedForm;
		dialog.close();
		if (fields) {
			fields.set('confirmed', 'yes');
			void change(fields);
		}
	}
</script>

<svelte:head><title>Edit handbook · UBC EFRT Handbook</title></svelte:head>

<nav aria-label="Editor navigation" class="flex flex-wrap gap-4 text-sm">
	<a class="underline" href={resolve('/')}>Public handbook</a>
	{#if data.entry}
		<a class="underline" href={editorUrl()}>Editor home</a>
		{#if data.entry.parentId}
			<a class="underline" href={editorUrl(data.entry.parentId)}>Parent folder</a>
		{/if}
	{/if}
</nav>

<h1 class="my-4 wrap-anywhere">{data.entry ? `Edit ${data.entry.title}` : 'Edit handbook'}</h1>

{#if data.entry?.hidden || data.entry?.hiddenByParent}
	<p class="mb-4 font-semibold">{data.entry.hidden ? 'Hidden' : 'Hidden by parent'}</p>
{/if}
<p role="status" class="mb-2">{saved}</p>
<noscript><p>Enable JavaScript to edit the handbook.</p></noscript>
{#if message}
	<p role="alert" class="mb-3 rounded border border-handbook-border bg-white p-3">{message}</p>
	{#if conflict}
		<a class="underline" href={editorUrl(data.entry?.id)} target="_blank" rel="noopener">
			Open latest version in a new tab
		</a>
	{/if}
{/if}

{#if data.entry}
	<form
		method="POST"
		action="?/change"
		enctype="multipart/form-data"
		class="grid gap-4"
		onsubmit={(event) => submit(event, 'save')}
	>
		<input type="hidden" name="kind" value={data.entry.kind} />
		<fieldset disabled={pending} class="grid gap-4">
			<legend class="sr-only">Entry information</legend>
			<label class="grid gap-1">
				{data.entry.kind === 'Folder' ? 'Folder name' : 'Page title'}
				<input class={inputClass} name="title" bind:value={title} required maxlength="160" />
			</label>
			<HandbookIconPicker
				kind={data.entry.kind}
				initialPreview={data.entry.iconPreview}
				bind:value={icon}
				disabled={pending || !ready}
			/>
			<label class="grid gap-1">
				Parent folder
				<select
					class={inputClass}
					name="parentId"
					bind:value={parentId}
					required={data.entry.kind === 'Page'}
				>
					{#if data.entry.kind === 'Folder'}<option value="">Handbook home</option>{/if}
					{#each data.folderChoices as folder (folder.id)}
						<option value={folder.id}>{folder.label}{folder.hidden ? ' (hidden)' : ''}</option>
					{/each}
				</select>
			</label>
			<div class="flex items-center gap-2">
				<Checkbox
					id="entry-hidden"
					name="hidden"
					value="on"
					bind:checked={hidden}
					disabled={pending}
				/>
				<label for="entry-hidden" class="flex min-h-11 items-center">
					{data.entry.kind === 'Folder'
						? 'Hide this folder and its descendants from readers'
						: 'Hide this page from readers'}
				</label>
			</div>
		</fieldset>
		{#if data.entry.image}
			{#key data.revision}
				<HandbookImageEditor
					bind:this={entryImageEditor}
					bind:dirty={entryImageDirty}
					image={data.entry.image}
					savedUrl={resolve('/editor/image/[id]/[version]', {
						id: data.entry.id,
						version: imageVersion(data.entry.image.key)
					})}
					disabled={pending}
				/>
			{/key}
		{:else if data.entry.kind === 'Page'}
			<section aria-labelledby="page-content">
				<h2 id="page-content" class="mb-2">Page content</h2>
				<div class="mb-2 flex flex-wrap gap-2">
					{#each [['visual', 'Visual'], ['markdown', 'Markdown'], ['preview', 'Preview']] as [value, label] (value)}
						<Button
							type="button"
							variant={mode === value ? 'default' : 'outline'}
							disabled={pending}
							aria-pressed={mode === value}
							onclick={() => void switchMode(value as typeof mode)}
						>
							{label}
						</Button>
					{/each}
				</div>
				{#if visualNotice}<p role="status" class="mb-2">{visualNotice}</p>{/if}
				{#if mode === 'visual'}
					<div class="min-w-0 rounded border border-handbook-border" inert={pending}>
						{#key visualSource}
							<HandbookVisualEditor
								bind:this={visual}
								initial={visualSource}
								oninput={(value: string) => {
									content = value;
								}}
								onunavailable={(reason: string) => {
									visualNotice = reason;
									mode = 'markdown';
								}}
							/>
						{/key}
					</div>
				{:else if mode === 'markdown'}
					<label class="grid gap-1">
						Markdown source
						<textarea
							class={`${inputClass} font-mono`}
							rows="16"
							bind:value={content}
							disabled={pending}></textarea>
					</label>
				{:else}
					<div class="rounded border border-handbook-border bg-white p-4">
						<HandbookPage {title} html={previewHtml} />
					</div>
				{/if}
			</section>
		{/if}
		<div><Button type="submit" disabled={pending || !ready}>Save changes</Button></div>
	</form>
{/if}

{#if data.entry?.kind !== 'Page'}
	<section class="my-6 border-t border-handbook-border pt-4" aria-labelledby="folder-contents">
		<h2 id="folder-contents">Folder contents</h2>
		<form
			method="POST"
			action="?/change"
			class="mt-3 grid gap-3"
			onsubmit={(event) => submit(event, 'sort')}
		>
			<label class="grid gap-1">
				Sort order
				<select
					name="sortMode"
					class={inputClass}
					value={sortMode}
					onchange={selectSort}
					disabled={pending}
				>
					<option value="asc">Title A–Z</option>
					<option value="desc">Title Z–A</option>
					<option value="custom">Custom</option>
				</select>
			</label>
			{#if children.length}
				<ol class="divide-y divide-handbook-border rounded border border-handbook-border bg-white">
					{#each children as child, index (child.id)}
						<li
							class="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-2 p-2 sm:grid-cols-[4rem_minmax(0,1fr)_max-content]"
						>
							<small class="text-handbook-muted">{child.kind}</small>
							<div class="min-w-0 wrap-anywhere">
								<a class="underline" href={editorUrl(child.id)}>{child.title}</a>
								{#if child.hidden || child.hiddenByParent}
									<small class="ms-2 text-handbook-muted">
										{child.hidden ? 'Hidden' : 'Hidden by parent'}
									</small>
								{/if}
							</div>
							{#if sortMode === 'custom'}
								<div class="col-start-2 flex flex-wrap gap-1 sm:col-start-3">
									<Button
										type="button"
										variant="outline"
										aria-disabled={pending || index === 0}
										aria-label={`Move ${child.title} up`}
										onclick={() => {
											if (!pending && index > 0) move(index, -1);
										}}
									>
										Move up
									</Button>
									<Button
										type="button"
										variant="outline"
										aria-disabled={pending || index === children.length - 1}
										aria-label={`Move ${child.title} down`}
										onclick={() => {
											if (!pending && index < children.length - 1) move(index, 1);
										}}
									>
										Move down
									</Button>
								</div>
							{/if}
						</li>
					{/each}
				</ol>
			{:else}
				<p>This folder is empty.</p>
			{/if}
			<div><Button type="submit" disabled={pending || !ready}>Save sort order</Button></div>
		</form>
		<div class="mt-4 flex flex-wrap gap-2">
			<Button
				type="button"
				variant="outline"
				disabled={pending}
				onclick={() => {
					createKind = 'Folder';
				}}
			>
				New folder
			</Button>
			{#if data.entry}
				<Button
					type="button"
					variant="outline"
					disabled={pending}
					onclick={() => {
						createKind = 'Page';
					}}
				>
					New page
				</Button>
			{/if}
		</div>
		{#if createKind}
			<form
				method="POST"
				action="?/change"
				enctype="multipart/form-data"
				class="mt-3 grid gap-3 rounded border border-handbook-border bg-white p-3"
				onsubmit={(event) => submit(event, 'create')}
			>
				<input type="hidden" name="kind" value={createKind} />
				<input type="hidden" name="parentId" value={data.entry?.id ?? ''} />
				{#if createKind === 'Page'}
					<fieldset disabled={pending}>
						<legend>Page type</legend>
						<div class="flex flex-wrap gap-x-4">
							<div class="flex items-center gap-2">
								<input
									id="create-text-page"
									type="radio"
									name="pageType"
									value="text"
									bind:group={createPageType}
								/>
								<label class="flex min-h-12 items-center" for="create-text-page">Text</label>
							</div>
							<div class="flex items-center gap-2">
								<input
									id="create-image-page"
									type="radio"
									name="pageType"
									value="image"
									bind:group={createPageType}
								/>
								<label class="flex min-h-12 items-center" for="create-image-page">Image</label>
							</div>
						</div>
					</fieldset>
				{/if}
				<label class="grid gap-1">
					{createKind === 'Folder' ? 'New folder name' : 'New page title'}
					<input
						class={inputClass}
						name="title"
						bind:value={createTitle}
						required
						maxlength="160"
						disabled={pending}
					/>
				</label>
				<HandbookIconPicker
					kind={createKind}
					bind:value={createIcon}
					disabled={pending || !ready}
				/>
				<div class="flex items-center gap-2">
					<Checkbox
						id="create-hidden"
						name="hidden"
						value="on"
						bind:checked={createHidden}
						disabled={pending}
					/>
					<label for="create-hidden" class="flex min-h-11 items-center">Create as hidden</label>
				</div>
				{#if createKind === 'Page' && createPageType === 'image'}
					<HandbookImageEditor bind:this={createImageEditor} disabled={pending} />
				{/if}
				<div class="flex gap-2">
					<Button type="submit" disabled={pending || !ready}>
						Create {createKind.toLowerCase()}
					</Button>
					<Button
						type="button"
						variant="outline"
						disabled={pending}
						onclick={() => {
							createKind = null;
							createPageType = 'text';
							createTitle = '';
							createIcon = '';
							createHidden = false;
						}}
					>
						Cancel
					</Button>
				</div>
			</form>
		{/if}
	</section>
{/if}

{#if data.entry && (data.entry.kind === 'Page' || !data.children.length)}
	<form method="POST" action="?/change" class="my-4" onsubmit={(event) => submit(event, 'delete')}>
		<Button type="submit" variant="outline" disabled={pending || !ready}>
			Delete {data.entry.kind.toLowerCase()}
		</Button>
	</form>
{/if}

<dialog
	bind:this={dialog}
	aria-labelledby="editor-confirm-title"
	onclose={() => {
		confirmedForm = null;
	}}
	class="m-auto max-w-[min(26rem,calc(100%-2rem))] rounded border border-handbook-border bg-white p-5 text-handbook-navy"
>
	<h1 id="editor-confirm-title" class="mb-3 text-xl">Confirm change</h1>
	<p class="mb-4">{confirmation}</p>
	<div class="flex gap-2">
		<Button type="button" variant="outline" autofocus onclick={() => dialog.close()}>Cancel</Button>
		<Button type="button" onclick={confirm}>Confirm</Button>
	</div>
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
