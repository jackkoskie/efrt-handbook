import type { LucideIconData } from '@lucide/svelte';
import iconNodes from 'lucide-static/icon-nodes.json' with { type: 'json' };

const nodes = iconNodes as unknown as Record<string, LucideIconData['node']>;

export const handbookIconNames = Object.keys(nodes).sort();

export function handbookIcon(name: string | null): LucideIconData | null {
	return name && Object.hasOwn(nodes, name) ? { name, node: nodes[name] } : null;
}
