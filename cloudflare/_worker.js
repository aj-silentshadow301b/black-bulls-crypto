// A fixed origin prevents this teaching lab from becoming an open proxy.
async function smallJSON(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  const chunks = []; let length = 0;
  while (true) { const {done,value} = await reader.read(); if (done) break; length += value.byteLength; if (length > 32768) { await reader.cancel(); throw new Error('Too large'); } chunks.push(value); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
  return {bytes, data:JSON.parse(new TextDecoder().decode(bytes))};
}
async function accountStore(request, env) {
  const reply = (value,status=200) => Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
  if (request.method !== 'POST' || !env.ACCOUNT_STORE_SECRET || !env.ACCOUNTS) return reply({ok:false,error:'storage_not_configured'},404);
  try {
    const {bytes,data} = await smallJSON(request);
    const signature = request.headers.get('X-Lab-Signature') || '';
    if (!/^[0-9a-f]{64}$/.test(signature)) return reply({ok:false,error:'signature_required'},403);
    const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(env.ACCOUNT_STORE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
    const valid = await crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.match(/../g),x=>parseInt(x,16)),bytes);
    if (!valid) return reply({ok:false,error:'invalid_signature'},403);
    if (!Number.isFinite(data.ts) || Math.abs(Date.now()/1000-data.ts)>60) return reply({ok:false,error:'expired_request'},403);
    const db = env.ACCOUNTS;
    const decode = row => row ? {...row,state:JSON.parse(row.state)} : null;
    switch(data.action) {
      case 'get_id': return reply({ok:true,account:decode(await db.prepare('SELECT id,username,state,version FROM accounts WHERE id=?1').bind(data.id).first())});
      case 'get_name': return reply({ok:true,account:decode(await db.prepare('SELECT id,username,password_hash,state,version FROM accounts WHERE username=?1 COLLATE NOCASE').bind(data.username).first())});
      case 'create': {
        const result=await db.prepare('INSERT OR IGNORE INTO accounts(id,username,password_hash,state,version) VALUES(?1,?2,?3,?4,0)').bind(data.id,data.username,data.password_hash,JSON.stringify(data.state)).run();
        return reply({ok:true,created:result.meta.changes===1,account:{id:data.id,username:data.username,state:data.state,version:0}});
      }
      case 'save': {
        const result=await db.prepare('UPDATE accounts SET state=?1,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?2 AND version=?3').bind(JSON.stringify(data.state),data.id,data.version).run();
        return reply({ok:true,saved:result.meta.changes===1});
      }
      case 'rate': {
        const bucket=Math.floor(Date.now()/900000);
        await db.prepare('DELETE FROM auth_limits WHERE bucket < ?1').bind(bucket-96).run();
        const row=await db.prepare('INSERT INTO auth_limits(key,bucket,count) VALUES(?1,?2,1) ON CONFLICT(key,bucket) DO UPDATE SET count=count+1 RETURNING count').bind(data.key,bucket).first();
        return reply({ok:true,allowed:row.count<=12});
      }
      default:return reply({ok:false},400);
    }
  } catch (error) { console.warn('Account storage failure',error.name,error.message); return reply({ok:false,error:'storage_operation_failed'},503); }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/_account_store') return accountStore(request,env);
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response('Method not allowed', {status: 405});
    if (request.method !== 'POST' && /^\/static\/(?:css|js|img|audio)\/[a-zA-Z0-9_-]+\.(?:css|js|webp|png|jpg|mp3)$/.test(url.pathname)) {
      return env.ASSETS.fetch(request);
    }
    const allowed = /^\/(?:|login|dashboard|about|rules|intro|grimoire|archive|healthz|chapter\/\d+|challenge\/\d+|api\/(?:account\/(?:login|register|logout)|progress|submit|hint|reset|challenge\/\d+))$/;
    if (!allowed.test(url.pathname)) return new Response('Not found', {status: 404});
    if (request.method === 'POST') {
      if (!/^\/api\/(?:account\/(?:login|register|logout)|submit|hint|reset)$/.test(url.pathname)) return new Response('Method not allowed', {status:405});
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
    if (env.ACCOUNT_STORE_SECRET) {
      const ip=request.headers.get('CF-Connecting-IP') || 'unknown';
      const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.ACCOUNT_STORE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(ip)));
      headers.set('X-Lab-Client-IP',ip);
      headers.set('X-Lab-Client-Signature',[...sig].map(x=>x.toString(16).padStart(2,'0')).join(''));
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
