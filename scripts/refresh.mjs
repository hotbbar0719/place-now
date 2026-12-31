// 웹앱에 올릴 최신 자료를 만든다: recent.json, live.json, waits.json
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { buildRecent, kstDate } from '../feed.mjs';
import { fetchRides } from '../rides.mjs';
import { record } from '../waits.mjs';
if (existsSync('.env')) process.loadEnvFile('.env');
const { live, places, cached, unmatched } = await import('../live.mjs');
const { allLots, fetchGgParking } = await import('../gyeonggi-live.mjs');
const { eventsOn } = await import('../public/logic.js');

const pub = new URL('../public/', import.meta.url), data = f => new URL(`data/${f}.json`, pub);
const recent = await buildRecent();
await writeFile(data('recent'), JSON.stringify(recent));
const snap = { at: new Date().toISOString(), places: {}, rides: {}, city: {} };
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
// 이름이 달라 못 찾은 곳은 실행 화면에 남긴다. places.json 의 tour 에 관광공사 이름을 적으면 연결된다.
if (Object.keys(unmatched).length) console.log(`::notice title=예측에 없는 이름::${Object.entries(unmatched).map(([n, l]) => `${n} ← ${l.join(', ')}`).join(' / ')}`);
// 행사·도로는 구역마다 한 번만 담는다. 행사는 끝난 것과 먼 것을 빼고 8개까지
for (const [name, l] of Object.entries(snap.places)) { const c = l.city, area = places.get(name).area; delete l.city; if (c) snap.city[area] ??= { ...c, events: eventsOn(c.events, kstDate()).slice(0, 8).map(({ on, days, from, to, ...e }) => e) }; }
// 카페처럼 따로 조회하지 않는 장소도 가까운 빈자리를 찾을 수 있게, 받은 주차장을 위치와 함께 한곳에 모은다
const lots = new Map(), put = l => l.at && lots.set(l.name + l.address, [l.name, l.address, l.total, l.free, l.updated, ...l.at.map(v => Math.round(v * 1e4) / 1e4)]);
for (const l of Object.values(snap.places)) for (const x of l.lots) { put(x); delete x.at; }
const seoulLots = lots.size;
if (process.env.GG_PARKING_KEY) try { const { info, avail } = await cached('gg', 5 * 60e3, () => fetchGgParking(process.env.GG_PARKING_KEY.trim())); allLots(info, avail).forEach(put); } catch (e) { console.error('경기도 주차장 모음', e.message); }
if (lots.size) console.log(`주차장 위치 서울 ${seoulLots}곳, 경기 ${lots.size - seoulLots}곳`);
await writeFile(data('lots'), JSON.stringify({ at: snap.at, lots: [...lots.values()] }));
const city = Object.values(snap.city);
if (city.length) console.log(`도로 ${city.filter(c => c.road).length}곳, 행사 ${city.filter(c => c.events.length).length}곳, 통제 ${city.filter(c => c.blocks.length).length}곳`);
await writeFile(data('live'), JSON.stringify(snap));

// 대기시간 기록: 저장할 곳(WAITS_DIR)이 없으면 지난번에 올린 요약을 그대로 둔다
const site = repo && `https://${owner}.github.io/${repo}/data/waits.json?t=${Date.now()}`;
let waits = site ? await fetch(site, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.json() : null).catch(() => null) : null;
if (process.env.WAITS_DIR) {
  const holidays = JSON.parse(await readFile(data('holidays'))), now = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  waits = {};
  for (const [name, pack] of Object.entries(snap.rides)) { const s = await record(process.env.WAITS_DIR, name, pack, now, holidays); if (s) { waits[name] = s; console.log('대기시간 기록', name, `평일 ${s.days.on}일, 휴일 ${s.days.off}일, 오늘`, JSON.stringify(s.today)); } }
}
if (waits) await writeFile(data('waits'), JSON.stringify(waits));


console.log('최신 자료:', recent.areas['잠실 관광특구'].at(-1).join(' '), '| 실시간 정보', Object.keys(snap.places).length, '곳');
