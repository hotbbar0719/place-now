// 화면과 상관없는 판단 규칙. 브라우저와 시험(node --test)이 같이 쓴다.
export const LEVELS = ['여유', '보통', '약간 붐빔', '붐빔'];
const DAY = '일월화수목금토';
export const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();
const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const norm = s => String(s ?? '').toLowerCase().replace(/[\s·()[\]]/g, '');

/* ── 검색 ── */
// 한글을 자모로 풀어 한 획 차이의 오타(롯대월드, 에버렌드)를 잡는다. 겹모음 ㅐ·ㅔ, ㅙ·ㅚ·ㅞ 는 같은 소리로 본다.
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'], SAME = { ㅔ: 'ㅐ', ㅖ: 'ㅒ', ㅚ: 'ㅙ', ㅞ: 'ㅙ' };
export const jamo = s => [...norm(s)].flatMap(c => {
  const i = c.charCodeAt(0) - 0xac00;
  if (i < 0 || i > 11171) return [c];
  const v = JUNG[Math.floor(i % 588 / 28)], t = i % 28;
  return [CHO[Math.floor(i / 588)], SAME[v] || v, ...(t ? ['받' + t] : [])];
});
function edits(a, b) {
  let row = b.map((_, i) => i + 1); row.unshift(0);
  a.forEach((x, i) => { const next = [i + 1]; b.forEach((y, j) => next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (x === y ? 0 : 1)))); row = next; });
  return row.at(-1);
}
const names = p => [p.name, ...(p.aliases || [])];
// kind: exact(이름이 맞음) / part(찾는 말에 다른 말이 더 있음) / typo(오타로 보임) / none(guess 는 비슷한 이름)
export function search(list, q) {
  const k = norm(q);
  if (!k) return { kind: 'none', hits: [], guess: [] };
  const rank = p => Math.min(...names(p).map(a => { const x = norm(a); return x === k ? 0 : x.startsWith(k) ? 1 : x.includes(k) ? 2 : x.length > 1 && k.includes(x) ? 3 : 9; }));
  const found = list.map(p => [rank(p), p]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]);
  if (found.length) return { kind: found[0][0] < 3 ? 'exact' : 'part', hits: found.map(x => x[1]), guess: [] };
  const j = jamo(k), far = list.map(p => [Math.min(...names(p).map(a => { const x = jamo(a); return edits(j, x) / Math.max(j.length, x.length); })), p]).sort((a, b) => a[0] - b[0]);
  const typo = far.filter(x => x[0] <= .2).map(x => x[1]);
  return typo.length ? { kind: 'typo', hits: typo, guess: [] } : { kind: 'none', hits: [], guess: far.filter(x => x[0] <= .4).slice(0, 3).map(x => x[1]) };
}

/* ── 날짜 조건 ── */
const daysIn = s => {
  const out = new Set();
  for (const m of s.matchAll(/([월화수목금토일])요일(?:\s*~\s*([월화수목금토일])요일)?/g)) {
    let a = DAY.indexOf(m[1]); const b = m[2] ? DAY.indexOf(m[2]) : a;
    for (out.add(a); a !== b;) out.add(a = (a + 1) % 7);
  }
  if (/평일/.test(s)) [1, 2, 3, 4, 5].forEach(d => out.add(d));
  if (/주말/.test(s)) [0, 6].forEach(d => out.add(d));
  if (/공휴일/.test(s)) out.add('H');
  return out;
};
// '11월~2월', '4~10월', '6월 29일~9월 18일', '3월/11월' 같은 기간. 기간이 없으면 null
const seasons = s => {
  const out = [], one = s.replace(/(\d{1,2})(?:월\s*(\d{1,2})일|월)?\s*~\s*(?:다음 해\s*)?(\d{1,2})월(?:\s*(\d{1,2})일)?/g, (_, a, b, c, d) => { out.push([+a * 100 + +(b || 1), +c * 100 + +(d || 31)]); return ' '; });
  for (const m of one.matchAll(/(\d{1,2})월(?!\s*\d{1,2}일)/g)) out.push([+m[1] * 100 + 1, +m[1] * 100 + 31]);
  return out.length ? out : null;
};
const inSeason = (list, date) => { const v = +date.slice(5, 7) * 100 + +date.slice(8); return list.some(([a, b]) => a <= b ? v >= a && v <= b : v >= a || v <= b); };

