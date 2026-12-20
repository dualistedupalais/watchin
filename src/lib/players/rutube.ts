import '@videojs/html/video/player';
import '@videojs/html/ui/container';
import type { VideoPlayerElement } from '@videojs/html/video';
import { ru } from '../i18n/ru';
import { PlayerLoadError } from './errors';
import type {
	Player,
	PlayerCapabilities,
	PlayerEventMap,
	PlayerPlatformCapabilities,
	PlayerStatus
} from '../ports/player';
import type { VideoSource } from '../protocol/schemas';
import { getPlatformCapabilities, isIOSLikeDevice } from './capabilities';
import { RUTUBE_LOAD_TIMEOUT_MS, RUTUBE_RESOLVE_TIMEOUT_MS } from './config';
import { fetchRutubePlayableUrl } from './rutube-resolve';

/**
 * Native Rutube adapter: resolves a public Rutube video to a direct HLS URL
 * via the same-origin /api/rutube/play-options resolver and plays it in a
 * plain <video> (native HLS). No iframe, no postMessage.
 */
export const RUTUBE_CAPABILITIES: PlayerCapabilities = {
	softRate: true,
	timePrecisionSec: 0.01,
	hideNativeControls: true,
	reliableSeekEvent: true
};

type ListenerMap = {
	[K in keyof PlayerEventMap]: Set<(payload: PlayerEventMap[K]) => void>;
};

interface PendingLoad {
	resolve: () => void;
	reject: (error: Error) => void;
}

interface WebkitVideoElement extends HTMLVideoElement {
	webkitEnterFullscreen?: () => void;
	webkitExitFullscreen?: () => void;
	webkitSetPresentationMode?: (mode: 'inline' | 'picture-in-picture' | 'fullscreen') => void;
	webkitPresentationMode?: 'inline' | 'picture-in-picture' | 'fullscreen';
	webkitSupportsPresentationMode?: (
		mode: 'inline' | 'picture-in-picture' | 'fullscreen'
	) => boolean;
}

interface WebkitDocument extends Document {
	webkitFullscreenElement?: Element | null;
	webkitExitFullscreen?: () => Promise<void> | void;
}

type PipDocument = Document & {
	pictureInPictureElement?: Element | null;
	exitPictureInPicture?: () => Promise<void>;
};

export interface RutubePlayerOptions {
	host?: HTMLElement;
	/** Test seam: override resolver fetch. */
	fetchPlayableUrl?: (videoId: string, signal: AbortSignal) => Promise<string>;
}

export class RutubePlayer implements Player {
	readonly capabilities: PlayerCapabilities = RUTUBE_CAPABILITIES;
	readonly element: VideoPlayerElement;

