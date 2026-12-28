// 장소 하나의 실시간 정보를 모은다. 자료 하나가 실패해도 나머지는 보여 준다.
// 상태: off(키 없음) / ok / error
import { readFile } from 'node:fs/promises';
import { fetchLive } from './seoul-live.mjs';
import { fetchGgParking, nearbyLots, fetchForecast, pickForecast } from './gyeonggi-live.mjs';
import { fetchTourInfo } from './tour-info.mjs';

const read = async f => JSON.parse(await readFile(new URL(`./public/data/${f}.json`, import.meta.url)));
export const curated = (await read('places')).places;
export const places = new Map([...Object.keys((await read('baseline')).areas).map(a => [a, { name: a, area: a }]), ...curated.map(p => [p.name, p])]);

const cache = new Map();
export async function cached(key, ttlMs, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

// 관광공사 API 는 하루 1,000번까지다. 하루 단위 자료라 지난번 결과(prev)가 20시간 안이면 다시 묻지 않는다.
const recentEnough = t => t && Date.now() - Date.parse(t) < 20 * 3600e3;

export async function live(p, prev = {}) {
  const [seoul, gg, tour] = ['SEOUL_API_KEY', 'GG_PARKING_KEY', 'DATA_GO_KR_KEY'].map(k => process.env[k]?.trim());
  const out = { now: null, lots: [], forecast: null, info: null, parking: 'off', tour: 'off', guide: 'off' };
  const run = async (field, job) => {
    try { await job(); out[field] = 'ok'; }
    catch (e) { console.error(p.name, e.message); if (out[field] !== 'ok') out[field] = 'error'; }
  };
  await Promise.all([
    p.area && seoul && run('parking', async () => {
      const s = await cached(`seoul:${p.area}`, 3 * 60e3, () => fetchLive(p.area, seoul));
      out.now = s.now; out.lots.push(...s.lots);
    }),
    p.sigungu && gg && run('parking', async () => {
      const { info, avail } = await cached('gg', 5 * 60e3, () => fetchGgParking(gg));
      out.lots.push(...nearbyLots(info, avail, p.at));
    }),
    p.sigungu && tour && run('tour', async () => {
      if (recentEnough(prev.forecastAt)) { out.forecast = prev.forecast; out.forecastAt = prev.forecastAt; return; }
      const items = await cached(`tour:${p.sigungu}`, 12 * 3600e3, () => fetchForecast(p.sigungu, tour));
      out.forecast = pickForecast(items, p.tour || p.name);
      out.forecastAt = new Date().toISOString();
    }),
    tour && run('guide', async () => {
      if (recentEnough(prev.infoAt)) { out.info = prev.info; out.infoAt = prev.infoAt; return; }
      out.info = await cached(`info:${p.name}`, 24 * 3600e3, () => fetchTourInfo(p.tour || p.name, p.at, tour));
      out.infoAt = new Date().toISOString();
    })
  ]);
  return out;
}
