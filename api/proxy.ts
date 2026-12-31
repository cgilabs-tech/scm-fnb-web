const ALLOWED_BACKEND_SUFFIX = '.shares.zrok.io';
declare const process: { env: Record<string, string | undefined> };
const HOP_BY_HOP_HEADERS = new Set([
  'connection', 'content-length', 'host', 'keep-alive', 'proxy-authenticate',
  'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade',
]);

function backendOrigin(): URL {
  const value = process.env.SCM_BACKEND_ORIGIN;
  if (!value) throw new Error('SCM_BACKEND_ORIGIN belum dikonfigurasi');
  const origin = new URL(value);
  if (origin.protocol !== 'https:' || (!origin.hostname.endsWith(ALLOWED_BACKEND_SUFFIX) && origin.hostname !== 'localhost')) {
    throw new Error('SCM_BACKEND_ORIGIN tidak diizinkan');
  }
  return origin;
}

function proxyToken(): string {
  const value = process.env.SCM_EDGE_PROXY_TOKEN;
  if (!value || value.length < 32) throw new Error('SCM_EDGE_PROXY_TOKEN belum dikonfigurasi');
  return value;
}

export default {
  async fetch(request: Request): Promise<Response> {
    try {
      const incoming = new URL(request.url);
      const path = incoming.searchParams.get('path') ?? '';
      if (!/^v1(?:\/|$)/.test(path) || path.includes('..')) return new Response('Not Found', { status: 404 });

      const target = new URL(`/api/${path}`, backendOrigin());
      incoming.searchParams.forEach((value, key) => {
        if (key !== 'path') target.searchParams.append(key, value);
      });

      const requestHeaders = new Headers(request.headers);
      requestHeaders.delete('x-scm-upload-ticket');
      for (const header of HOP_BY_HOP_HEADERS) requestHeaders.delete(header);
      // zrok free-tier serves an HTML warning to browser User-Agents. This
      // server-to-server request is trusted and must receive the API response.
      requestHeaders.set('skip_zrok_interstitial', '1');
      requestHeaders.set('X-SCM-Proxy-Token', proxyToken());
      requestHeaders.set('X-Forwarded-Host', incoming.host);
      requestHeaders.set('X-Forwarded-Proto', 'https');

      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      const upstream = await fetch(target, {
        method: request.method,
        headers: requestHeaders,
        body: hasBody ? await request.arrayBuffer() : undefined,
        redirect: 'manual',
      });
      const responseHeaders = new Headers(upstream.headers);
      for (const header of HOP_BY_HOP_HEADERS) responseHeaders.delete(header);
      responseHeaders.delete('content-encoding');
      responseHeaders.set('Cache-Control', 'no-store');
      return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
    } catch {
      return Response.json({
        statusCode: 503,
        code: 'LAYANAN_TIDAK_TERSEDIA',
        message: 'Layanan backend staging belum tersedia.',
      }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
