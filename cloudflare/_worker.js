// A fixed origin prevents this teaching lab from becoming an open proxy.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response('Method not allowed', {status: 405});
    if (request.method !== 'POST' && /^\/static\/(css|js)\/[a-zA-Z0-9_-]+\.(css|js)$/.test(url.pathname)) {
      return env.ASSETS.fetch(request);
    }
    const allowed = /^\/(?:|intro|grimoire|archive|healthz|chapter\/\d+|challenge\/\d+|api\/(?:progress|submit|hint|reset|challenge\/\d+))$/;
    if (!allowed.test(url.pathname)) return new Response('Not found', {status: 404});
    if (request.method === 'POST') {
      if (!/^\/api\/(submit|hint|reset)$/.test(url.pathname)) return new Response('Method not allowed', {status:405});
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) return new Response('Forbidden', {status:403});
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) return new Response('JSON required', {status:415});
    }
    const target = new URL(env.LAB_ORIGIN);
    target.pathname = url.pathname;
    // No query strings are needed by the app. No credentials or admin routes pass through.
    const headers = new Headers();
    for (const name of ['Accept', 'Content-Type', 'Cookie', 'Origin']) {
      if (request.headers.has(name)) headers.set(name, request.headers.get(name));
    }
    try {
      const upstream = await fetch(target, {
        method: request.method, headers,
        body: request.method === 'POST' ? request.body : undefined,
        redirect: 'manual', signal: AbortSignal.timeout(90000)
      });
      const response = new Response(upstream.body, upstream);
      response.headers.set('Cache-Control', 'no-store');
      const location = response.headers.get('Location');
      if (location) {
        const redirect = new URL(location, target);
        response.headers.set('Location', url.origin + redirect.pathname + redirect.search);
      }
      return response;
    } catch {
      return new Response('The free lab server is waking up. Please retry in about a minute.', {
        status:503, headers:{'Retry-After':'60', 'Cache-Control':'no-store'}
      });
    }
  }
};
