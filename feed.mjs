// 서울 실시간 도시데이터를 1시간마다 쌓아 둔 공개 저장소(jinhaun/seoul-data)를 읽는다.
// 원자료: 서울 열린데이터광장 (공공누리 제1유형: 출처표시)
const BASE = process.env.FEED_BASE ||
  'https://raw.githubusercontent.com/jinhaun/seoul-data/HEAD/data/realtime';

export const kstDate = (offsetDays = 0, now = Date.now()) =>
  new Date(now + 9 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (cell !== '' || row.length) { row.push(cell); rows.push(row); row = []; cell = ''; }
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() ?? [];
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

// 연결이 끊기거나 서버가 잠깐 바쁘면(429, 5xx) 쉬었다가 다시 받는다
export async function patient(url, { tries = 4, wait = 1500 } = {}) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) }).catch(e => { if (i >= tries) throw e; });
    if (res && (i >= tries || (res.status !== 429 && res.status < 500))) return res;
    await new Promise(r => setTimeout(r, wait * i));
  }
}

// 하루치 → [{area, time:'YYYY-MM-DD HH:mm', level, pop}]
export async function fetchDay(date) {
  const res = await patient(`${BASE}/${date.slice(0, 7)}/${date}.csv`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`혼잡도 자료 ${date}: HTTP ${res.status}`);
  return parseCsv(await res.text()).flatMap(r => {
    const lo = Number(r['인구_최소']), hi = Number(r['인구_최대']);
    if (!r['인구기준시각'] || !(hi > 0)) return [];
    return [{ area: r['장소'], time: r['인구기준시각'], level: r['혼잡도'], pop: Math.round((lo + hi) / 2),
      sky: [r['기온'], r['강수형태'], r['미세먼지'], r['초미세먼지']] }];
  });
}

// 최근 며칠을 장소별로 묶는다. 같은 시간대에 여러 번 수집됐으면 마지막 값만 쓴다.
export function groupRecent(rows) {
  const areas = {};
  for (const r of [...rows].sort((a, b) => a.time.localeCompare(b.time))) {
    const list = (areas[r.area] ??= []);
    const item = [r.time, r.level, r.pop];
    if (list.at(-1)?.[0].slice(0, 13) === r.time.slice(0, 13)) list[list.length - 1] = item;
    else list.push(item);
  }
  return areas;
}

// 장소별 가장 최근 날씨 [시각, 기온, 강수형태, 미세먼지, 초미세먼지]
export function latestSky(rows) {
  const out = {};
  for (const r of rows) if (r.sky?.[0] !== '' && r.sky && !(out[r.area]?.[0] > r.time)) out[r.area] = [r.time, ...r.sky];
  return out;
}

export async function buildRecent(days = 3) {
  const dates = Array.from({ length: days }, (_, i) => kstDate(i - days + 1));
  const rows = (await Promise.all(dates.map(fetchDay))).flat();
  if (!rows.length) throw new Error('최근 혼잡도 자료가 비어 있습니다');
  return { builtAt: new Date().toISOString(), areas: groupRecent(rows), sky: latestSky(rows) };
}
