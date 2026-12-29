// 놀이기구 대기시간을 날짜별 파일로 쌓고(data 브랜치), 요일 구분·시간대별 평균으로 줄여 화면에 넘긴다.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
const avg = l => l.reduce((a, b) => a + b, 0) / l.length;
const read = async f => { try { return JSON.parse(await readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

// 하루 파일: { t: ['10:03', ...], r: { 놀이기구: [분 또는 null, ...] } }
export function addSample(day, pack, clock) {
  const timed = pack.list.filter(x => x[1] === 'OPERATING' && x[2] != null);
  if (timed.length < 3 || (pack.hours && (clock < pack.hours[0] || clock >= pack.hours[1]))) return null;
  const d = day || { t: [], r: {} }, m = s => +s.slice(0, 2) * 60 + +s.slice(3), last = d.t.at(-1);
  if (last && m(clock) - m(last) < 4) return null; // 방금 적었으면 건너뛴다
  const n = d.t.push(clock);
  for (const [name, , w] of timed) { d.r[name] ??= Array(n - 1).fill(null); d.r[name][n - 1] = w; }
  for (const k in d.r) while (d.r[k].length < n) d.r[k].push(null);
  return d;
}

// 시간대마다 하루치를 먼저 평균내고 날짜끼리 평균낸다. on = 평일, off = 주말·공휴일
export function summarize(files, holidays, today) {
  const out = { days: { on: 0, off: 0 }, from: files[0]?.date ?? null, hour: { on: {}, off: {} }, rides: {}, today: {} }, all = { on: {}, off: {} }, each = {};
  for (const { date, day } of files) {
    const kind = holidays[date] || [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()) ? 'off' : 'on', byHour = {};
    if (date !== today) out.days[kind]++;
    for (const [name, list] of Object.entries(day.r)) {
      const h = {};
      list.forEach((w, i) => w != null && (h[+day.t[i].slice(0, 2)] ??= []).push(w));
      for (const k in h) { const v = avg(h[k]); (byHour[k] ??= []).push(v); if (date !== today) (((each[name] ??= { on: {}, off: {} })[kind])[k] ??= []).push(v); }
    }
    for (const k in byHour) if (date === today) out.today[k] = Math.round(avg(byHour[k])); else (all[kind][k] ??= []).push(avg(byHour[k]));
  }
  const flat = o => Object.fromEntries(Object.entries(o).map(([k, l]) => [k, Math.round(avg(l))]));
  for (const k of ['on', 'off']) out.hour[k] = flat(all[k]);
  for (const n in each) out.rides[n] = { on: flat(each[n].on), off: flat(each[n].off) };
  return out;
}

export async function record(dir, park, pack, now, holidays) {
  const folder = `${dir}/waits/${park}`, date = now.slice(0, 10), file = `${folder}/${date}.json`;
  await mkdir(folder, { recursive: true });
  const day = addSample(await read(file), pack, now.slice(11, 16));
  if (day) await writeFile(file, JSON.stringify(day));
  const names = (await readdir(folder)).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(-90);
  if (!names.length) return null;
  return summarize(await Promise.all(names.map(async f => ({ date: f.slice(0, 10), day: await read(`${folder}/${f}`) }))), holidays, date);
}
