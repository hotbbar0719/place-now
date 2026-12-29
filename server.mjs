import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { buildRecent } from './feed.mjs';
import { live, places, cached } from './live.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');
const PORT = Number(process.env.PORT || 3000);
const root = new URL('./public/', import.meta.url);
const TYPES = { html: 'text/html', json: 'application/json', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };

const send = (res, status, body, type = 'json') => {
  res.writeHead(status, { 'content-type': `${TYPES[type]}; charset=utf-8`, 'cache-control': 'no-cache' });
  res.end(type === 'json' && typeof body !== 'string' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body);
};

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/data/recent.json') {
      try { return send(res, 200, await cached('recent', 5 * 60e3, buildRecent)); }
      catch (e) { console.error('최신 자료 실패, 저장본 사용:', e.message); } // 아래 정적 파일로 넘어간다
    }
    if (url.pathname === '/api/live') {
      const p = places.get(url.searchParams.get('place'));
      return p ? send(res, 200, await live(p)) : send(res, 400, { error: '지원하지 않는 장소입니다' });
    }
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^((data|icons|vendor\/leaflet)\/)?[\w-]+\.(html|json|js|css|png|webmanifest)$/.test(path)) return send(res, 404, { error: '없음' });
    send(res, 200, await readFile(new URL(path, root)), path.split('.').pop());
  } catch (e) {
    if (e.code === 'ENOENT') return send(res, 404, { error: '없음' });
    // fetch 오류에는 키가 든 주소가 섞일 수 있어 메시지만 남긴다
    console.error(url.pathname, e.message);
    send(res, 502, { error: '자료를 불러오지 못했습니다' });
  }
});
server.listen(PORT, () => console.log(`http://localhost:${PORT}`));
