/**
 * Bilz Booth — backup + hosted gallery Worker (v1.2)
 *
 * Deploy in Cloudflare (see SETUP.md). Bindings / secrets:
 *   - R2 bucket binding, variable name: BILZ_R2  (bucket: bilz-booth-videos)
 *   - Secret ADMIN_KEY: long random string (admin endpoints only)
 *   - Secret ALLOWED_ORIGIN: e.g. https://ibravura.github.io
 *
 * Storage layout in R2 (nothing is public — every route goes through this Worker):
 *   events/<token>.json        event metadata (name, date, customer, settings)
 *   videos/<token>/<id>.mp4    the video file (custom metadata: createdAt, mode, speed)
 *
 * Gallery links use the event's unguessable token. Regenerating the token in the
 * app publishes the event under the new token; the old token stops resolving.
 * Deleting an event removes its metadata and every video under its token.
 */

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Per-request context (bindings + secrets), set at the top of fetch().
let CTX = { R2: null, ADMIN: '', ALLOWED: 'https://ibravura.github.io' };

function cors(origin, allowAny) {
  const allowed = CTX.ALLOWED || 'https://ibravura.github.io';
  const h = {};
  if (allowAny) {
    h['Access-Control-Allow-Origin'] = '*';
  } else if (origin && (origin === allowed || origin === 'https://ibravura.github.io')) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Vary'] = 'Origin';
  }
  h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
  h['Access-Control-Allow-Headers'] = 'Content-Type, X-Admin-Key';
  h['Access-Control-Max-Age'] = '86400';
  return h;
}

function json(body, status, origin, allowAny) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { ...JSON_HEADERS, ...cors(origin, allowAny) },
  });
}

function adminOk(request) {
  const key = request.headers.get('X-Admin-Key') || '';
  const url = new URL(request.url);
  const qkey = url.searchParams.get('key') || '';
  return CTX.ADMIN && (key === CTX.ADMIN || qkey === CTX.ADMIN);
}

