/**
 * Bilz Booth — backup + hosted gallery Worker (v2.36 asset sync)
 *
 * Deploy in Cloudflare (see SETUP.md). Bindings / secrets:
 *   - R2 bucket binding, variable name: BILZ_R2  (bucket: bilz-booth-videos)
 *   - Secret ADMIN_KEY: long random string (admin endpoints only)
 *   - Secret ALLOWED_ORIGIN: e.g. https://ibravura.github.io
 *
 * Storage layout in R2 (nothing is public — every route goes through this Worker):
 *   events/<token>.json        event metadata (name, date, customer, settings)
 *   videos/<token>/<id>.mp4    the video file (custom metadata: createdAt, mode, speed)
 *   assets/<token>/<kind>      v2.36: event overlay/music/photoTemplate file
 *                              (Admin key only — never public, never guest)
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
  // Header only: a ?key= admin key leaks into history/logs/referrers.
  const key = request.headers.get('X-Admin-Key') || '';
  const a = String(key), b = String(CTX.ADMIN || '');
  if (!b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const TOKEN_RE = /^[A-Za-z0-9_-]{8,64}$/;
const ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const MEDIA_TYPES = { mp4: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };

function extFor(file) {
  // Allowlist only: never store/serve html/svg/etc. under a guest link.
  const name = (file && file.name) || '';
  const m = name.match(/\.([a-z0-9]+)$/i);
  const ext = m ? m[1].toLowerCase() : '';
  if (MEDIA_TYPES[ext]) return ext === 'jpeg' ? 'jpg' : ext;
  const t = (file && file.type) || '';
  if (t.indexOf('jpeg') !== -1 || t.indexOf('jpg') !== -1) return 'jpg';
  if (t.indexOf('png') !== -1) return 'png';
  return t.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
}

/* v2.12: simple per-IP rate limiting (per-isolate memory). */
const RL = new Map();
function rateLimited(ip, key, max, windowMs) {
  const now = Date.now();
  const k = (ip || 'unknown') + ':' + key;
  const rec = RL.get(k);
  if (!rec || now - rec.start > windowMs) { RL.set(k, { start: now, count: 1 }); return false; }
  rec.count += 1;
  if (RL.size > 5000) { for (const [kk, vv] of RL) if (now - vv.start > windowMs) RL.delete(kk); }
  return rec.count > max;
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

    // ---- v2.12 rate limits (per IP, per minute) ----
    const ip = request.headers.get('CF-Connecting-IP') || '';
    if (path === '/api/upload' && request.method === 'POST' && rateLimited(ip, 'upload', 20, 60000))
      return json({ ok: false, error: 'too many requests' }, 429, origin);
    if (path === '/api/gallery' && request.method === 'GET' && rateLimited(ip, 'gallery', 60, 60000))
      return json({ ok: false, error: 'too many requests' }, 429, origin);
    if (path === '/api/events' && request.method === 'POST' && rateLimited(ip, 'events', 30, 60000))
      return json({ ok: false, error: 'too many requests' }, 429, origin);
    if (path === '/api/asset' && request.method === 'POST' && rateLimited(ip, 'asset-up', 30, 60000))
      return json({ ok: false, error: 'too many requests' }, 429, origin);
    if (path === '/api/asset' && request.method === 'GET' && rateLimited(ip, 'asset-down', 60, 60000))
      return json({ ok: false, error: 'too many requests' }, 429, origin);

    // ---- health ----
    if (path === '/api/health') return json({ ok: true }, 200, origin);

    // ---- publish / update an event (Admin only) ----
    if (path === '/api/events' && request.method === 'POST') {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400, origin); }
      const ev = body.event;
      if (!ev || !TOKEN_RE.test(String(ev.token || '')) || !ev.name) return json({ ok: false, error: 'event token and name required' }, 400, origin);
      await R2.put('events/' + ev.token + '.json', JSON.stringify({
        id: String(ev.id || '').slice(0, 64), token: ev.token, name: String(ev.name).slice(0, 200), date: String(ev.date || '').slice(0, 32),
        customer: String(ev.customer || '').slice(0, 200), overlay: ev.overlay || 'bloom',
        length: ev.length || 15, slowmo: !!ev.slowmo, clip: ev.clip || 'video',
        createdAt: ev.createdAt || Date.now(),
        // v2.36 additive: keep the rest of the event setup so another
        // device syncs the same event (music ref + asset fingerprints).
        // Older app versions simply ignore these extra fields.
        slowmoMode: ev.slowmoMode || '', animation: ev.animation || 'none',
        boothMode: ev.boothMode || 'video', photoTemplate: ev.photoTemplate || 'strip',
        photoDesign: ev.photoDesign || 'classic',
        music: ev.music || 'none', musicFileName: ev.musicFileName || '',
        assetRev: (ev.assetRev && typeof ev.assetRev === 'object') ? ev.assetRev : {},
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
      if (!TOKEN_RE.test(token) || !ID_RE.test(videoId) || !file || typeof file.arrayBuffer !== 'function') {
        return json({ ok: false, error: 'token, videoId and file required' }, 400, origin);
      }
      if (file.size > 100 * 1024 * 1024) return json({ ok: false, error: 'file too large' }, 413, origin);
      const meta = await R2.get('events/' + token + '.json');
      if (!meta) return json({ ok: false, error: 'unknown event token' }, 403, origin);
      const ext = extFor(file);
      const createdAt = String(form.get('createdAt') || Date.now());
      const mode = String(form.get('mode') || 'video');
      const speed = String(form.get('speed') || 'normal');
      await R2.put('videos/' + token + '/' + videoId + '.' + ext, file, {
        httpMetadata: { contentType: MEDIA_TYPES[ext] },
        customMetadata: { createdAt, mode, speed },
      });
      return json({ ok: true, key: 'videos/' + token + '/' + videoId + '.' + ext }, 200, origin);
    }

    // ---- public gallery (token only — unguessable link) ----
    if (path === '/api/gallery' && request.method === 'GET') {
      const token = url.searchParams.get('token') || '';
      if (!TOKEN_RE.test(token)) return json({ ok: false, error: 'token required' }, 400, origin, true);
      const meta = await R2.get('events/' + token + '.json');
      if (!meta) return json({ ok: false, error: 'gallery not found' }, 404, origin, true);
      const stored = await meta.json();
      // v2.36: music ref + asset fingerprints are operator setup, not
      // guest data — keep them out of the public gallery response.
      // Public gallery allowlist: never expose customer/operator fields.
      const event = { name: stored.name || '', date: stored.date || '', overlay: stored.overlay || '', boothMode: stored.boothMode || 'video' };
      const listed = await R2.list({ prefix: 'videos/' + token + '/' });
      const videos = [];
      for (const obj of listed.objects || []) {
        const parts = obj.key.split('/');
        const file = parts[parts.length - 1];
        const id = file.replace(/\.[^.]+$/, '');
        videos.push({
          id,
          url: url.origin + '/v/' + token + '/' + file,
          mime: MEDIA_TYPES[(file.split('.').pop() || '').toLowerCase()] || '',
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
    // v2.89: Range support so a QR scan starts playing immediately
    // (206 partial content) instead of downloading/loading first.
    if (path.startsWith('/v/') && (request.method === 'GET' || request.method === 'HEAD')) {
      const parts = path.slice(3).split('/');
      if (parts.length !== 2 || !TOKEN_RE.test(parts[0]) || !/^[A-Za-z0-9_-]{4,64}\.(mp4|webm|jpg|jpeg|png)$/i.test(parts[1])) return json({ ok: false, error: 'not found' }, 404, origin, true);
      const key = 'videos/' + parts[0] + '/' + parts[1];
      const rangeHdr = request.headers.get('Range');
      let range = null;
      if (rangeHdr) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHdr.trim());
        if (m && (m[1] !== '' || m[2] !== '')) {
          range = m[1] === '' ? { suffix: parseInt(m[2], 10) }
            : { offset: parseInt(m[1], 10), length: m[2] === '' ? undefined : parseInt(m[2], 10) - parseInt(m[1], 10) + 1 };
          if (range.length !== undefined && range.length <= 0) range = null;
        }
      }
      const obj = await R2.get(key, range ? { range } : undefined);
      if (!obj) return json({ ok: false, error: 'not found' }, 404, origin, true);
      const headers = new Headers();
      // Force a safe media type (legacy objects included) + nosniff.
      headers.set('Content-Type', MEDIA_TYPES[(parts[1].split('.').pop() || '').toLowerCase()] || 'application/octet-stream');
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('etag', obj.httpEtag);
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
      headers.set('Accept-Ranges', 'bytes');
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      if (range && obj.range) {
        const start = obj.range.offset || 0;
        const len = obj.range.length !== undefined ? obj.range.length : obj.size - start;
        headers.set('Content-Range', 'bytes ' + start + '-' + (start + len - 1) + '/' + obj.size);
        headers.set('Content-Length', String(len));
        return new Response(request.method === 'HEAD' ? null : obj.body, { status: 206, headers });
      }
      headers.set('Content-Length', String(obj.size));
      return new Response(request.method === 'HEAD' ? null : obj.body, { headers });
    }

    // ---- delete an event + all its videos (Admin only) ----
    if (path === '/api/delete-event' && request.method === 'POST') {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400, origin); }
      const token = String(body.token || '');
      if (!TOKEN_RE.test(token)) return json({ ok: false, error: 'token required' }, 400, origin);
      await R2.delete('events/' + token + '.json');
      let cursor;
      do {
        const listed = await R2.list({ prefix: 'videos/' + token + '/', cursor });
        for (const obj of listed.objects || []) await R2.delete(obj.key);
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
      // v2.36: the event's synced overlay/music/template go with it.
      cursor = undefined;
      do {
        const listed = await R2.list({ prefix: 'assets/' + token + '/', cursor });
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

    // ---- shared settings (Admin only) — v2.22: the Admin PIN record ----
    // Only the salt + hash travel, never the PIN itself. A changed PIN beats
    // the default; the latest change wins (see syncPinFromCloud in the app).
    if (path === '/api/settings' && request.method === 'GET') {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      const got = await R2.get('settings.json');
      if (!got) return json({ ok: true, settings: null }, 200, origin);
      try { return json({ ok: true, settings: await got.json() }, 200, origin); }
      catch { return json({ ok: true, settings: null }, 200, origin); }
    }
    if (path === '/api/settings' && request.method === 'POST') {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400, origin); }
      const st = (body && body.settings) || {};
      if (!st.pinHash || !st.pinSalt || String(st.pinHash).length > 256 || String(st.pinSalt).length > 256) return json({ ok: false, error: 'pin required' }, 400, origin);
      await R2.put('settings.json', JSON.stringify({ pinSalt: st.pinSalt, pinHash: st.pinHash, updatedAt: st.updatedAt || Date.now() }), { httpMetadata: { contentType: 'application/json' } });
      return json({ ok: true }, 200, origin);
    }

    // ---- v2.36 event assets: custom overlay / music / photo template ----
    // Admin key ONLY (header). Guests never reach these; gallery/video
    // routes above are untouched. One file per kind per event token:
    //   assets/<token>/overlay | music | photoTemplate
    // Display metadata (name/size/dims/duration/rev) rides in query
    // params on upload and response headers on download, so the app can
    // rebuild its local library record exactly.
    if (path === '/api/asset' && (request.method === 'POST' || request.method === 'GET')) {
      if (!adminOk(request)) return json({ ok: false, error: 'unauthorized' }, 401, origin);
      const token = String(url.searchParams.get('token') || '');
      const kind = String(url.searchParams.get('kind') || '');
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) return json({ ok: false, error: 'bad token' }, 400, origin);
      if (kind !== 'overlay' && kind !== 'music' && kind !== 'photoTemplate')
        return json({ ok: false, error: 'bad kind' }, 400, origin);
      const key = 'assets/' + token + '/' + kind;
      if (request.method === 'POST') {
        const buf = await request.arrayBuffer();
        if (!buf || !buf.byteLength) return json({ ok: false, error: 'empty body' }, 400, origin);
        if (buf.byteLength > 25 * 1024 * 1024) return json({ ok: false, error: 'too large' }, 413, origin);
        const meta = {};
        for (const k of ['name', 'rev', 'width', 'height', 'duration']) {
          const v = url.searchParams.get(k);
          if (v) meta[k] = String(v).slice(0, 200);
        }
        await R2.put(key, buf, {
          httpMetadata: { contentType: kind === 'music' ? 'audio/mpeg' : 'image/png' },
          customMetadata: meta,
        });
        return json({ ok: true, key, size: buf.byteLength }, 200, origin);
      }
      const obj = await R2.get(key);
      if (!obj) return json({ ok: false, error: 'asset not found' }, 404, origin);
      const headers = new Headers(cors(origin, false));
      obj.writeHttpMetadata(headers);
      headers.set('etag', obj.httpEtag);
      headers.set('Cache-Control', 'private, no-store');
      const cm = obj.customMetadata || {};
      for (const k of ['name', 'rev', 'width', 'height', 'duration']) {
        if (cm[k]) headers.set('X-Asset-' + k, cm[k]);
      }
      headers.set('Access-Control-Expose-Headers', 'X-Asset-name, X-Asset-rev, X-Asset-width, X-Asset-height, X-Asset-duration, Content-Type');
      return new Response(obj.body, { headers });
    }

    return json({ ok: false, error: 'not found' }, 404, origin);
  },
};
