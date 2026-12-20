import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRutubePlayableUrl } from './rutube-resolve';

describe('fetchRutubePlayableUrl', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('returns validated HLS url from video_balancer.m3u8', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: () =>
					Promise.resolve({
						video_balancer: {
							m3u8: 'https://bl.rutube.ru/route/576b517cd87f3f0ea2ae3eb552761ebb.m3u8?sign=x'
						}
					})
			})
		);

		const url = await fetchRutubePlayableUrl(
			'576b517cd87f3f0ea2ae3eb552761ebb',
			new AbortController().signal
		);

		expect(url).toContain('https://bl.rutube.ru/route/576b517cd87f3f0ea2ae3eb552761ebb.m3u8');
		expect(fetch).toHaveBeenCalledWith(
			'/api/rutube/play-options/576b517cd87f3f0ea2ae3eb552761ebb',
			expect.objectContaining({ headers: { accept: 'application/json' } })
		);
	});

	it('rejects non-rutube hosts', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: () =>
					Promise.resolve({
						video_balancer: { m3u8: 'https://evil.test/video.m3u8' }
					})
			})
		);

		await expect(
			fetchRutubePlayableUrl('576b517cd87f3f0ea2ae3eb552761ebb', new AbortController().signal)
		).rejects.toMatchObject({ code: 'unavailable' });
	});

	it('rejects live streams', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: () =>
					Promise.resolve({
						live_streams: { has_live: true },
						video_balancer: { m3u8: 'https://bl.rutube.ru/route/a.m3u8' }
					})
			})
		);

		await expect(
			fetchRutubePlayableUrl('576b517cd87f3f0ea2ae3eb552761ebb', new AbortController().signal)
		).rejects.toMatchObject({ code: 'live_unsupported' });
	});

	it('rejects resolver http errors', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));

		await expect(
			fetchRutubePlayableUrl('576b517cd87f3f0ea2ae3eb552761ebb', new AbortController().signal)
		).rejects.toMatchObject({ code: 'resolve_failed' });
	});
});
