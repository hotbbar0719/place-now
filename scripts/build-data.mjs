// 요일별·시간별 '평소' 혼잡도를 계산해 public/data/baseline.json 으로 저장한다.
// 공휴일은 요일 평균에서 빼고 따로 모은다. 일주일에 한 번쯤 다시 돌리면 된다.
import { readFile, writeFile } from 'node:fs/promises';
import { fetchDay, buildRecent, kstDate } from '../feed.mjs';

const START = '2026-10-16'; // 공개 자료가 시작된 날
const data = new URL('../public/data/', import.meta.url);
const holidays = JSON.parse(await readFile(new URL('holidays.json', data), 'utf8'));

export function summarize(rows, holidayMap) {
  // area → kind → hour → date → [pop...]
  const tree = {};
  const days = {};
  for (const r of rows) {
    const date = r.time.slice(0, 10), hour = Number(r.time.slice(11, 13));
    const kind = holidayMap[date] ? 'H' : String(new Date(`${date}T00:00:00Z`).getUTCDay());
    (days[kind] ??= new Set()).add(date);
    const slot = (((tree[r.area] ??= {})[kind] ??= {})[hour] ??= {});
    (slot[date] ??= []).push(r.pop);
  }
  const areas = {};
  for (const [area, kinds] of Object.entries(tree)) {
    areas[area] = {};
    for (const [kind, hours] of Object.entries(kinds)) {
      areas[area][kind] = Array.from({ length: 24 }, (_, h) => {
        if (!hours[h]) return null;
        // 하루에 여러 번 수집된 날이 평균을 끌고 가지 않도록 날짜별로 먼저 평균낸다
        const v = Object.values(hours[h]).map(a => a.reduce((x, y) => x + y, 0) / a.length);
        return [Math.min(...v), v.reduce((x, y) => x + y, 0) / v.length, Math.max(...v)].map(Math.round);
      });
    }
  }
  return { areas, dayCounts: Object.fromEntries(Object.entries(days).map(([k, s]) => [k, s.size])) };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  // 웹앱에 이미 어제까지의 평균이 올라가 있으면 그대로 쓴다 (30분마다 두 달 치를 다시 받지 않도록)
  const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/');
  const live = repo && await fetch(`https://${owner}.github.io/${repo}/data/baseline.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (live?.areas && live.from === START && live.to === kstDate(-1)) {
    await writeFile(new URL('baseline.json', data), JSON.stringify(live));
    console.log('평균값은 이미 최신입니다:', live.to);
    process.exit(0);
  }
  const dates = [];
  for (let i = 1; kstDate(-i) >= START; i++) dates.push(kstDate(-i)); // 오늘은 비교 대상이라 뺀다
  const rows = [];
  for (let i = 0; i < dates.length; i += 6) {
    rows.push(...(await Promise.all(dates.slice(i, i + 6).map(fetchDay))).flat());
    process.stdout.write(`\r${Math.min(i + 6, dates.length)}/${dates.length}일`);
  }
  const out = { from: dates.at(-1), to: dates[0], ...summarize(rows, holidays) };
  await writeFile(new URL('baseline.json', data), JSON.stringify(out));
  await writeFile(new URL('recent.json', data), JSON.stringify(await buildRecent()));
  console.log(`\n장소 ${Object.keys(out.areas).length}곳, 표본 일수`, out.dayCounts);
}