// 쉬는 날 안내문을 읽는다. 반환: null(쉰다는 근거 없음) / { sure, why }. sure 가 false 면 일부 시설이거나 예외가 있을 수 있다.
export function closedOn(text, date, holidays = {}) {
  if (!text) return null;
  const all = /연중무휴/.test(text), hol = holidays[date], day = dow(date), month = +date.slice(5, 7);
  const swaps = /(개방|대체|다음|익일)/.test(text);
  let part = ''; // '[모노레일]' 처럼 두 번째 시설 묶음부터는 전체 휴무로 단정하지 않는다
  const groups = [...text.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]).filter(g => !/휴/.test(g));
  for (const line of text.split(/\n|\s\/\s/)) {
    const group = line.match(/\[([^\]]+)\]/)?.[1];
    if (group && groups.indexOf(group) > 0) part = group + ' ';
    const when = seasons(line);
    if (when && !inSeason(when, date)) continue;
    const week = line.match(/매주\s*([^(※]*)/);
    if (week) {
      const off = daysIn(week[1]), why = `${part}매주 ${[...off].map(d => DAY[d]).join('·')}요일`, sure = !all && !part && !/비수기|성수기/.test(line);
      if (off.has(day)) { if (!hol) return { sure, why }; if (!swaps) return { sure: false, why }; }
      // 쉬는 요일이 공휴일이라 열었다면 그다음 첫 평일(또는 비공휴일)에 쉰다
      else if (swaps && !hol) for (let i = 1; i < 8; i++) {
        const d = shift(date, -i), skip = holidays[d] || (/평일/.test(text) && [0, 6].includes(dow(d)));
        if (!skip) break;
        if (off.has(dow(d)) && holidays[d] && !(/평일/.test(text) && [0, 6].includes(day))) return { sure, why: '정기 휴무일이 공휴일이어서 오늘 대신' };
      }
    }
    const nth = line.match(/((?:\d{1,2}월[/·,\s]*)+|(?:매달|매월)\s*)첫\s*번?째\s*([월화수목금토일])요일/);
    if (nth && (/매[달월]/.test(nth[1]) || [...nth[1].matchAll(/\d+/g)].some(m => +m[0] === month)) && day === DAY.indexOf(nth[2]) && +date.slice(8) <= 7) return { sure: !all && !part, why: `${month}월 첫 번째 ${nth[2]}요일` };
    if (!when && [...line.matchAll(/(\d{1,2})월\s*(\d{1,2})일/g)].some(m => +m[1] === month && +m[2] === +date.slice(8))) return { sure: !all && !part, why: `${month}월 ${+date.slice(8)}일` };
    // 공휴일 이름은 '설날 전날', '설날', '설날 다음 날' 식이다. '시설'의 '설'은 명절이 아니다.
    const feast = hol && !/대체/.test(hol) && (hol.match(/설날|추석/) || [])[0];
    if (feast && (/명절/.test(line) || (feast === '추석' ? /추석/ : /(?<!시)설(?!명|치|비)/).test(line))) {
      if (hol === feast || /연휴/.test(line)) return { sure: !all && !part, why: hol === feast ? `${feast} 당일` : `${feast} 연휴` };
      if (/명절/.test(line) && !/당일/.test(line)) return { sure: false, why: `${feast} 연휴` };
    }
  }
  if (/비시즌/.test(text) && [12, 1, 2].includes(month)) return { sure: false, why: '비시즌 기간' };
  return null;
}

