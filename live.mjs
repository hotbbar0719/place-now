// 장소 하나의 실시간 정보를 모은다. 자료 하나가 실패해도 나머지는 보여 준다.
// 상태: off(키 없음) / ok / error
import { readFile } from 'node:fs/promises';
import { fetchLive } from './seoul-live.mjs';
import { fetchGgParking, nearbyLots, fetchForecast, pickForecast } from './gyeonggi-live.mjs';
import { fetchTourInfo } from './tour-info.mjs';

const read = async f => JSON.parse(await readFile(new URL(`./public/data/${f}.json`, import.meta.url)));
export const curated = (await read('places')).places;
export const places = new Map([...Object.keys((await read('baseline')).areas).map(a => [a, { name: a, area: a, basic: true }]), ...curated.map(p => [p.name, p])]);

export const unmatched = {}; // 관광공사 예측에서 같은 이름을 찾지 못한 서울 장소. 구 코드 → { want, names: 같은 구에 있는 이름들 }
const cache = new Map();
export async function cached(key, ttlMs, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = Promise.resolve().then(load); // 실패도 1분은 기억해 같은 요청을 되풀이하지 않는다
  const entry = { at: Date.now(), value };
  cache.set(key, entry);
  value.catch(() => { entry.at = Date.now() - ttlMs + 60e3; });
  return value;
}

// 관광공사 API 는 하루 1,000번까지다. 하루 단위 자료라 지난번 결과(prev)가 20시간 안이면 다시 묻지 않는다.
const RULE = 2; // 이름 찾는 규칙을 바꾸면 올린다. 20시간을 기다리지 않고 한 번 다시 찾는다
const within = (t, hours) => t && Date.now() - Date.parse(t) < hours * 3600e3;
const recentEnough = t => within(t, 20);
// 새로 받지 못하면 사흘 안에 받은 지난번 결과를 그대로 쓴다. 받은 때를 바꾸지 않아 다음 갱신에서 다시 묻는다.
const orOld = (load, old, usable) => load().catch(e => { if (!usable) throw e; console.error(e.message, '→ 지난번 결과 사용'); return old; });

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
      out.now = s.now; out.lots.push(...s.lots); out.city = s.city;
    }),
    p.sigungu && gg && run('parking', async () => {
      const { info, avail } = await cached('gg', 5 * 60e3, () => fetchGgParking(gg));
      out.lots.push(...nearbyLots(info, avail, p.at));
    }),
    (p.sigungu || p.gu) && tour && run('tour', async () => {
      const code = p.sigungu || p.gu, want = p.tour || p.name, key = `${want}#${RULE}`;
      if (recentEnough(prev.forecastAt) && prev.forecastFor === key) { out.forecast = prev.forecast; out.forecastAt = prev.forecastAt; out.forecastFor = key; return; }
      const items = await orOld(() => cached(`tour:${code}`, 12 * 3600e3, () => fetchForecast(code, tour)), null, prev.forecast && prev.forecastFor === key && within(prev.forecastAt, 72));
      if (!items) { out.forecast = prev.forecast; out.forecastAt = prev.forecastAt; out.forecastFor = key; return; }
      out.forecast = pickForecast(items, want, !!p.gu);
      out.forecastAt = new Date().toISOString(); out.forecastFor = key;
      if (!out.forecast && p.gu) (unmatched[p.gu] ??= { want: [], names: [...new Set(items.map(i => i.tAtsNm))] }).want.push(want);
    }),
    tour && !p.basic && run('guide', async () => {
      out.infoFor = p.info || (p.sigungu && p.tour) || p.name; // 서울의 tour 는 예측에만 쓰는 이름이다
      if (recentEnough(prev.infoAt) && prev.infoFor === out.infoFor) { out.info = prev.info; out.infoAt = prev.infoAt; return; }
      const old = {}, got = await orOld(() => cached(`info:${p.name}`, 24 * 3600e3, () => fetchTourInfo(out.infoFor, p.at, tour)), old, prev.info && prev.infoFor === out.infoFor && within(prev.infoAt, 72));
      out.info = got === old ? prev.info : got; out.infoAt = got === old ? prev.infoAt : new Date().toISOString();
    })
  ]);
  return out;
}