function extFor(file) {
  const name = (file && file.name) || '';
  const m = name.match(/\.([a-z0-9]+)$/i);
  if (m) return m[1].toLowerCase();
  const t = (file && file.type) || '';
  return t.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const path = url.pathname;

    // Bindings arrive on `env` in Modules format.
    CTX = {
      R2: env.BILZ_R2 || null,
      ADMIN: env.ADMIN_KEY || '',
      ALLOWED: env.ALLOWED_ORIGIN || 'https://ibravura.github.io',
    };
    const R2 = CTX.R2;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin, path.startsWith('/v/') || path.startsWith('/api/gallery')) });
    }
    if (!R2) return json({ ok: false, error: 'R2 bucket not bound (BILZ_R2)' }, 500, origin);

    // ---- health ----
    if (path === '/api/health') return json({ ok: true }, 200, origin);

    // ---- publish / update an event (Admin only) ----
    if (path === '/api/events' && request.method === 'POST') {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400, origin); }
      const ev = body.event;
      if (!ev || !ev.token || !ev.name) return json({ ok: false, error: 'event token and name required' }, 400, origin);
      await R2.put('events/' + ev.token + '.json', JSON.stringify({
        id: ev.id || '', token: ev.token, name: ev.name, date: ev.date || '',
        customer: ev.customer || '', overlay: ev.overlay || 'bloom',
        length: ev.length || 15, slowmo: !!ev.slowmo, clip: ev.clip || 'video',
        createdAt: ev.createdAt || Date.now(),
      }), { httpMetadata: { contentType: 'application/json' } });
      return json({ ok: true }, 200, origin);
    }

    // ---- upload a video (needs a valid, published event token) ----
    if (path === '/api/upload' && request.method === 'POST') {
      let form;
      try { form = await request.formData(); } catch { return json({ ok: false, error: 'bad form' }, 400, origin); }
      const token = String(form.get('token') || '');
      const videoId = String(form.get('videoId') || '');
      const file = form.get('file');
      if (!token || !videoId || !file || typeof file.arrayBuffer !== 'function') {
        return json({ ok: false, error: 'token, videoId and file required' }, 400, origin);
      }
      const meta = await R2.get('events/' + token + '.json');
      if (!meta) return json({ ok: false, error: 'unknown event token' }, 403, origin);
      const ext = extFor(file);
      const createdAt = String(form.get('createdAt') || Date.now());
      const mode = String(form.get('mode') || 'video');
      const speed = String(form.get('speed') || 'normal');
      await R2.put('videos/' + token + '/' + videoId + '.' + ext, file, {
        httpMetadata: { contentType: file.type || (ext === 'mp4' ? 'video/mp4' : 'video/webm') },
        customMetadata: { createdAt, mode, speed },
      });
      return json({ ok: true, key: 'videos/' + token + '/' + videoId + '.' + ext }, 200, origin);
    }

    // ---- public gallery (token only — unguessable link) ----
    if (path === '/api/gallery' && request.method === 'GET') {
      const token = url.searchParams.get('token') || '';
      if (!token) return json({ ok: false, error: 'token required' }, 400, origin, true);
      const meta = await R2.get('events/' + token + '.json');
      if (!meta) return json({ ok: false, error: 'gallery not found' }, 404, origin, true);
      const event = await meta.json();
      const listed = await R2.list({ prefix: 'videos/' + token + '/' });
      const videos = [];
      for (const obj of listed.objects || []) {
        const parts = obj.key.split('/');
        const file = parts[parts.length - 1];
        const id = file.replace(/\.[^.]+$/, '');
        videos.push({
          id,
          url: url.origin + '/v/' + token + '/' + file,
          mime: (obj.httpMetadata && obj.httpMetadata.contentType) || '',
          createdAt: Number((obj.customMetadata && obj.customMetadata.createdAt) || obj.uploaded || 0),
          mode: (obj.customMetadata && obj.customMetadata.mode) || 'video',
          speed: (obj.customMetadata && obj.customMetadata.speed) || 'normal',
          size: obj.size || 0,
        });
      }
      videos.sort((a, b) => b.createdAt - a.createdAt);
      return json({ ok: true, event, videos }, 200, origin, true);
    }

    // ---- stream a video file (token path only) ----
    if (path.startsWith('/v/') && request.method === 'GET') {
      const parts = path.slice(3).split('/');
      if (parts.length !== 2 || !parts[0] || !parts[1]) return json({ ok: false, error: 'not found' }, 404, origin, true);
      const obj = await R2.get('videos/' + parts[0] + '/' + parts[1]);
      if (!obj) return json({ ok: false, error: 'not found' }, 404, origin, true);
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      headers.set('etag', obj.httpEtag);
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Cache-Control', 'public, max-age=86400');
      return new Response(obj.body, { headers });
    }

    // ---- delete an event + all its videos (Admin only) ----
    if (path === '/api/delete-event' && request.method === 'POST') {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400, origin); }
      const token = String(body.token || '');
      if (!token) return json({ ok: false, error: 'token required' }, 400, origin);
      await R2.delete('events/' + token + '.json');
      let cursor;
      do {
        const listed = await R2.list({ prefix: 'videos/' + token + '/', cursor });
        for (const obj of listed.objects || []) await R2.delete(obj.key);
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
      return json({ ok: true }, 200, origin);
    }

    // ---- list all jobs (Admin only — backup overview) ----
    if (path === '/api/jobs' && request.method === 'GET') {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      const listed = await R2.list({ prefix: 'events/' });
      const jobs = [];
      for (const obj of listed.objects || []) {
        const got = await R2.get(obj.key);
        if (!got) continue;
        try { jobs.push(await got.json()); } catch {}
      }
      jobs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      return json({ ok: true, jobs }, 200, origin);
    }

    return json({ ok: false, error: 'not found' }, 404, origin);
  },
};
