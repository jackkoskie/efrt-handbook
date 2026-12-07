<script lang="ts">
	import { untrack } from 'svelte';
	import {
		imageAltLimit,
		imageDescriptionLimit,
		imageFormats,
		imageSourceLimit,
		imageUploadLimit,
		type ImageMetadata
	} from '#lib/handbook-image.js';
	import { inspectHandbookImage } from '#lib/inspect-handbook-image.js';

	let {
		image = null,
		savedUrl,
		disabled,
		dirty = $bindable(false)
	}: {
		image?: ImageMetadata | null;
		savedUrl?: string;
		disabled: boolean;
		dirty?: boolean;
	} = $props();

	const id = $props.id();
	const inputClass = 'w-full rounded border border-handbook-border bg-white px-3 py-2';
	let alt = $state(untrack(() => image?.alt ?? ''));
	let description = $state(untrack(() => image?.description ?? ''));
	let selected = $state<File>();
	let mode = $state<'original' | 'photo'>('original');
	let prepared = $state<{ file: File | Blob; width: number; height: number }>();
	let previewUrl = $state<string>();
	let busy = $state(false);
	let failure = $state('');
	let picker: HTMLInputElement;

	$effect(() => {
		dirty = !!selected || alt !== (image?.alt ?? '') || description !== (image?.description ?? '');
	});

	$effect(() => {
		const file = selected;
		const compress = mode === 'photo';
		prepared = undefined;
		failure = '';
		busy = !!file;
		if (!file) return;

		let cancelled = false;
		void prepare(file, compress).then(
			(result) => {
				if (cancelled) return;
				prepared = result;
				busy = false;
			},
			(error: unknown) => {
				if (cancelled) return;
				failure = error instanceof Error ? error.message : 'Could not prepare this image.';
				busy = false;
			}
		);
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		const file = prepared?.file;
		const url = file ? URL.createObjectURL(file) : undefined;
		previewUrl = url;
		return () => {
			if (url) URL.revokeObjectURL(url);
		};
	});

	async function prepare(source: File, compress: boolean) {
		if (source.size > imageSourceLimit) throw new Error('Choose an image up to 24 MB.');
		const { format, width, height } = inspectHandbookImage(
			new Uint8Array(await source.arrayBuffer())
		);
		const original = source.type === format ? source : source.slice(0, source.size, format);
		const bitmap = await createImageBitmap(original).catch(() => {
			throw new Error('This image could not be opened. Try exporting it again.');
		});
		let file = original;
		try {
			if (compress) {
				const canvas = document.createElement('canvas');
				canvas.width = bitmap.width;
				canvas.height = bitmap.height;
				const context = canvas.getContext('2d');
				if (context) {
					context.drawImage(bitmap, 0, 0);
					const webp = await encode(canvas, 'image/webp');
					if (webp && webp.size < file.size) file = webp;
					// JPEG has no alpha channel. Only try it for opaque images.
					if (format === 'image/jpeg' || isOpaque(context, canvas.width, canvas.height)) {
						const jpeg = await encode(canvas, 'image/jpeg');
						if (jpeg && jpeg.size < file.size) file = jpeg;
					}
				}
			}
		} finally {
			bitmap.close();
		}
		if (file.size > imageUploadLimit) {
			throw new Error(
				'The prepared image exceeds 8 MB. Try compressing it or choose a smaller file.'
			);
		}
		return file === original ? { file, width, height } : { file, ...(await dimensions(file)) };
	}

	function encode(canvas: HTMLCanvasElement, type: string) {
		return new Promise<Blob | null>((resolve) =>
			canvas.toBlob((blob) => resolve(blob?.type === type ? blob : null), type, 0.85)
		);
	}

	function isOpaque(context: CanvasRenderingContext2D, width: number, height: number) {
		for (let y = 0; y < height; y += 64) {
			const pixels = context.getImageData(0, y, width, Math.min(64, height - y)).data;
			for (let i = 3; i < pixels.length; i += 4) {
				if (pixels[i] !== 255) return false;
			}
		}
		return true;
	}

	async function dimensions(file: Blob) {
		const { width, height } = inspectHandbookImage(new Uint8Array(await file.arrayBuffer()));
		return { width, height };
	}

	export function addImage(fields: FormData) {
		if (busy || (selected && !prepared)) {
			picker.focus();
			return false;
		}
		fields.set('pageType', 'image');
		if (prepared) fields.set('imageFile', prepared.file, selected?.name);
		return true;
	}
