type Entry = { slug: string; title: string; icon?: string };

export type FolderEntry = Entry & {
	kind: 'Folder';
	children: HandbookEntry[];
};

export type HandbookEntry = FolderEntry | (Entry & { kind: 'Page' });
export type IndexedEntry = {
	entry: HandbookEntry;
	path: string;
	parents: { title: string; path: string }[];
};

const rootFolders: FolderEntry[] = [
	{
		kind: 'Folder',
		slug: 'clinical-reference',
		title: 'Clinical Reference',
		icon: 'heart-pulse',
		children: [
			{ kind: 'Page', slug: 'reference-index', title: 'Sample Reference Index' },
			{
				kind: 'Folder',
				slug: 'quick-reference',
				title: 'Quick Reference',
				children: [{ kind: 'Page', slug: 'reference-card', title: 'Sample Reference Card' }]
			}
		]
	},
	{
		kind: 'Folder',
		slug: 'team-operations',
		title: 'Team Operations',
		children: [{ kind: 'Page', slug: 'team-directory', title: 'Sample Team Directory' }]
	},
	{
		kind: 'Folder',
		slug: 'equipment-and-supplies',
		title: 'Equipment & Supplies',
		icon: 'briefcase-medical',
		children: [{ kind: 'Page', slug: 'inventory', title: 'Sample Inventory' }]
	},
	{
		kind: 'Folder',
		slug: 'event-coverage',
		title: 'Event Coverage',
		children: [{ kind: 'Page', slug: 'event-brief', title: 'Sample Event Brief' }]
	},
	{
		kind: 'Folder',
		slug: 'training-resources',
		title: 'Training Resources',
		icon: 'book-open',
		children: [{ kind: 'Page', slug: 'training-schedule', title: 'Sample Training Schedule' }]
	}
];

export function listEntries(entries: HandbookEntry[], parents: IndexedEntry['parents'] = []) {
	const prefix = parents.at(-1)?.path;
	return entries.map((entry) => ({
		entry,
		path: prefix ? `${prefix}/${entry.slug}` : entry.slug,
		parents
	}));
}

function indexEntries(entries: IndexedEntry[]): IndexedEntry[] {
	return entries.flatMap((item) => {
		const { entry, path, parents } = item;
		return entry.kind === 'Folder'
			? [
					item,
					...indexEntries(listEntries(entry.children, [...parents, { title: entry.title, path }]))
				]
			: [item];
	});
}

export const searchIndex = indexEntries(listEntries(rootFolders));
