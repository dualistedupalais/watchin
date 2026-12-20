import { ru } from '../i18n/ru';
import { PlayerLoadError } from './errors';

interface RutubePlayOptions {
	video_balancer?: {
		m3u8?: unknown;
		default?: unknown;
	};
	live_streams?: {
		has_live?: unknown;
	};
}

function isAllowedHlsUrl(value: string): boolean {
	try {
		const url = new URL(value);
		if (url.protocol !== 'https:') return false;
		if (url.username !== '' || url.password !== '' || url.port !== '') return false;
		const host = url.hostname.toLowerCase();
		const allowedHost =
			host === 'rutube.ru' ||
			host.endsWith('.rutube.ru') ||
			host === 'rtbcdn.ru' ||
			host.endsWith('.rtbcdn.ru');
		return allowedHost && url.pathname.includes('.m3u8');
	} catch {
		return false;
	}
}

export function pickRutubeHlsUrl(payload: unknown): string | null {
	if (typeof payload !== 'object' || payload === null) return null;
	const data = payload as RutubePlayOptions;
	const balancer = data.video_balancer;
	if (typeof balancer !== 'object' || balancer === null) return null;
	const m3u8 = balancer.m3u8;
	if (typeof m3u8 === 'string' && isAllowedHlsUrl(m3u8)) return m3u8;
	const def = balancer.default;
	if (typeof def === 'string' && isAllowedHlsUrl(def)) return def;
	return null;
}

export function isRutubeLivePayload(payload: unknown): boolean {
	if (typeof payload !== 'object' || payload === null) return false;
	const data = payload as RutubePlayOptions;
	return data.live_streams?.has_live === true;
}

export function isRutubeBlockedPayload(payload: unknown): boolean {
	if (typeof payload !== 'object' || payload === null) return false;
	const data = payload as { type?: unknown; detail?: { type?: unknown } };
	return data.type === 'blocking_rule' || data.detail?.type === 'blocking_rule';
}

/**
 * Resolves a public Rutube video id to a direct HLS URL through the same-origin
 * Vercel proxy (/api/rutube/play-options/:id -> rutube.ru/api/play/options).
 * The raw id is already validated by Zod/parser before reaching this point.
 */
function resolveEndpoint(videoId: string): string {
	const encoded = encodeURIComponent(videoId);
	const custom: unknown = import.meta.env.PUBLIC_RUTUBE_RESOLVER_URL;
	if (typeof custom === 'string' && custom !== '') {
		return `${custom.replace(/\/$/, '')}/rutube-play-options?id=${encoded}`;
	}
	const supabaseUrl: unknown = import.meta.env.PUBLIC_SUPABASE_URL;
	if (import.meta.env.DEV || typeof supabaseUrl !== 'string' || supabaseUrl === '') {
		return `/api/rutube/play-options/${encoded}`;
	}
	return `${supabaseUrl.replace(/\/$/, '')}/functions/v1/rutube-play-options?id=${encoded}`;
}

export async function fetchRutubePlayableUrl(
	videoId: string,
	signal: AbortSignal
): Promise<string> {
	const response = await fetch(resolveEndpoint(videoId), {
		signal,
		headers: { accept: 'application/json' }
	});
	if (!response.ok) {
		throw new PlayerLoadError('resolve_failed', ru.player.rutubeLoadFailed);
	}
	const payload: unknown = await response.json();
	if (isRutubeBlockedPayload(payload)) {
		throw new PlayerLoadError('blocked', ru.player.rutubeUnavailable);
	}
	if (isRutubeLivePayload(payload)) {
		throw new PlayerLoadError('live_unsupported', ru.player.rutubeLiveUnsupported);
	}
	const hlsUrl = pickRutubeHlsUrl(payload);
	if (hlsUrl === null) {
		throw new PlayerLoadError('unavailable', ru.player.rutubeUnavailable);
	}
	return hlsUrl;
}
