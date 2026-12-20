import {
	CHAT_IMAGE_DATA_MAX_CHARS,
	CHAT_IMAGE_MAX_BYTES,
	CHAT_IMAGE_MAX_EDGE_PX,
	CHAT_IMAGE_MIMES
} from '../protocol/constants';
import type { ChatImageEvent } from '../protocol/schemas';

export type PreparedChatImage = ChatImageEvent['image'];

export type PrepareImageError = 'invalid_image' | 'image_too_large';

export type PrepareImageResult =
	{ ok: true; image: PreparedChatImage } | { ok: false; code: PrepareImageError };

const ALLOWED = new Set<string>(CHAT_IMAGE_MIMES);

function sniffMime(bytes: Uint8Array): string | null {
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return 'image/jpeg';
	}
	if (
		bytes.length >= 8 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47 &&
		bytes[4] === 0x0d &&
		bytes[5] === 0x0a &&
		bytes[6] === 0x1a &&
		bytes[7] === 0x0a
	) {
		return 'image/png';
	}
	if (
		bytes.length >= 6 &&
		bytes[0] === 0x47 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x38 &&
		(bytes[4] === 0x37 || bytes[4] === 0x39) &&
		bytes[5] === 0x61
	) {
		return 'image/gif';
	}
	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return 'image/webp';
	}
	return null;
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk) {
		const slice = bytes.subarray(i, i + chunk);
		binary += String.fromCharCode(...slice);
	}
	return btoa(binary);
}

function fitSize(
	width: number,
	height: number,
	maxEdge: number
): { width: number; height: number } {
	if (width <= maxEdge && height <= maxEdge) return { width, height };
	const scale = maxEdge / Math.max(width, height);
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale))
	};
}

async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
	return await createImageBitmap(blob);
}

async function canvasEncode(
	bitmap: ImageBitmap,
	mime: 'image/jpeg' | 'image/webp',
	quality: number,
	maxEdge: number
): Promise<Blob | null> {
	const size = fitSize(bitmap.width, bitmap.height, maxEdge);
	const canvas = document.createElement('canvas');
	canvas.width = size.width;
	canvas.height = size.height;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	ctx.drawImage(bitmap, 0, 0, size.width, size.height);
	return await new Promise<Blob | null>((resolve) => {
		canvas.toBlob((result) => resolve(result), mime, quality);
	});
}

async function encodeStatic(bytes: Uint8Array, mime: string): Promise<PrepareImageResult> {
	const sourceBlob = new Blob([new Uint8Array(bytes)], { type: mime });
	let bitmap: ImageBitmap;
	try {
		bitmap = await loadBitmap(sourceBlob);
	} catch {
		return { ok: false, code: 'invalid_image' };
	}
	try {
		const targetMime: 'image/jpeg' | 'image/webp' =
			mime === 'image/png' ? 'image/webp' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
		const attempts: Array<{ mime: 'image/jpeg' | 'image/webp'; quality: number; edge: number }> = [
			{ mime: targetMime, quality: 0.86, edge: CHAT_IMAGE_MAX_EDGE_PX },
			{ mime: targetMime, quality: 0.78, edge: CHAT_IMAGE_MAX_EDGE_PX },
			{ mime: 'image/jpeg', quality: 0.76, edge: CHAT_IMAGE_MAX_EDGE_PX },
			{ mime: 'image/jpeg', quality: 0.68, edge: 1024 },
			{ mime: 'image/jpeg', quality: 0.6, edge: 800 }
		];
		for (const attempt of attempts) {
			const blob = await canvasEncode(bitmap, attempt.mime, attempt.quality, attempt.edge);
			if (!blob) continue;
			if (blob.size > CHAT_IMAGE_MAX_BYTES) continue;
			const outBytes = new Uint8Array(await blob.arrayBuffer());
			const data = bytesToBase64(outBytes);
			if (data.length > CHAT_IMAGE_DATA_MAX_CHARS) continue;
			const size = fitSize(bitmap.width, bitmap.height, attempt.edge);
			return {
				ok: true,
				image: {
					mime: attempt.mime,
					data,
					width: size.width,
					height: size.height
				}
			};
		}
		return { ok: false, code: 'image_too_large' };
	} finally {
		bitmap.close();
	}
}

function sanitizeName(name: string | undefined): string | undefined {
	if (!name) return undefined;
	const trimmed = name.trim().slice(0, 120);
	return trimmed || undefined;
}

export async function prepareChatImage(file: File): Promise<PrepareImageResult> {
	const declared = file.type.toLowerCase();
	if (declared && !ALLOWED.has(declared)) return { ok: false, code: 'invalid_image' };
	const bytes = new Uint8Array(await file.arrayBuffer());
	const sniffed = sniffMime(bytes);
	if (!sniffed || !ALLOWED.has(sniffed)) return { ok: false, code: 'invalid_image' };
	if (declared && declared !== sniffed) {
		// Trust bytes over extension/MIME label.
	}

	// Animated GIF/WebP: do not canvas-reencode (would lose animation). Allow only pass-through.
	if (sniffed === 'image/gif') {
		if (bytes.byteLength > CHAT_IMAGE_MAX_BYTES) return { ok: false, code: 'image_too_large' };
		const data = bytesToBase64(bytes);
		if (data.length > CHAT_IMAGE_DATA_MAX_CHARS) return { ok: false, code: 'image_too_large' };
		const bitmap = await loadBitmap(new Blob([new Uint8Array(bytes)], { type: sniffed })).catch(
			() => null
		);
		const width = bitmap?.width ?? 1;
		const height = bitmap?.height ?? 1;
		bitmap?.close();
		if (width > CHAT_IMAGE_MAX_EDGE_PX || height > CHAT_IMAGE_MAX_EDGE_PX) {
			return { ok: false, code: 'image_too_large' };
		}
		return {
			ok: true,
			image: { mime: 'image/gif', data, width, height, name: sanitizeName(file.name) }
		};
	}

	// For static images (and WebP that may be animated - rare; we accept re-encode tradeoff for large files)
	// If already small enough and within dimensions, keep original bytes for jpeg/webp/png.
	if (bytes.byteLength <= CHAT_IMAGE_MAX_BYTES) {
		const bitmap = await loadBitmap(new Blob([new Uint8Array(bytes)], { type: sniffed })).catch(
			() => null
		);
		if (bitmap) {
			const { width, height } = bitmap;
			bitmap.close();
			if (width <= CHAT_IMAGE_MAX_EDGE_PX && height <= CHAT_IMAGE_MAX_EDGE_PX) {
				const data = bytesToBase64(bytes);
				if (data.length <= CHAT_IMAGE_DATA_MAX_CHARS) {
					return {
						ok: true,
						image: {
							mime: sniffed as PreparedChatImage['mime'],
							data,
							width,
							height,
							name: sanitizeName(file.name)
						}
					};
				}
			}
		}
	}

	const result = await encodeStatic(bytes, sniffed);
	if (result.ok) {
		return { ok: true, image: { ...result.image, name: sanitizeName(file.name) } };
	}
	return result;
}

export function chatImageDataUrl(image: { mime: string; data: string }): string {
	return `data:${image.mime};base64,${image.data}`;
}

export function chatImageBlobUrl(image: { mime: string; data: string }): string {
	const binary = atob(image.data);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
	const blob = new Blob([new Uint8Array(bytes)], { type: image.mime });
	return URL.createObjectURL(blob);
}
