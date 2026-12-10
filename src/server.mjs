import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { create, join, act, view, replay } from './engine.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const local = path.join(root, '.local');
fs.mkdirSync(local, { recursive: true });
const save = path.join(local, 'sessions-v03.json');

let sessions = {};
try {
  sessions = JSON.parse(fs.readFileSync(save, 'utf8'));
  for (const s of Object.values(sessions)) {
    s.presence = { michael: 0, liv: 0 };
    s.lastTick = Date.now();
  }
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}

function persist() {
  fs.writeFileSync(save + '.tmp', JSON.stringify(sessions));
  fs.renameSync(save + '.tmp', save);
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'content/asset_manifest.json'), 'utf8'));
const publicRoot = path.join(root, 'public');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav'
};

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

async function body(req) {
  let data = '';
  for await (const b of req) {
    data += b;
    if (data.length > 16384) throw Error('Request too large');
  }
  return JSON.parse(data || '{}');
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname.startsWith('/api/')) {
      if (req.method === 'POST' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
        return send(res, 403, { error: 'Cross-origin request rejected' });
      }
      if (u.pathname === '/api/create' && req.method === 'POST') {
        const b = await body(req);
        const s = create(undefined, Date.now(), b.mode);
        sessions[s.id] = s;
        persist();
        return send(res, 200, { id: s.id, token: s.tokens.michael, invite: s.invite });
      }

      const s = sessions[u.searchParams.get('id')];
      if (!s) return send(res, 404, { error: 'Session not found' });

      if (u.pathname === '/api/join' && req.method === 'POST') {
        const b = await body(req);
        const token = join(s, b.invite);
        persist();
        return send(res, 200, { id: s.id, token });
      }

      const token = req.headers.authorization?.replace(/^Bearer /, '');
      const role = Object.keys(s.tokens).find(r => s.tokens[r] && s.tokens[r] === token);
      if (!role) return send(res, 403, { error: 'Invalid session token' });

      if (u.pathname === '/api/state' && req.method === 'GET') {
        return send(res, 200, view(s, role));
      }
      if (u.pathname === '/api/action' && req.method === 'POST') {
        act(s, role, await body(req));
        persist();
        return send(res, 200, view(s, role));
      }
      if (u.pathname === '/api/replay' && req.method === 'POST') {
        if (role !== 'michael') throw Error('Host starts replay');
        const b = await body(req);
        const n = replay(s, b.chapter, b.newSeed, Date.now(), b.caseVariant);
        sessions[n.id] = n;
        persist();
        return send(res, 200, { id: n.id, token: n.tokens.michael, invite: n.invite });
      }
      if (u.pathname === '/api/follow-replay' && req.method === 'POST') {
        if (role !== 'liv') throw Error('Partner joins replay');
        const targetId = s.nextReplay?.id;
        const target = targetId ? sessions[targetId] : null;
        if (!target || !target.invite) throw Error('Replay session unavailable or already joined');
        const newToken = join(target, target.invite);
        persist();
        return send(res, 200, { id: target.id, token: newToken });
      }
      return send(res, 404, { error: 'Unknown endpoint' });
    }

    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

    if (u.pathname === '/asset-map') {
      const approved = manifest.filter(
        a => /^[A-F]\d\d$/.test(a.ID) || ['X01', 'X02', 'X03', 'X04', 'X05', 'X06', 'X07'].includes(a.ID)
      );
      return send(
        res,
        200,
        approved.map(a => ({
          id: a.ID,
          url: fs.existsSync(path.join(publicRoot, 'references', ...a.RelativePath.split(/[\\/]/)))
            ? '/references/' + a.RelativePath.replaceAll('\\', '/').split('/').map(encodeURIComponent).join('/')
            : fs.existsSync(path.join(publicRoot, 'preview', a.ID + '.webp'))
              ? '/preview/' + a.ID + '.webp'
              : '',
          notes: a.Notes
        }))
      );
    }

    const f = path.resolve(publicRoot, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!f.startsWith(publicRoot + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
      return send(res, 404, { error: 'Not found' });
    }
    res.writeHead(200, {
      'Content-Type': mime[path.extname(f).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    send(res, 400, { error: e.message });
  }
});

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
server.listen(port, host, () => console.log(`Shift starter: http://${host}:${port}`));
setInterval(() => {
  try {
    persist();
  } catch (e) {
    console.error('Checkpoint write failed:', e.message);
  }
}, 5000).unref();