// 운영시간 안내문에서 그날에 맞는 시간을 고른다. 반환: null(모름) / { always } / { open, close, last }
export function hoursOn(text, date, holidays = {}) {
  if (!text) return null;
  const t = text.split('\n').filter(l => !l.trim().startsWith('※')).join('\n');
  if (/상시\s*개방|24시간/.test(t)) return { always: true };
  const slots = []; let from = 0, season = null, days = null;
  for (const m of t.matchAll(/(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})/g)) {
    const ctx = t.slice(from, m.index), head = ctx.lastIndexOf('['), own = head >= 0 ? ctx.slice(head) : ctx;
    if (head >= 0) season = days = null;       // 새 묶음 제목이 나오면 앞 묶음의 조건은 끝난다
    season = seasons(own) || season;
    const d = daysIn(own); if (d.size) days = d;
    from = m.index + m[0].length;
    const last = t.slice(from).match(/^\s*\(\s*(?:입장|발권|판매|매표)\s*마감\s*(\d{1,2}:\d{2})/);
    const pad = x => x.padStart(5, '0');
    slots.push({ season, days, open: pad(m[1]), close: pad(m[2]), last: last ? pad(last[1]) : null });
  }
  const ok = slots.filter(s => !s.season || inSeason(s.season, date)), on = d => ok.find(s => !s.days || s.days.has(d));
  const hit = holidays[date] ? ok.find(s => s.days?.has('H')) || ok.find(s => s.days?.has(0)) || on(dow(date)) : on(dow(date));
  return hit ? { open: hit.open, close: hit.close, last: hit.last } : null;
}

// 등록된 요금 안내에서 어른 요금을 읽는다
export function adultFee(text) {
  if (!text) return null;
  const m = text.match(/(성인|어른|대인|일반)[^\d\n]{0,12}(?:\([^)]*\)\s*)?([\d,]+)원/);
  if (m) return +m[2].replace(/,/g, '');
  return /^\s*무료/.test(text) ? 0 : null;
}

/* ── 주변 행사 ── */
// 오늘 열리는 행사와 7일 안에 시작할 행사. 몇 달짜리 전시보다 짧은 행사가 사람을 모으므로 기간이 짧은 것부터 보여 준다.
export function eventsOn(events, date) {
  const seen = new Set();
  return (events || []).flatMap(e => {
    const d = [...String(e.period).matchAll(/(\d{4})[-.](\d{2})[-.](\d{2})/g)].map(m => `${m[1]}-${m[2]}-${m[3]}`), from = d[0], to = d[1] || d[0];
    if (!from || to < date || from > shift(date, 7) || seen.has(e.name)) return [];
    seen.add(e.name);
    return [{ ...e, from, to, on: from <= date, days: Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1 }];
  }).sort((a, b) => b.on - a.on || a.days - b.days);
}

/* ── 약속 장소 고르기 ── */
// 지금 단계(0~3)에 앞으로의 인원 변화를 더한다. 최근 21일로 무작위 4곳을 비교했을 때 가장 한산한 곳을 1시간 뒤 90%, 3시간 뒤 84% 맞혔다.
export function calmness(last, row, hour, peak) {
  const p = hour == null || hour <= +last[0].slice(11, 13) ? last[2] : forecast(row, last, hour);
  if (!p) return null;
  return { pop: p, score: LEVELS.indexOf(last[1]) + 1.5 * Math.log(p / last[2]) + (peak ? p / peak / 10 : 0) };
}

/* ── 도착할 때 예상과 한 줄 결론 ── */
// 평소 그 시간의 평균에 지금 붐비는 정도(지금 ÷ 평소)를 곱한다. 최근 21일로 시험한 평균 오차: 1시간 뒤 9%, 3시간 뒤 12%
export function forecast(row, last, hour) {
  const base = row?.[+last[0].slice(11, 13)]?.[1], then = row?.[hour]?.[1];
  return base && then ? then * Math.min(2.5, Math.max(.4, last[2] / base)) : null;
}
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);

