import { afterEach, describe, expect, it, vi } from 'vitest';
import { RutubePlayer } from './rutube';

describe('RutubePlayer', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('resolves HLS url and sets video source', async () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const fetchPlayableUrl = vi.fn().mockResolvedValue('https://bl.rutube.ru/route/a.m3u8?sign=1');
		const player = new RutubePlayer({ host, fetchPlayableUrl });
		const status: string[] = [];
		player.on('status', ({ status: s }) => status.push(s));

		const load = player.load({ type: 'rutube', videoId: '576b517cd87f3f0ea2ae3eb552761ebb' });
		await Promise.resolve();
		await Promise.resolve();

		const video = host.querySelector<HTMLVideoElement>('video');
		expect(fetchPlayableUrl).toHaveBeenCalledOnce();
		expect(video?.getAttribute('src')).toContain('bl.rutube.ru/route/a.m3u8');

		// Simulate metadata so the load promise resolves.
		Object.defineProperty(video!, 'duration', { configurable: true, get: () => 120 });
		video!.dispatchEvent(new Event('loadedmetadata'));
		await load;

		expect(status).toContain('loading');
		expect(status).toContain('ready');
		player.destroy();
		host.remove();
	});

	it('maps resolver failures to recoverable player error', async () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const fetchPlayableUrl = vi.fn().mockRejectedValue(new Error('network'));
		const player = new RutubePlayer({ host, fetchPlayableUrl });
		const errors: Array<{ code: string; recoverable: boolean }> = [];
		player.on('error', (e) => errors.push({ code: e.code, recoverable: e.recoverable }));

		await expect(
			player.load({ type: 'rutube', videoId: '576b517cd87f3f0ea2ae3eb552761ebb' })
		).rejects.toMatchObject({ code: 'resolve_failed' });

		expect(errors[0]).toMatchObject({ code: 'resolve_failed', recoverable: true });
		player.destroy();
		host.remove();
	});

	it('aborts pending resolve on destroy', async () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		let seenSignal: AbortSignal | undefined;
		const fetchPlayableUrl = vi.fn((_id: string, signal: AbortSignal) => {
			seenSignal = signal;
			return new Promise<string>(() => {});
		});
		const player = new RutubePlayer({ host, fetchPlayableUrl });
		const load = player.load({ type: 'rutube', videoId: '576b517cd87f3f0ea2ae3eb552761ebb' });
		await Promise.resolve();

		player.destroy();
		expect(seenSignal?.aborted).toBe(true);
		await expect(load).rejects.toMatchObject({ code: 'player_destroyed' });
		host.remove();
	});
});
