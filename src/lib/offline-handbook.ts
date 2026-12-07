export const offlineCopyHeader = 'x-efrt-offline-copy';

export type OfflineManifest = {
	version: string;
	revision: number;
	pages: string[];
	images: string[];
};

export function offlineCopyTag(version: string, revision: number) {
	return `${version}:${revision}`;
}

export type OfflineDownloadRequest = {
	type: 'download-handbook';
	retry: boolean;
};

export type OfflineDownloadStatus = 'downloading' | 'ready' | 'unavailable';
