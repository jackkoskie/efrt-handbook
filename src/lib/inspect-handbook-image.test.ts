import { describe, expect, it } from 'vitest';
import { inspectHandbookImage } from './inspect-handbook-image.js';

const png = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGPkUbJgYGBgYAAAArAAaE1TlhoAAAAASUVORK5CYII=',
	'base64'
);
const webp = Buffer.from(
	'UklGRk4AAABXRUJQVlA4WAoAAAAQAAAAAQAAAAAAQUxQSAMAAAAAAAAAVlA4ICQAAABQAQCdASoCAAEAAUAmJQBOgC6gAP77LkvF3YjjJ4dVU9ffoAA=',
	'base64'
);

describe('handbook image validation', () => {
	it('identifies the actual raster format and dimensions', () => {
		expect(inspectHandbookImage(png)).toEqual({ format: 'image/png', width: 2, height: 1 });
		expect(inspectHandbookImage(webp)).toEqual({ format: 'image/webp', width: 2, height: 1 });
	});

	it('rejects animation chunks without treating chunk names inside payloads as animation', () => {
		const animationChunk = Buffer.from('000000086163544c000000020000000000000000', 'hex');
		const metadataChunk = Buffer.from('0000000866455874414e494d6163544c00000000', 'hex');
		const insertChunk = (chunk: Buffer) =>
			Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
		expect(() => inspectHandbookImage(insertChunk(animationChunk))).toThrow('Animated');
		expect(inspectHandbookImage(insertChunk(metadataChunk)).format).toBe('image/png');

		const animatedWebP = Buffer.from(webp);
		animatedWebP[20] |= 2;
		expect(() => inspectHandbookImage(animatedWebP)).toThrow('Animated');
	});

	it('rejects truncated payloads and oversized dimensions', () => {
		expect(() => inspectHandbookImage(png.subarray(0, -12))).toThrow('complete');
		expect(() => inspectHandbookImage(webp.subarray(0, -1))).toThrow('Invalid WebP length');
		const oversized = Buffer.from(png);
		oversized.writeUInt32BE(8193, 16);
		expect(() => inspectHandbookImage(oversized)).toThrow('8192 pixels per side');
	});
});
