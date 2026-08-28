/**
 * XYZ CORS Proxy — Cloudflare Worker
 * Deploy:  wrangler deploy   (atau paste ke dash.cloudflare.com → Workers)
 * Pakai :  https://<worker>.workers.dev/?url=https://api.xkiro.com/v1/chat/completions
 *          https://<worker>.workers.dev/https://integrate.api.nvidia.com/v1/models
 *
 * Dipakai oleh xkode (xkiro-code-agent) sebagai "Route via CORS proxy".
 * Streaming SSE tetap jalan karena body di-forward apa adanya (response.body).
 */
export default {
  async fetch(request, env, ctx) {

    // ── PREFLIGHT (OPTIONS) ──────────────────────────────
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const url = new URL(request.url);

    // ── ROOT / HEALTH CHECK ──────────────────────────────
    if (url.pathname === '/' && !url.searchParams.get('url')) {
      return new Response(JSON.stringify({
        status: 'ok',
        name: 'XYZ CORS Proxy',
        version: '2.0.0',
        usage: '?url=https://example.com',
        methods: ['GET','POST','PUT','DELETE','PATCH','HEAD','OPTIONS'],
        features: ['WebContainers', 'COEP/COOP headers', 'Full body forward', 'Auth headers', 'SSE streaming']
      }, null, 2), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders(request) }
      });
    }

    // ── GET TARGET URL ───────────────────────────────────
    // Support: ?url=https://... OR /https://...
    let targetUrl = url.searchParams.get('url');

    if (!targetUrl) {
      const pathMatch = url.pathname.match(/^\/(https?:\/\/.+)/);
      if (pathMatch) {
        targetUrl = pathMatch[1];
        if (url.search) targetUrl += url.search;
      }
    }

    if (!targetUrl) {
      return new Response(JSON.stringify({
        error: 'Missing target URL',
        usage: '?url=https://example.com',
        example: '/https://api.github.com/users/octocat'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders(request) }
      });
    }

    // Validate URL
    let parsedTarget;
    try {
      parsedTarget = new URL(targetUrl);
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Invalid URL: ' + targetUrl }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders(request) }
      });
    }

    // ── BUILD FORWARD HEADERS ────────────────────────────
    const forwardHeaders = new Headers();

    const skipHeaders = new Set([
      'host', 'origin', 'referer',
      'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor',
      'x-forwarded-for', 'x-forwarded-proto', 'x-real-ip',
      'x-forwarded-host',
      'access-control-request-headers',
      'access-control-request-method',
    ]);

    for (const [key, val] of request.headers.entries()) {
      if (!skipHeaders.has(key.toLowerCase())) forwardHeaders.set(key, val);
    }

    forwardHeaders.set('Origin', parsedTarget.origin);
    forwardHeaders.set('Referer', parsedTarget.origin + '/');

    if (!forwardHeaders.has('User-Agent')) {
      forwardHeaders.set('User-Agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'
      );
    }

    // ── FORWARD REQUEST BODY ─────────────────────────────
    let body = null;
    if (!['GET', 'HEAD'].includes(request.method)) body = request.body;

    // ── FETCH TARGET ─────────────────────────────────────
    let response;
    try {
      response = await fetch(targetUrl, {
        method: request.method,
        headers: forwardHeaders,
        body: body,
        redirect: 'follow',
      });
    } catch (e) {
      return new Response(JSON.stringify({
        error: 'Fetch failed', message: e.message, target: targetUrl
      }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', ...corsHeaders(request) }
      });
    }

    // ── BUILD RESPONSE HEADERS ───────────────────────────
    const responseHeaders = new Headers();

    const skipResponseHeaders = new Set([
      'access-control-allow-origin',
      'access-control-allow-methods',
      'access-control-allow-headers',
      'access-control-allow-credentials',
      'access-control-expose-headers',
      'access-control-max-age',
      'x-frame-options',
      'content-security-policy',
      'cross-origin-embedder-policy',
      'cross-origin-opener-policy',
      'cross-origin-resource-policy',
    ]);

    for (const [key, val] of response.headers.entries()) {
      if (!skipResponseHeaders.has(key.toLowerCase())) responseHeaders.set(key, val);
    }

    // ── INJECT CORS HEADERS ──────────────────────────────
    const cors = corsHeaders(request);
    for (const [key, val] of Object.entries(cors)) responseHeaders.set(key, val);

    // ── INJECT WEBCONTAINER / SharedArrayBuffer HEADERS ──
    responseHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
    responseHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');
    responseHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');

    // ── RETURN RESPONSE (stream pass-through) ────────────
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  }
};

// ── CORS HEADERS HELPER ──────────────────────────────────
function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Expose-Headers': '*',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}
