export type HandbookLocation = { title: string; path: string };

export const handbookSortModes = ['asc', 'desc', 'custom'] as const;
export type HandbookSortMode = (typeof handbookSortModes)[number];

export type IndexedEntry = HandbookLocation & {
	kind: 'Folder' | 'Page';
	icon: LucideIconData | null;
	parents: HandbookLocation[];
};
import type { LucideIconData } from '@lucide/svelte';
