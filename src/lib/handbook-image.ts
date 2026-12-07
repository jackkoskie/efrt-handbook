export const imageFormats = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type ImageFormat = (typeof imageFormats)[number];
export const imageUploadLimit = 8 * 1024 * 1024;
export const imageSourceLimit = 24 * 1024 * 1024;
export const imageAltLimit = 500;
export const imageDescriptionLimit = 12_000;
export const publicImageDirectory = 'handbook-images';

export function imageVersion(key: string) {
	return key.slice('images/'.length);
}

export type ImageDimensions = { width: number; height: number };
export type ImageMetadata = ImageDimensions & {
	key: string;
	format: ImageFormat;
	alt: string;
	description: string;
};
