// 정지 화면(공유 페이지)과 파일 하나짜리 버전에 넣을 최신 자료를 만든다: recent.json, live.json, dist/place-now.html
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { buildRecent, kstDate } from '../feed.mjs';
import { fetchRides } from '../rides.mjs';
if (existsSync('.env')) process.loadEnvFile('.env');
const { live, places } = await import('../live.mjs');

const pub = new URL('../public/', import.meta.url), data = f => new URL(`data/${f}.json`, pub);
const recent = await buildRecent();
await writeFile(data('recent'), JSON.stringify(recent));
const snap = { at: new Date().toISOString(), places: {}, rides: {} };
for (const p of [...places.values()].filter(p => p.park))
  try { snap.rides[p.name] = await fetchRides(p.park, kstDate()); } catch (e) { console.error(p.name, e.message); }
// 지난번에 올린 자료를 받아 하루 단위 정보는 다시 쓴다
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/');
const prev = repo ? await fetch(`https://${owner}.github.io/${repo}/data/live.json?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.json() : null).catch(() => null) : null;
if (process.env.SEOUL_API_KEY || process.env.GG_PARKING_KEY || process.env.DATA_GO_KR_KEY)
{
  // 서울시 서버가 한꺼번에 부르면 오류를 내서 5곳씩 나눠 받는다
  const queue = [...places.values()];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let p; (p = queue.shift());) snap.places[p.name] = await live(p, prev?.places?.[p.name]);
  }));
}
const count = f => { const l = Object.values(snap.places).map(x => x[f]); return `${l.filter(x => x === 'ok').length}곳 성공, ${l.filter(x => x === 'error').length}곳 실패`; };
if (Object.keys(snap.places).length) console.log(`주차 ${count('parking')} / 예측 ${count('tour')} / 관광안내 ${count('guide')}`);
await writeFile(data('live'), JSON.stringify(snap));

const all = Object.fromEntries(await Promise.all(['places', 'baseline', 'recent', 'holidays', 'live', 'areas'].map(async f => [f, JSON.parse(await readFile(data(f)))])));
const logic = (await readFile(new URL('logic.js', pub), 'utf8')).replace(/^export /gm, '');
const html = await readFile(new URL('index.html', pub), 'utf8');
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(new URL('../dist/place-now.html', import.meta.url),
  html.replace(/<!--pwa-->.*<!--\/pwa-->\n/, '').replace(/<script type="module">\nimport .*\n/, () => `<script>window.PN_DATA=${JSON.stringify(all).replace(/</g, '\\u003c')}</script>\n<script type="module">\n${logic}\n`));
console.log('최신 자료:', recent.areas['잠실 관광특구'].at(-1).join(' '), '| 실시간 정보', Object.keys(snap.places).length, '곳');
