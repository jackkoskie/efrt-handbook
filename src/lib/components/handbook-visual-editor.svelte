<script lang="ts">
	import { onMount } from 'svelte';

	let {
		initial,
		oninput,
		onunavailable
	}: {
		initial: string;
		oninput: (markdown: string) => void;
		onunavailable: (reason: string) => void;
	} = $props();

	let root: HTMLDivElement;
	let ready = $state(false);
	let nativeFocusGroup = $state(false);
	let active = $state(0);
	let pressed = $state<string[]>([]);
	let controls = $state<{ label: string; toggle?: boolean; run: () => void }[]>([]);
	let readMarkdown: (() => string) | undefined;

	export function sync() {
		if (readMarkdown) oninput(readMarkdown());
	}

	function moveFocus(event: KeyboardEvent) {
		if (nativeFocusGroup) return;
		const buttons = [...(event.currentTarget as HTMLElement).querySelectorAll('button')];
		const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
		const count = buttons.length;
		let next: number;
		switch (event.key) {
			case 'ArrowRight':
				next = (index + 1) % count;
				break;
			case 'ArrowLeft':
				next = (index + count - 1) % count;
				break;
			case 'Home':
				next = 0;
				break;
			case 'End':
				next = count - 1;
				break;
			default:
				return;
		}
		event.preventDefault();
		buttons[next]?.focus();
	}

	onMount(() => {
		let destroyEditor: (() => void) | undefined;
		let cancelled = false;
		nativeFocusGroup = 'focusGroup' in HTMLElement.prototype;
		const start = async () => {
			const [{ Crepe }, core, common, gfm, link, { renderHandbookMarkdown }] = await Promise.all([
				import('@milkdown/crepe'),
				import('@milkdown/kit/core'),
				import('@milkdown/kit/preset/commonmark'),
				import('@milkdown/kit/preset/gfm'),
				import('@milkdown/kit/component/link-tooltip'),
				import('#lib/handbook-markdown.js'),
				import('@milkdown/crepe/theme/common/style.css'),
				import('@milkdown/crepe/theme/frame.css')
			]);
			if (cancelled) return;
			const instance = new Crepe({
				root,
				defaultValue: initial,
				features: {
					[Crepe.Feature.Toolbar]: false,
					[Crepe.Feature.BlockEdit]: false,
					[Crepe.Feature.ImageBlock]: false,
					[Crepe.Feature.Latex]: false
				}
			});
			instance.editor.config((ctx) => {
				ctx.update(core.editorViewOptionsCtx, (options) => ({
					...options,
					attributes: { role: 'textbox', 'aria-label': 'Page content', 'aria-multiline': 'true' }
				}));
			});
			await instance.create();
			if (cancelled) {
				await instance.destroy();
				return;
			}
			destroyEditor = () => {
				void instance.destroy();
			};
			const baseline = instance.getMarkdown();
			readMarkdown = () => {
				const markdown = instance.getMarkdown();
				return markdown === baseline ? initial : markdown;
			};
			// Compare rendered semantics, rather than spacing or delimiter style. This also
			// catches handbook callouts and any table attributes lost by the visual editor.
			if (renderHandbookMarkdown(initial) !== renderHandbookMarkdown(baseline)) {
				onunavailable(
					'This page contains Markdown the visual editor cannot preserve. Edit it in Markdown mode.'
				);
				return;
			}
			function update() {
				instance.editor.action((ctx) => {
					const { state } = ctx.get(core.editorViewCtx);
					const marks = state.storedMarks ?? state.selection.$from.marks();
					pressed = (
						[
							['Bold', common.strongSchema.type(ctx)],
							['Italic', common.emphasisSchema.type(ctx)],
							['Inline code', common.inlineCodeSchema.type(ctx)]
						] as const
					).flatMap(([label, type]) =>
						marks.some((mark) => mark.type === type) ||
						state.doc.rangeHasMark(state.selection.from, state.selection.to, type)
							? [label]
							: []
					);
				});
			}
			instance.on((listener) => {
				listener.markdownUpdated((_ctx, markdown) => {
					if (!cancelled) oninput(markdown === baseline ? initial : markdown);
				});
				listener.selectionUpdated(update);
				listener.updated(update);
			});
			controls = [
				...['Paragraph', 'Heading 2', 'Heading 3'].map((label, index) => ({
					label,
					run: () =>
						instance.editor.action((ctx) => {
							ctx.get(core.commandsCtx).call(common.setBlockTypeCommand.key, {
								nodeType: index ? common.headingSchema.type(ctx) : common.paragraphSchema.type(ctx),
								attrs: index ? { level: index + 1 } : undefined
							});
						})
				})),
				...(
					[
						['Bold', common.toggleStrongCommand],
						['Italic', common.toggleEmphasisCommand],
						['Inline code', common.toggleInlineCodeCommand]
					] as const
				).map(([label, command]) => ({
					label,
					toggle: true,
					run: () =>
						instance.editor.action((ctx) => {
							ctx.get(core.commandsCtx).call(command.key);
						})
				})),
				...(
					[
						['Bulleted list', common.bulletListSchema],
						['Numbered list', common.orderedListSchema],
						['Quote', common.blockquoteSchema]
					] as const
				).map(([label, schema]) => ({
					label,
					run: () =>
						instance.editor.action((ctx) => {
							ctx.get(core.commandsCtx).call(common.wrapInBlockTypeCommand.key, {
								nodeType: schema.type(ctx)
							});
						})
				})),
				{
					label: 'Code block',
					run: () =>
						instance.editor.action((ctx) => {
							ctx.get(core.commandsCtx).call(common.setBlockTypeCommand.key, {
								nodeType: common.codeBlockSchema.type(ctx)
							});
						})
				},
				{
					label: 'Link',
					run: () =>
						instance.editor.action((ctx) => {
							ctx.get(core.commandsCtx).call(link.toggleLinkCommand.key);
						})
				},
				{
					label: 'Table',
					run: () =>
						instance.editor.action((ctx) => {
							const view = ctx.get(core.editorViewCtx);
							view.dispatch(view.state.tr.replaceSelectionWith(gfm.createTable(ctx, 3, 2)));
						})
				}
			];
			update();
			ready = true;
		};
		void start().catch(() => {
			if (!cancelled)
				onunavailable('The visual editor could not open. You can still edit the Markdown.');
		});
		return () => {
			cancelled = true;
			destroyEditor?.();
		};
	});
</script>

{#if ready}
	<div
		role="toolbar"
		aria-label="Text formatting"
		{...{ focusgroup: 'toolbar wrap' }}
		class="flex flex-wrap gap-1 border-b border-handbook-border bg-white p-2"
		onkeydown={moveFocus}
	>
		{#each controls as control, index (control.label)}
			<button
				type="button"
				class="min-h-10 rounded border border-handbook-border px-2 aria-pressed:bg-handbook-navy aria-pressed:text-white"
				aria-pressed={control.toggle ? pressed.includes(control.label) : undefined}
				tabindex={nativeFocusGroup ? undefined : active === index ? 0 : -1}
				onfocus={() => {
					active = index;
				}}
				onmousedown={(event) => event.preventDefault()}
				onclick={() => {
					control.run();
					sync();
				}}
			>
				{control.label}
			</button>
		{/each}
	</div>
{:else}
	<p role="status">Loading visual editor…</p>
{/if}
<div bind:this={root} class="overflow-x-auto bg-white" hidden={!ready}></div>