// 문을 여는지부터 본다. 반환: null 이면 열려 있거나 알 수 없음
export function gate({ clock, closed, hours }) {
  if (closed?.sure) return { tone: 'no', title: '오늘은 쉬는 날이에요', sub: `쉬는 날: ${closed.why}.` };
  if (!hours?.open) return null;
  const now = mins(clock.slice(11)), open = mins(hours.open); let close = mins(hours.close); if (close <= open) close += 1440;
  if (now < open && now + 1440 >= close) return { tone: 'wait', title: '아직 문 열기 전이에요', sub: `오늘은 ${hours.open}에 엽니다.` };
  if (now >= close) return { tone: 'no', title: '오늘은 문을 닫았어요', sub: `운영시간은 ${hours.open}~${hours.close}입니다.` };
  if (hours.last && now >= mins(hours.last)) return { tone: 'no', title: '오늘 입장은 끝났어요', sub: `입장 마감 ${hours.last}, 문 닫는 시간 ${hours.close}.` };
  const end = hours.last ? mins(hours.last) : close;
  if (end - now <= 60) return { tone: 'wait', title: hours.last ? '곧 입장이 끝나요' : '곧 문을 닫아요', sub: `${hours.last ? `입장 마감 ${hours.last}` : `문 닫는 시간 ${hours.close}`}까지 ${end - now}분 남았습니다.` };
  return null;
}

// 지금 값(last)이 있을 때의 결론. 붐빌 때 추천하는 시각은 지금보다 25% 이상 줄어드는 첫 시간이다.
export function advise({ clock, last, row, closed, hours }) {
  const shut = gate({ clock, closed, hours }), h = +clock.slice(11, 13), level = LEVELS.indexOf(last[1]);
  const lastIn = hours?.open ? mins(hours.last || hours.close) + (mins(hours.close) <= mins(hours.open) ? 1440 : 0) : 1440;
  const later = []; for (let t = h + 1; t <= 21 && t * 60 < lastIn; t++) { const p = forecast(row, last, t); if (p) later.push([t, p]); }
  const plan = shut?.tone === 'no' ? [] : [1, 2, 3].map(i => h + i).filter(t => t < 24 && t * 60 < lastIn && (!hours?.open || t * 60 + 59 >= mins(hours.open))).map(t => [t, forecast(row, last, t)]).filter(x => x[1]).map(([t, p]) => ({ hour: t, pop: p, diff: Math.round((p / last[2] - 1) * 100) }));
  if (shut) return { ...shut, plan };
  const peak = later.reduce((a, x) => !a || x[1] > a[1] ? x : a, null), rise = peak ? Math.round((peak[1] / last[2] - 1) * 100) : 0;
  if (level < 2) {
    if (h < 7 || h >= 23) return { tone: 'go', title: '지금은 한산해요', sub: '늦은 시간이라 문 연 곳이 적을 수 있습니다.', plan };
    return { tone: 'go', title: level ? '지금 가도 괜찮아요' : '지금 가도 좋아요', sub: rise >= 25 ? `${peak[0]}시쯤에는 지금보다 ${rise}%쯤 더 붐빌 것 같으니 서두르세요.` : '', plan };
  }
  const calm = later.find(x => x[1] <= last[2] * .75), busy = level === 3 ? '지금은 붐벼요' : '지금은 조금 붐벼요';
  return calm ? { tone: 'wait', title: busy, lead: `${calm[0]}시 이후를 추천해요`, sub: `${calm[0]}시쯤이면 지금보다 ${Math.round((1 - calm[1] / last[2]) * 100)}%쯤 줄어들 것 같습니다.${calm[0] - h > 3 && rise >= 10 ? ' 그 전에 가야 한다면 더 붐비기 전인 지금이 낫습니다.' : ''}`, plan }
    : { tone: 'wait', title: busy, sub: later.length ? '오늘은 저녁까지 크게 줄지 않을 것 같습니다.' : '', plan };
}

