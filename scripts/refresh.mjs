// 정지 화면(공유 페이지)과 파일 하나짜리 버전에 넣을 최신 자료를 만든다: recent.json, live.json, dist/place-now.html
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { buildRecent, kstDate } from '../feed.mjs';
import { fetchRides } from '../rides.mjs';
if (existsSync('.env')) process.loadEnvFile('.env');
const { live, curated } = await import('../live.mjs');

const pub = new URL('../public/', import.meta.url), data = f => new URL(`data/${f}.json`, pub);
const recent = await buildRecent();
await writeFile(data('recent'), JSON.stringify(recent));
const snap = { at: new Date().toISOString(), places: {}, rides: {} };
for (const p of curated.filter(p => p.park))
  try { snap.rides[p.name] = await fetchRides(p.park, kstDate()); } catch (e) { console.error(p.name, e.message); }
if (process.env.SEOUL_API_KEY || process.env.GG_PARKING_KEY || process.env.DATA_GO_KR_KEY)
  for (const p of curated) snap.places[p.name] = await live(p);
await writeFile(data('live'), JSON.stringify(snap));

const all = Object.fromEntries(await Promise.all(['places', 'baseline', 'recent', 'holidays', 'live', 'areas'].map(async f => [f, JSON.parse(await readFile(data(f)))])));
const html = await readFile(new URL('index.html', pub), 'utf8');
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(new URL('../dist/place-now.html', import.meta.url),
  html.replace(/<!--pwa-->.*<!--\/pwa-->\n/, '').replace('<script>\n{', () => `<script>window.PN_DATA=${JSON.stringify(all).replace(/</g, '\\u003c')}</script>\n<script>\n{`));
console.log('최신 자료:', recent.areas['잠실 관광특구'].at(-1).join(' '), '| 실시간 정보', Object.keys(snap.places).length, '곳');
