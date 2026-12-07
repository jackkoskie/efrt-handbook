import MarkdownIt from 'markdown-it';
import container from 'markdown-it-container';

const markdown = new MarkdownIt({ html: false });

markdown.core.ruler.after('block', 'handbook_heading_levels', ({ tokens }) => {
	// The page title supplies the document's h1. Keep the relative levels in Markdown documents
	// that start their own heading hierarchy at h1.
	if (!tokens.some((token) => token.type === 'heading_open' && token.tag === 'h1')) return;

	for (const token of tokens) {
		if (token.type === 'heading_open' || token.type === 'heading_close') {
			token.tag = `h${Math.min(Number(token.tag.slice(1)) + 1, 6)}`;
		}
	}
});

markdown.renderer.rules.table_open = () =>
	'<div class="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-handbook-navy" tabindex="0" role="region" aria-label="Markdown table">\n<table>\n';
markdown.renderer.rules.table_close = () => '</table>\n</div>\n';

// The container plugin's types use the older CommonJS MarkdownIt declaration.
const addContainer = container as unknown as (
	parser: typeof markdown,
	name: string,
	options: NonNullable<Parameters<typeof container>[2]>
) => void;

for (const [kind, title] of Object.entries({
	note: 'Note',
	tip: 'Tip',
	important: 'Important',
	warning: 'Warning',
	caution: 'Caution'
})) {
	const header = new RegExp(`^${kind}(?:\\[(.*)\\])?$`);
	addContainer(markdown, kind, {
		validate: (info) => header.test(info.trim()),
		render(tokens, index) {
			const token = tokens[index];
			if (token.nesting === -1) return '</aside>\n';

			const label = header.exec(token.info.trim())?.[1] || title;
			return `<aside class="my-4 rounded-md border border-handbook-border bg-white p-4" aria-label="${markdown.utils.escapeHtml(title)}"><p class="mt-0 mb-2 font-semibold">${markdown.utils.escapeHtml(label)}</p>\n`;
		}
	});
}

export function renderHandbookMarkdown(content: string): string {
	return markdown.render(content);
}

export function getHandbookMarkdownLinks(content: string): string[] {
	return markdown.parse(content, {}).flatMap(
		(token) =>
			token.children?.flatMap((child) => {
				const href = child.type === 'link_open' && child.attrGet('href');
				return typeof href === 'string' && href ? [href] : [];
			}) ?? []
	);
}