/* ── 평소와 비교 ── */
// 평소를 100%로 놓고 지금을 채우는 막대. 평소 표시는 막대의 2/3 자리이고, 평소의 1.5배가 넘으면 그만큼 눈금을 늘린다. 값은 막대 너비의 %
export function meter(now, usual) {
  if (!(now >= 0) || !(usual > 0)) return null;
  const r = now / usual, max = Math.max(1.5, r), pct = v => Math.round(v / max * 1000) / 10;
  return { ratio: r, diff: Math.round((r - 1) * 100), mark: pct(1), fill: pct(Math.min(r, 1)), over: pct(Math.max(0, r - 1)) };
}
// 평소와 5% 안쪽이면 비슷하다고 본다. 최근 자료의 절반이 ±10% 안에 있고, 30% 넘게 벌어지는 때는 100번에 다섯 번이 안 된다.
export const against = (diff, base = '평소') => Math.abs(diff) <= 5 ? `${base}${/[일]$/.test(base) ? '과' : '와'} 비슷해요` : `${base}보다 ${Math.abs(diff)}%${Math.abs(diff) >= 30 ? '나' : ''} ${diff > 0 ? '많아요' : '적어요'}`;
// 붐비는 정도(0~3)와 평소 대비를 합친 한마디. '평소보다 적은데 붐빔', '평소보다 많은데 여유' 가 헷갈리지 않게 한다.
export function gist(level, diff) {
  if (level >= 2) return diff >= 20 ? '오늘은 유난히 많이 몰렸어요. 다른 곳도 살펴보세요.' : diff > 5 ? '평소보다 사람이 더 몰렸어요.' : diff >= -5 ? '이 시간에는 보통 이만큼 붐비는 곳이에요.' : '평소보다는 줄었지만 그래도 붐비는 편이에요.';
  return diff >= 20 ? '평소보다 몰렸지만 아직 붐비지는 않아요.' : diff > 5 ? '평소보다 조금 많지만 괜찮은 편이에요.' : diff >= -5 ? '이 시간에는 보통 이 정도예요.' : '평소보다 사람이 적어 여유로워요.';
}
// 관광공사의 하루 단위 예측을 읽는다. level: 30일 가운데 한산한 쪽 1/3 = 0, 가운데 = 1, 붐비는 쪽 = 2
export function dayRead(days, date, holidays = {}) {
  const t = days?.find(d => d[0] === date); if (!t) return null;
  const same = days.filter(d => d[0] !== date && dow(d[0]) === dow(date) && !holidays[d[0]]).map(d => d[1]), below = days.filter(d => d[1] < t[1]).length / days.length;
  return { score: t[1], avg: same.length ? same.reduce((a, b) => a + b, 0) / same.length : null, lo: Math.min(...same), hi: Math.max(...same), below, level: below < 1 / 3 ? 0 : below < 2 / 3 ? 1 : 2 };
}

// 지금 값이 없을 때: 그 요일의 평소 흐름만으로 말한다
export function usually(row, hour) {
  const v = row?.[hour]?.[1], max = Math.max(...(row || []).slice(9, 22).map(x => x?.[1] || 0));
  return v && max ? v >= max * .8 ? '보통 붐비는 시간이에요' : v >= max * .55 ? '보통은 한창때보다 덜 붐벼요' : '보통 한산한 시간이에요' : null;
}