	#video: HTMLVideoElement;
	#platformCapabilities: PlayerPlatformCapabilities;
	#status: PlayerStatus = 'idle';
	#destroyed = false;
	#loading = false;
	#pendingLoad: PendingLoad | null = null;
	#loadTimer: ReturnType<typeof setTimeout> | null = null;
	#pendingSeek: number | null = null;
	#loadAbort: AbortController | null = null;
	#suppressPauseUntilMs = 0;
	#fullscreenListeners = new Set<(active: boolean) => void>();
	#pipListeners = new Set<(active: boolean) => void>();
	readonly #fetchPlayableUrl: (videoId: string, signal: AbortSignal) => Promise<string>;
	readonly #listeners: ListenerMap = {
		status: new Set(),
		play: new Set(),
		pause: new Set(),
		seeked: new Set(),
		duration: new Set(),
		error: new Set()
	};
	readonly #nativeHandlers: Array<[string, EventListener]>;

	constructor(options: RutubePlayerOptions = {}) {
		const root = document.createElement('video-player');
		root.style.display = 'block';
		root.style.width = '100%';
		root.style.height = '100%';

		const video = document.createElement('video');
		video.playsInline = true;
		video.controls = false;
		video.preload = 'metadata';
		video.style.display = 'block';
		video.style.width = '100%';
		video.style.height = '100%';

		const container = document.createElement('media-container');
		container.style.display = 'block';
		container.style.width = '100%';
		container.style.height = '100%';
		container.appendChild(video);
		root.appendChild(container);
		options.host?.appendChild(root);

		this.element = root;
		this.#video = video;
		this.#platformCapabilities = getPlatformCapabilities('rutube', video);
		this.#fetchPlayableUrl = options.fetchPlayableUrl ?? fetchRutubePlayableUrl;

		this.#nativeHandlers = [
			['play', this.#onPlay],
			['playing', this.#onPlaying],
			['pause', this.#onPause],
			['waiting', this.#onWaiting],
			['seeked', this.#onSeeked],
			['loadedmetadata', this.#onLoadedMetadata],
			['durationchange', this.#onDurationChange],
			['ended', this.#onEnded],
			['error', this.#onError],
			['enterpictureinpicture', this.#onPipChange],
			['leavepictureinpicture', this.#onPipChange],
			['webkitpresentationmodechanged', this.#onPipChange],
			['webkitbeginfullscreen', this.#onFullscreenChange],
			['webkitendfullscreen', this.#onFullscreenChange]
		];
		for (const [event, handler] of this.#nativeHandlers) {
			video.addEventListener(event, handler);
		}
		document.addEventListener('fullscreenchange', this.#onFullscreenChange);
		document.addEventListener('webkitfullscreenchange', this.#onFullscreenChange);
	}

	load(source: VideoSource): Promise<void> {
		this.#assertAlive();
		this.#rejectPending(new PlayerLoadError('load_superseded', ru.player.loadSuperseded));
		this.#abortLoad();
		this.#pendingSeek = null;
		this.#loading = true;
		this.#setStatus('loading');
		this.#detachSource();

		if (source.type !== 'rutube') {
			return Promise.reject(this.#fail('invalid_source', ru.player.rutubeInvalidSource, false));
		}

		const controller = new AbortController();
		this.#loadAbort = controller;

		return new Promise<void>((resolve, reject) => {
			this.#pendingLoad = { resolve, reject };
			this.#loadTimer = setTimeout(() => {
				this.#fail('load_timeout', ru.player.rutubeLoadFailed, true);
			}, RUTUBE_LOAD_TIMEOUT_MS + RUTUBE_RESOLVE_TIMEOUT_MS);

			void this.#resolveAndLoad(source.videoId, controller.signal);
		});
	}

	async #resolveAndLoad(videoId: string, signal: AbortSignal): Promise<void> {
		try {
			const hlsUrl = await this.#fetchPlayableUrl(videoId, signal);
			if (this.#destroyed || signal.aborted) return;
			this.#video.src = hlsUrl;
			this.#video.load();
		} catch (error) {
			if (this.#destroyed || signal.aborted) return;
			if (error instanceof PlayerLoadError) {
				const recoverable = error.code === 'resolve_failed';
				this.#fail(error.code, error.message, recoverable);
				return;
			}
			this.#fail('resolve_failed', ru.player.rutubeLoadFailed, true);
		}
	}

	async play(): Promise<void> {
		this.#assertAlive();
		try {
			await this.#video.play();
		} catch (error) {
			if (isNotAllowedError(error)) {
				this.#emit('error', {
					code: 'autoplay_blocked',
					message: ru.player.autoplayBlocked,
					recoverable: true
				});
			}
			throw error;
		}
	}

	pause(): void {
		if (this.#destroyed) return;
		this.#video.pause();
	}

	seek(positionSec: number): void {
		if (this.#destroyed) return;
		const duration = this.getDuration();
		const max = duration ?? Number.POSITIVE_INFINITY;
		const target = Math.min(max, Math.max(0, Number.isFinite(positionSec) ? positionSec : 0));
		if (this.#video.readyState === 0) {
			this.#pendingSeek = target;
			return;
		}
		this.#video.currentTime = target;
	}

	setRate(rate: number): void {
		if (this.#destroyed) return;
		const next = Number.isFinite(rate) && rate > 0 ? rate : 1;
		this.#video.playbackRate = next;
	}

	setMuted(muted: boolean): void {
		if (this.#destroyed) return;
		this.#video.muted = muted;
	}

	setVolume(volume01: number): void {
		if (this.#destroyed) return;
		this.#video.volume = Math.min(1, Math.max(0, Number.isFinite(volume01) ? volume01 : 0));
	}

	getPosition(): number {
		const position = this.#video.currentTime;
		return Number.isFinite(position) ? Math.max(0, position) : 0;
	}

	getDuration(): number | null {
		const duration = this.#video.duration;
		return Number.isFinite(duration) && duration > 0 ? duration : null;
	}

	getStatus(): PlayerStatus {
		return this.#status;
	}

	getPlatformCapabilities(): PlayerPlatformCapabilities {
		return this.#platformCapabilities;
	}

	getCapabilities(): PlayerPlatformCapabilities {
		return this.#platformCapabilities;
	}

	on<K extends keyof PlayerEventMap>(
		event: K,
		callback: (payload: PlayerEventMap[K]) => void
	): () => void {
		this.#listeners[event].add(callback);
		return () => {
			this.#listeners[event].delete(callback);
		};
	}

	async enterFullscreen(): Promise<void> {
		const video = this.#video as WebkitVideoElement;
		if (typeof video.webkitEnterFullscreen === 'function') {
			video.webkitEnterFullscreen();
			return;
		}
		const root = this.element as unknown as { requestFullscreen?: () => Promise<void> };
		if (typeof root.requestFullscreen === 'function') {
			await root.requestFullscreen();
			return;
		}
		const videoEl = this.#video as HTMLVideoElement & { requestFullscreen?: () => Promise<void> };
		if (typeof videoEl.requestFullscreen === 'function') {
			await videoEl.requestFullscreen();
		}
	}

	async exitFullscreen(): Promise<void> {
		const video = this.#video as WebkitVideoElement;
		const doc = document as WebkitDocument & PipDocument;
		if (
			video.webkitPresentationMode === 'fullscreen' &&
			typeof video.webkitExitFullscreen === 'function'
		) {
			video.webkitExitFullscreen();
			return;
		}
		if (document.fullscreenElement) {
			await document.exitFullscreen();
			return;
		}
		if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
			await Promise.resolve(doc.webkitExitFullscreen());
		}
	}

	async enterPip(): Promise<void> {
		const video = this.#video as WebkitVideoElement &
			HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> };
		if (typeof video.requestPictureInPicture === 'function') {
			await video.requestPictureInPicture();
			return;
		}
		if (typeof video.webkitSetPresentationMode === 'function') {
			if (
				typeof video.webkitSupportsPresentationMode === 'function' &&
				!video.webkitSupportsPresentationMode('picture-in-picture')
			) {
				return;
			}
			video.webkitSetPresentationMode('picture-in-picture');
		}
	}

	async exitPip(): Promise<void> {
		const video = this.#video as WebkitVideoElement;
		const doc = document as PipDocument;
		if (doc.pictureInPictureElement && typeof doc.exitPictureInPicture === 'function') {
			await doc.exitPictureInPicture();
			return;
		}
		if (
			video.webkitPresentationMode === 'picture-in-picture' &&
			typeof video.webkitSetPresentationMode === 'function'
		) {
			video.webkitSetPresentationMode('inline');
		}
	}

	onFullscreenChange(callback: (active: boolean) => void): () => void {
		this.#fullscreenListeners.add(callback);
		return () => {
			this.#fullscreenListeners.delete(callback);
		};
	}

	onPipChange(callback: (active: boolean) => void): () => void {
		this.#pipListeners.add(callback);
		return () => {
			this.#pipListeners.delete(callback);
		};
	}

	#isFullscreenActive(): boolean {
		const doc = document as WebkitDocument;
		const root = this.element as unknown as Element;
		return (
			document.fullscreenElement === root ||
			document.fullscreenElement === this.#video ||
			doc.webkitFullscreenElement === root ||
			doc.webkitFullscreenElement === this.#video ||
			(this.#video as WebkitVideoElement).webkitPresentationMode === 'fullscreen'
		);
	}

	#isPipActive(): boolean {
		const doc = document as PipDocument;
		return (
			doc.pictureInPictureElement === this.#video ||
			(this.#video as WebkitVideoElement).webkitPresentationMode === 'picture-in-picture'
		);
	}

	readonly #onFullscreenChange = (): void => {
		const active = this.#isFullscreenActive();
		if (!active && isIOSLikeDevice()) {
			// iOS pauses <video> when leaving native fullscreen; suppress that synthetic pause.
			this.#suppressPauseUntilMs = performance.now() + 750;
		}
		for (const cb of this.#fullscreenListeners) cb(active);
	};

	readonly #onPipChange = (): void => {
		const active = this.#isPipActive();
		for (const cb of this.#pipListeners) cb(active);
	};

	destroy(): void {
		if (this.#destroyed) return;
		this.#destroyed = true;
		this.#abortLoad();
		this.#rejectPending(new PlayerLoadError('player_destroyed', 'Player destroyed'));
		for (const [event, handler] of this.#nativeHandlers) {
			this.#video.removeEventListener(event, handler);
		}
		document.removeEventListener('fullscreenchange', this.#onFullscreenChange);
		document.removeEventListener('webkitfullscreenchange', this.#onFullscreenChange);
		for (const listeners of Object.values(this.#listeners)) listeners.clear();
		this.#fullscreenListeners.clear();
		this.#pipListeners.clear();
		this.#video.pause();
		this.#detachSource();
		const destroyable = this.element as VideoPlayerElement & { destroy?: () => void };
		destroyable.destroy?.();
		this.element.remove();
	}

	#detachSource(): void {
		this.#video.removeAttribute('src');
		this.#video.load();
	}

	#clearLoadTimer(): void {
		if (this.#loadTimer !== null) clearTimeout(this.#loadTimer);
		this.#loadTimer = null;
	}

	#abortLoad(): void {
		if (this.#loadAbort === null) return;
		this.#loadAbort.abort();
		this.#loadAbort = null;
	}

	#applyPendingSeek(): void {
		if (this.#pendingSeek === null) return;
		const target = this.#pendingSeek;
		this.#pendingSeek = null;
		this.#video.currentTime = target;
	}

	#assertAlive(): void {
		if (this.#destroyed) throw new Error('RutubePlayer is destroyed');
	}

	#setStatus(status: PlayerStatus): void {
		if (this.#status === status) return;
		this.#status = status;
		this.#emit('status', { status });
	}

	#emit<K extends keyof PlayerEventMap>(event: K, payload: PlayerEventMap[K]): void {
		for (const listener of this.#listeners[event]) listener(payload);
	}

	#fail(code: string, message: string, recoverable: boolean): PlayerLoadError {
		if (this.#destroyed) return new PlayerLoadError(code, message);
		this.#loading = false;
		this.#pendingSeek = null;
		this.#clearLoadTimer();
		this.#abortLoad();
		this.#detachSource();
		this.#emit('error', { code, message, recoverable });
		this.#setStatus('error');
		const error = new PlayerLoadError(code, message);
		const pending = this.#pendingLoad;
		this.#pendingLoad = null;
		pending?.reject(error);
		return error;
	}

	#rejectPending(error: PlayerLoadError): void {
		const pending = this.#pendingLoad;
		this.#pendingLoad = null;
		this.#clearLoadTimer();
		this.#abortLoad();
		pending?.reject(error);
	}

	readonly #onPlay = (): void => {
		if (this.#destroyed || this.#loading) return;
		this.#setStatus('playing');
		this.#emit('play', undefined);
	};
	readonly #onPlaying = (): void => {
		if (this.#destroyed || this.#loading) return;
		this.#setStatus('playing');
	};
	readonly #onPause = (): void => {
		if (this.#destroyed || this.#loading || this.#video.ended) return;
		if (performance.now() < this.#suppressPauseUntilMs) {
			// Keep playing through the iOS fullscreen-exit auto-pause.
			void this.#video.play().catch(() => {
				this.#setStatus('paused');
				this.#emit('pause', undefined);
			});
			return;
		}
		this.#setStatus('paused');
		this.#emit('pause', undefined);
	};
	readonly #onWaiting = (): void => {
		if (this.#destroyed || this.#loading || this.#video.paused || this.#video.ended) return;
		this.#setStatus('buffering');
	};
	readonly #onSeeked = (): void => {
		if (this.#destroyed || this.#loading) return;
		this.#emit('seeked', { position: this.getPosition() });
		if (this.#status === 'error' || (this.#status === 'ended' && this.#video.ended)) return;
		this.#setStatus(this.#video.paused ? 'paused' : 'playing');
	};
	readonly #onLoadedMetadata = (): void => {
		if (this.#destroyed) return;
		this.#applyPendingSeek();
		if (!this.#loading) {
			this.#emit('duration', { duration: this.getDuration() });
			return;
		}
		this.#loading = false;
		this.#clearLoadTimer();
		this.#setStatus('ready');
		const pending = this.#pendingLoad;
		this.#pendingLoad = null;
		pending?.resolve();
		this.#emit('duration', { duration: this.getDuration() });
	};
	readonly #onDurationChange = (): void => {
		if (this.#destroyed) return;
		// A seek requested while `readyState` was 0 outside a load has no metadata event to
		// wait for; a later duration change is the first safe moment to apply it.
		this.#applyPendingSeek();
		if (this.#loading) return;
		this.#emit('duration', { duration: this.getDuration() });
	};
	readonly #onEnded = (): void => {
		if (this.#destroyed || this.#loading) return;
		this.#setStatus('ended');
	};
	readonly #onError = (): void => {
		if (this.#destroyed || this.#loading) return;
		const mediaError = this.#video.error;
		const code = mediaError ? `media_error_${mediaError.code}` : 'media_error';
		this.#emit('error', { code, message: ru.player.mediaError, recoverable: false });
		this.#setStatus('error');
	};
}

function isNotAllowedError(error: unknown): boolean {
	return error instanceof DOMException && error.name === 'NotAllowedError';
}
