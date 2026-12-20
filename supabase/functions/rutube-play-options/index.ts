const RUTUBE_ID = /^[0-9a-f]{32}$/;

const corsHeaders = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, OPTIONS',
	'access-control-allow-headers': 'content-type, authorization, apikey, x-client-info',
	'content-type': 'application/json; charset=utf-8',
	'cache-control': 'public, max-age=60'
};

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
	if (request.method === 'OPTIONS') {
		return new Response('ok', { headers: corsHeaders });
	}

	const url = new URL(request.url);
	const videoId = (url.searchParams.get('id') ?? '').toLowerCase();
	if (!RUTUBE_ID.test(videoId)) {
		return json({ error: 'invalid_video_id' }, 400);
	}

	const upstream = `https://rutube.ru/api/play/options/${videoId}/?no_404=true`;
	const response = await fetch(upstream, {
		headers: {
			accept: 'application/json',
			'user-agent':
				'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
			referer: 'https://rutube.ru/'
		}
	});

	const body = await response.text();
	return new Response(body, {
		status: response.status,
		headers: {
			...corsHeaders,
			'content-type': response.headers.get('content-type') ?? 'application/json; charset=utf-8'
		}
	});
});
