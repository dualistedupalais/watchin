export interface EmojiItem {
	id: string;
	file: string;
	kw: string[];
}

let cached: EmojiItem[] | null = null;
let loading: Promise<EmojiItem[]> | null = null;

export function getCachedEmojiCatalog(): EmojiItem[] | null {
	return cached;
}

function normalize(value: string): string {
	return value
		.toLowerCase()
		.replace(/ё/g, 'е')
		.trim()
		.replace(/[_\s]+/g, ' ');
}

export async function loadEmojiCatalog(): Promise<EmojiItem[]> {
	if (cached) return cached;
	if (loading) return loading;
	loading = fetch('/emojis/manifest.json')
		.then(async (res) => {
			if (!res.ok) throw new Error(`emoji_manifest_${res.status}`);
			const data = (await res.json()) as unknown;
			if (!Array.isArray(data)) throw new Error('emoji_manifest_invalid');
			const items: EmojiItem[] = [];
			for (const item of data) {
				if (typeof item !== 'object' || item === null) continue;
				const raw = item as Record<string, unknown>;
				if (typeof raw.id !== 'string' || typeof raw.file !== 'string') continue;
				const kw = Array.isArray(raw.kw)
					? raw.kw.filter((v): v is string => typeof v === 'string')
					: raw.id.split('_');
				items.push({ id: raw.id, file: raw.file, kw });
			}
			cached = items;
			return items;
		})
		.finally(() => {
			loading = null;
		});
	return loading;
}

import { DEFAULT_EMOJI_IDS, RU_KEYWORDS } from './emoji-map';

export function filterEmojis(items: readonly EmojiItem[], query: string): EmojiItem[] {
	const q = normalize(query);
	if (!q) {
		const byId = new Map(items.map((item) => [item.id, item]));
		const defaults: EmojiItem[] = [];
		for (const id of DEFAULT_EMOJI_IDS) {
			const item = byId.get(id);
			if (item) defaults.push(item);
		}
		return defaults;
	}
	const tokens = q.split(' ').filter(Boolean);
	if (tokens.length === 0) return filterEmojis(items, '');
	const out: EmojiItem[] = [];
	for (const item of items) {
		const ru = RU_KEYWORDS[item.id];
		const hay = normalize(item.id + ' ' + item.kw.join(' ') + (ru ? ' ' + ru.join(' ') : ''));
		let ok = true;
		for (const token of tokens) {
			if (!hay.includes(token)) {
				ok = false;
				break;
			}
		}
		if (ok) out.push(item);
	}
	return out;
}

export function emojiSrc(id: string): string {
	return `/emojis/${encodeURIComponent(id)}.avif`;
}