/* ── 더 많은 장소(카페·매장·영화관…) ── */
// more.json 의 줄을 화면에서 쓰는 장소로 푼다. 이름 말고도 동네, 가까운 역, 도로명으로 찾을 수 있게 한다.
export function unpack(m) {
  return (m?.rows || []).map(([name, k, b, lat, lng, gg, gu, dong, road, st, area, far]) => {
    const p = { name, more: true, cat: m.kinds[k], brand: b < 0 ? null : m.brands[b], at: [lat, lng], region: gg ? '경기' : '서울', where: [m.gu[gu], m.dong[dong]].filter((x, i, l) => x && !(i && l[0].includes(x))).join(' '), road, station: m.station[st] || '', area: m.areas[area], far };
    p.key = norm(`${name} ${p.region} ${p.where} ${p.station} ${road} ${p.area || ''} ${p.cat}`);
    return p;
  });
}
const NICK = [[/^(스벅|starbucks)$/, '스타벅스'], [/^(메가커피|메가mgc|mega커피|메가)$/, '메가mgc커피'], [/^(투썸|투썸플)$/, '투썸플레이스'], [/^(이디야)$/, '이디야커피'], [/^(컴포즈)$/, '컴포즈커피'], [/^(롯시)$/, '롯데시네마'], [/^(메박)$/, '메가박스'], [/^(트레이더스)$/, '이마트트레이더스'], [/^(까페|커피|커피숍|커피전문점|cafe)$/, '카페'], [/^(극장)$/, '영화관'], [/^(마트|백화점|아울렛)$/, null]];
// '카페', 'CGV', '스벅' 처럼 한 곳이 아니라 여러 곳을 가리키는 말인지
export const isGroup = (q, m) => { const w = nick(norm(q)); return [...(m?.kinds || []), ...(m?.brands || []), '공원', '박물관', '미술관', '시장', '마트', '백화점', '아울렛'].some(x => norm(x) === w); };
const nick = w => NICK.find(([r, to]) => to && r.test(w))?.[1] || w;
// '강남역 스타벅스', '스벅 역삼동', '강남역스타벅스' 처럼 말의 순서와 띄어쓰기에 상관없이 찾는다. 모든 말이 들어 있는 곳만 나온다.
export function find(list, q, brands = []) {
  let words = String(q ?? '').split(/\s+/).map(norm).filter(Boolean).map(nick);
  if (!words.length) return [];
  const known = [...new Set([...brands.map(norm), '스벅', '메가커피', '투썸', '이디야', '카페'])].sort((a, b) => b.length - a.length);
  const has = ws => list.filter(p => ws.every(w => p.key.includes(w)));
  let hits = has(words);
  if (!hits.length) words = words.flatMap(w => { const b = known.find(b => w !== b && w.includes(b)); return b ? [nick(b), ...w.split(b).filter(Boolean)] : [w]; });
  // '강남역점' 처럼 붙은 '점', '근처'·'주변' 같은 군말, 상호의 한 획 오타(스타벅수)까지 봐준다
  words = words.filter(w => !/^(근처|주변|점|매장)$/.test(w)).map(w => { if (list.some(p => p.key.includes(w))) return w; const cut = w.replace(/(점|근처|주변)$/, ''); if (cut !== w && list.some(p => p.key.includes(cut))) return cut; const r = search(brands.map(name => ({ name })), w); return r.kind === 'typo' ? norm(r.hits[0].name) : w; });
  if (!hits.length && words.length) hits = has(words);
  if (!hits.length && words.some(w => /.점$/.test(w))) hits = has(words = words.map(w => w.replace(/(.)점$/, '$1')));
  const score = p => { const n = norm(p.name); return n === norm(q) ? -9 : (words.some(w => n.startsWith(w)) ? 0 : 2) + words.filter(w => !n.includes(w)).length + (p.area && !p.far ? 0 : .5); };
  return hits.map(p => [score(p), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}

// 오늘 살 수 있는 표를 싼 순서로. 기한이 지난 할인은 빼고, 정가 기한(listUntil)이 지나면 정가를 모르는 것으로 둔다.
export function deals(t, date, type, have = {}) {
  const list = t.listUntil && t.listUntil < date ? null : t.list[type];
  const ok = t.offers.filter(o => o.price[type] && (!o.from || o.from <= date) && (!o.until || o.until >= date));
  if (!list && !ok.length) return null;
  const full = { name: '정가', price: t.list, note: t.note || '매표소 기준.', url: t.buy, official: true };
  const mine = [...ok.filter(o => !o.need || have[o.need]), ...(list && t.offers.length ? [full] : [])].sort((a, b) => a.price[type] - b.price[type]);
  return { type, list, ok, mine, best: mine[0] || (list ? full : null) };
}
