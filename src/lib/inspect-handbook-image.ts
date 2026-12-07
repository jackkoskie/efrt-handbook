import { imageSize } from 'image-size';
import type { ImageFormat } from './handbook-image.js';

const formats = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;

function checkChunks(bytes: Uint8Array, png: boolean) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const imageChunk = png ? 'IDAT' : null;
	let foundImage = false;
	let offset = png ? 8 : 12;
	if (!png && view.getUint32(4, true) !== bytes.length - 8) throw new Error('Invalid WebP length');

	while (offset + (png ? 12 : 8) <= bytes.length) {
		const nameOffset = offset + (png ? 4 : 0);
		const name = String.fromCharCode(...bytes.subarray(nameOffset, nameOffset + 4));
		const size = view.getUint32(offset + (png ? 0 : 4), !png);
		const end = offset + size + (png ? 12 : 8 + (size % 2));
		if (end > bytes.length) break;
		if (
			name === 'acTL' ||
			name === 'fcTL' ||
			name === 'fdAT' ||
			name === 'ANIM' ||
			name === 'ANMF'
		) {
			throw new Error('Choose a still image. Animated images are not supported.');
		}
		if (name === 'VP8X' && size === 10 && (bytes[offset + 8] & 2) !== 0) {
			throw new Error('Choose a still image. Animated images are not supported.');
		}
		if (png && name === 'IEND' && size === 0 && end === bytes.length && foundImage) return;
		if (size && (name === imageChunk || (!png && (name === 'VP8 ' || name === 'VP8L')))) {
			if (!png && foundImage) break;
			foundImage = true;
		}
		offset = end;
	}
	if (!png && foundImage && offset === bytes.length) return;
	throw new Error('Choose a complete PNG, JPEG, or WebP image.');
}

export function inspectHandbookImage(bytes: Uint8Array) {
	let info: ReturnType<typeof imageSize>;
	try {
		info = imageSize(bytes);
	} catch {
		throw new Error('Choose a valid PNG, JPEG, or WebP image.');
	}
	if (!info.type || !Object.hasOwn(formats, info.type)) {
		throw new Error('Choose a PNG, JPEG, or WebP image.');
	}
	const format: ImageFormat = formats[info.type as keyof typeof formats];
	const { width, height, orientation } = info;
	if (!width || !height || width > 8192 || height > 8192 || width * height > 24_000_000) {
		throw new Error('Choose an image up to 8192 pixels per side and 24 megapixels total.');
	}
	if (format === 'image/jpeg') {
		if (bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) {
			throw new Error('Choose a complete JPEG image.');
		}
	} else {
		checkChunks(bytes, format === 'image/png');
	}
	return orientation && orientation >= 5 && orientation <= 8
		? { format, width: height, height: width }
		: { format, width, height };
}
