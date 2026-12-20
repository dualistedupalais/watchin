import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRutubePlayableUrl, pickRutubeHlsUrl } from './rutube-resolve';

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
			expect.stringContaining('576b517cd87f3f0ea2ae3eb552761ebb'),
			expect.objectContaining({ headers: { accept: 'application/json' } })
		);
	});

	it('falls back to video_balancer.default', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: () =>
					Promise.resolve({
						video_balancer: {
							default: 'https://bl.rutube.ru/route/576b517cd87f3f0ea2ae3eb552761ebb.m3u8?sign=def'
						}
					})
			})
		);

		await expect(
			fetchRutubePlayableUrl('576b517cd87f3f0ea2ae3eb552761ebb', new AbortController().signal)
		).resolves.toContain('sign=def');
	});

	it.each([
		['http://bl.rutube.ru/route/a.m3u8', 'http scheme'],
		['https://user@bl.rutube.ru/route/a.m3u8', 'userinfo'],
		['https://bl.rutube.ru:8443/route/a.m3u8', 'port'],
		['https://bl.rutube.ru/route/a.mp4', 'not m3u8'],
		['https://evil.test/route/a.m3u8', 'foreign host']
	])('rejects unsafe HLS url (%s)', async (m3u8) => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: () => Promise.resolve({ video_balancer: { m3u8 } })
			})
		);

		await expect(
			fetchRutubePlayableUrl('576b517cd87f3f0ea2ae3eb552761ebb', new AbortController().signal)
		).rejects.toMatchObject({ code: 'unavailable' });
	});

	it('rejects blocked payloads', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: () => Promise.resolve({ type: 'blocking_rule', detail: { type: 'blocking_rule' } })
			})
		);

		await expect(
			fetchRutubePlayableUrl('576b517cd87f3f0ea2ae3eb552761ebb', new AbortController().signal)
		).rejects.toMatchObject({ code: 'blocked' });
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

describe('pickRutubeHlsUrl', () => {
	it('prefers m3u8 over default', () => {
		expect(
			pickRutubeHlsUrl({
				video_balancer: {
					m3u8: 'https://bl.rutube.ru/route/a.m3u8?x=1',
					default: 'https://bl.rutube.ru/route/b.m3u8?x=1'
				}
			})
		).toContain('/route/a.m3u8');
	});
});