</script>

<fieldset class="grid min-w-0 gap-3" {disabled}>
	<legend class="font-semibold">Page image</legend>
	<div class="grid gap-1">
		<label for={`${id}-file`}>{image ? 'Replace image (optional)' : 'Image file (required)'}</label>
		<p id={`${id}-hint`} class="text-sm text-handbook-muted">
			Still PNG, JPEG, or WebP. Up to 24 MB before compression, 8 MB to save.
		</p>
		<input
			id={`${id}-file`}
			bind:this={picker}
			type="file"
			class="w-full min-w-0 rounded-md text-sm text-handbook-muted file:me-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-background file:px-3 file:text-sm file:font-medium file:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary enabled:file:hover:bg-muted disabled:opacity-50 disabled:file:cursor-not-allowed"
			accept={imageFormats.join(',')}
			required={!image}
			aria-invalid={failure ? true : undefined}
			aria-describedby={`${id}-hint${failure ? ` ${id}-error` : ''}`}
			onchange={(event) => {
				selected = event.currentTarget.files?.[0];
			}}
		/>
		{#if image && selected}
			<button
				type="button"
				class="justify-self-start underline"
				onclick={() => {
					picker.value = '';
					selected = undefined;
				}}
			>
				Keep saved image
			</button>
		{/if}
	</div>
	<fieldset class="grid gap-1">
		<legend>Image quality</legend>
		<div class="flex flex-wrap gap-x-4">
			<div class="flex items-center gap-2">
				<input type="radio" id={`${id}-original`} bind:group={mode} value="original" />
				<label class="flex min-h-12 items-center" for={`${id}-original`}>Keep original</label>
			</div>
			<div class="flex items-center gap-2">
				<input type="radio" id={`${id}-photo`} bind:group={mode} value="photo" />
				<label class="flex min-h-12 items-center" for={`${id}-photo`}>Compress image</label>
			</div>
		</div>
		<p class="text-sm text-handbook-muted">
			Keep the original for diagrams and small text. Compression keeps the dimensions and preserves
			transparency.
		</p>
	</fieldset>
	<div class="grid gap-1">
		<label for={`${id}-alt`}>Alt text (required)</label>
		<input
			id={`${id}-alt`}
			class={inputClass}
			name="imageAlt"
			bind:value={alt}
			required
			maxlength={imageAltLimit}
		/>
	</div>
	<div class="grid gap-1">
		<label for={`${id}-description`}>Text equivalent (optional)</label>
		<p id={`${id}-description-hint`} class="text-sm text-handbook-muted">
			Describe details or transcribe labels that don't fit in the alt text.
		</p>
		<textarea
			id={`${id}-description`}
			class={inputClass}
			name="imageDescription"
			bind:value={description}
			rows="3"
			maxlength={imageDescriptionLimit}
			aria-describedby={`${id}-description-hint`}></textarea>
	</div>
	<p role="status">
		{#if busy}
			Preparing image…
		{:else if prepared}
			Preview · {prepared.file.type.split('/')[1].toUpperCase()} · {Math.ceil(
				prepared.file.size / 1024
			).toLocaleString()} KB
		{/if}
	</p>
	{#if failure}<p id={`${id}-error`} role="alert">{failure}</p>{/if}
	{#if previewUrl && prepared}
		<img
			class="mx-auto h-auto max-w-full"
			src={previewUrl}
			alt={alt || 'Selected image preview'}
			width={prepared.width}
			height={prepared.height}
		/>
	{:else if !selected && savedUrl && image}
		<img
			class="mx-auto h-auto max-w-full"
			src={savedUrl}
			alt={image.alt}
			width={image.width}
			height={image.height}
		/>
	{/if}
</fieldset>
