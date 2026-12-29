// 장소 찾기 창: 서울·경기 목록, 지도, 내 주변, 약속 장소 비교
import { LEVELS, search, calmness } from './logic.js?v=__V__';

export const KINDS = ['놀이·체험', '쇼핑몰', '공원·자연', '전시·공연', '궁·역사', '번화가·시장', '역 주변'];
const AREA_KIND = { 공원: '공원·자연', '고궁·문화유산': '궁·역사', 발달상권: '번화가·시장', 관광특구: '번화가·시장', 인구밀집지역: '역 주변' };

export function explorer(C) {
  const { $, esc, man, km, D, store, status, fresh, versus, hourNow, freeLot, go, isArea } = C;
  const box = $('sheet'), body = $('sheet-body'), kindOf = p => p.cat || D.places.areaCats?.[p.area] || AREA_KIND[D.areas?.[p.area]?.[2]] || '번화가·시장';
  const spot = p => p.at || D.areas?.[p.area]?.slice(0, 2), region = p => (p.sigungu ? '경기' : '서울');
  const all = D.all.map(p => ({ p, name: p.name, kind: kindOf(p), region: region(p), at: spot(p) }));
  const count = r => all.filter(x => x.region === r).length;
  let view = 'list', where = '서울', kind = '', sort = 'calm', me = null, meErr = '', picks = store.get('meet', []).filter(n => all.some(x => x.name === n)), ahead = 0, map, layer, L;

  /* ── 여닫기: 휴대폰의 뒤로 가기로도 닫힌다 ── */
  function open(v, opt = {}) {
    view = v; if (opt.where) where = opt.where; if (opt.sort) sort = opt.sort; if (opt.near) near();
    if (!box.open) { box.showModal(); document.documentElement.style.overflow = 'hidden'; try { history.pushState({ sheet: 1 }, '', location.href); } catch {} }
    draw(); body.scrollTop = 0;
  }
  const shut = () => { if (box.open) box.close(); document.documentElement.style.overflow = ''; };
  const leave = () => { if (history.state?.sheet) history.back(); else shut(); };
  function choose(name) { const sheet = history.state?.sheet; shut(); go(name, sheet ? 'replace' : true); scrollTo({ top: 0, behavior: 'instant' }); }
  box.oncancel = e => { e.preventDefault(); leave(); };

  /* ── 내 위치: 이 화면에서만 쓰고 어디에도 보내지 않는다 ── */
  function near() {
    sort = 'near'; meErr = '';
    if (me) return draw();
    if (!navigator.geolocation) { meErr = '이 기기에서는 위치를 알 수 없습니다.'; sort = 'calm'; return draw(); }
    meErr = '내 위치를 찾는 중입니다.';
    navigator.geolocation.getCurrentPosition(p => { me = [p.coords.latitude, p.coords.longitude]; meErr = ''; where = '전체'; if (map) map.setView(me, 13); draw(); },
      e => { meErr = e.code === 1 ? '위치 사용이 꺼져 있어 거리순으로 볼 수 없습니다. 브라우저 설정에서 위치를 허용해 주세요.' : '위치를 찾지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; sort = 'calm'; draw(); }, { timeout: 12000, maximumAge: 300000 });
  }

  /* ── 목록 ── */
  const shown = () => all.filter(x => (where === '전체' || x.region === where) && (!kind || x.kind === kind)).map(x => ({ ...x, s: status(x.p), d: me && x.at ? km(me, x.at) : null }));
  const dist = d => (d < 1 ? Math.round(d * 100) * 10 + 'm' : d.toFixed(1) + 'km');
  const badge = s => `<span class="lv" data-l="${s.key}"><i></i>${esc(s.text)}</span>`;
  const row = x => { const lot = freeLot(x.p), bits = [x.d != null && sort === 'near' ? dist(x.d) : '', x.s.note, lot && `주차 ${lot.free}자리`].filter(Boolean);
    return `<li><button type="button" class="pick" data-go="${esc(x.name)}"><b>${esc(x.name)}</b>${badge(x.s)}<small>${esc(bits.join(', ') || x.kind)}</small></button>${isArea(x.p) ? `<button type="button" class="plus" data-pick="${esc(x.name)}" aria-pressed="${picks.includes(x.name)}" aria-label="${esc(x.name)} 비교에 담기">${picks.includes(x.name) ? '담음' : '비교'}</button>` : ''}</li>`; };
  function list() {
    const l = shown(), by = { calm: (a, b) => a.s.order - b.s.order, near: (a, b) => (a.d ?? 1e9) - (b.d ?? 1e9), name: (a, b) => a.name.localeCompare(b.name, 'ko') }[sort];
    l.sort((a, b) => by(a, b) || a.name.localeCompare(b.name, 'ko'));
    const seg = (k, v, t) => `<button type="button" data-sort="${k}" aria-pressed="${sort === k}">${t}</button>`;
    const best = sort === 'near' && me && l.find(x => x.s.key === 'l0' && x.d <= 10);
    const kinds = KINDS.filter(k => all.some(x => (where === '전체' || x.region === where) && x.kind === k));
    return `${filters()}<div class="seg slim scroll" role="group" aria-label="종류"><button type="button" data-kind="" aria-pressed="${!kind}">모두</button>${kinds.map(k => `<button type="button" data-kind="${k}" aria-pressed="${kind === k}">${k}</button>`).join('')}</div>
      <div class="seg slim" role="group" aria-label="순서">${seg('calm', 0, '한산한 순')}${seg('near', 0, '가까운 순')}${seg('name', 0, '이름순')}</div>
      ${meErr ? `<p role="status">${esc(meErr)}</p>` : ''}${best ? `<p class="best">가장 가까운 한산한 곳: <b>${esc(best.name)}</b>, 직선거리 ${dist(best.d)}</p>` : ''}
      <ul class="places">${l.map(row).join('')}</ul>${l.some(x => x.s.key === 'f') ? '<p>‘예측’은 실시간이 아니라 관광공사의 오늘 하루 예측입니다.</p>' : ''}`;
  }
  const filters = (extra = '') => `<div class="seg slim" role="group" aria-label="지역">${['서울', '경기', '전체'].map(r => `<button type="button" data-where="${r}" aria-pressed="${where === r}">${r}${view === 'map' ? '' : ` ${r === '전체' ? all.length : count(r)}곳`}</button>`).join('')}${extra}</div>`;

  /* ── 지도 ── */
  const lib = () => (L ? Promise.resolve() : new Promise((ok, no) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css'; document.head.append(css);
    const js = document.createElement('script'); js.src = 'vendor/leaflet/leaflet.js'; js.onload = () => { L = window.L; ok(); }; js.onerror = no; document.head.append(js);
  }));
  async function drawMap() {
    const el = $('map'); try { await lib(); } catch { el.innerHTML = '<p>지도를 불러오지 못했습니다. 목록에서 찾아 주세요.</p>'; return; }
    if (view !== 'map' || !$('map')) return;
    if (map) { map.remove(); map = null; }
    map = L.map($('map'), { zoomControl: true }); map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
    const l = shown().filter(x => x.at), rank = { l3: 4, l2: 3, l1: 2, l0: 1 };
    l.sort((a, b) => (rank[a.s.key] || 0) - (rank[b.s.key] || 0));
    for (const x of l) {
      const size = { l0: 16, l1: 20, l2: 24, l3: 28 }[x.s.key] || 14;
      L.marker(x.at, { title: `${x.name}, ${x.s.text}`, alt: `${x.name}, ${x.s.text}`, zIndexOffset: (rank[x.s.key] || 0) * 100, icon: L.divIcon({ className: 'pin', html: `<span class="lv" data-l="${x.s.key}"><i></i></span>`, iconSize: [size, size] }) }).addTo(map)
        .bindPopup(() => `<b>${esc(x.name)}</b><br>${badge(x.s)}${x.s.note ? `<br>${esc(x.s.note)}` : ''}<div class="act"><button type="button" data-go="${esc(x.name)}">자세히 보기</button>${isArea(x.p) ? `<button type="button" data-pick="${esc(x.name)}">${picks.includes(x.name) ? '비교에서 빼기' : '비교에 담기'}</button>` : ''}</div>`);
    }
    if (me) L.circleMarker(me, { radius: 8, color: '#fff', weight: 3, fillColor: '#0a4fc4', fillOpacity: 1 }).addTo(map).bindTooltip('내 위치');
    if (me && sort === 'near') map.setView(me, 13); else map.fitBounds(L.latLngBounds(l.map(x => x.at)).pad(.03));
  }
  const mapView = () => `${filters(`<button type="button" data-sort="near" aria-pressed="${!!me && sort === 'near'}">내 위치</button>`)}${meErr ? `<p role="status">${esc(meErr)}</p>` : ''}
    <div class="key legend">${LEVELS.map((t, i) => badge({ key: 'l' + i, text: t })).join('')}${badge({ key: 'x', text: '실시간 없음' })}</div><div id="map" role="region" aria-label="혼잡도 지도"></div>`;

  /* ── 약속 장소 비교 ── */
  function toggle(name) {
    if (picks.includes(name)) picks = picks.filter(x => x !== name);
    else if (picks.length >= 5) return alert('다섯 곳까지 비교할 수 있습니다. 비교 화면에서 하나를 빼 주세요.');
    else picks = [...picks, name];
    store.set('meet', picks);
  }
  function ranked() {
    const h = hourNow() + ahead;
    return picks.map(n => { const x = all.find(y => y.name === n), a = x.p.area, last = fresh(a), s = status(x.p), week = Object.entries(D.base.areas[a] || {}).filter(([k]) => k !== 'H').flatMap(([, r]) => r.map(v => v?.[1] || 0));
      const c = last && h < 24 && calmness([last.time, last.level, last.pop], C.rowOf(a), ahead ? h : null, Math.max(...week));
      return { x, s, last, c, off: s.key === 'shut' }; }).sort((a, b) => a.off - b.off || (a.c ? 0 : 1) - (b.c ? 0 : 1) || (a.c?.score ?? 0) - (b.c?.score ?? 0));
  }
  function meet() {
    const h = hourNow(), r = ranked(), ok = r.filter(y => y.c && !y.off), top = ok.length > 1 ? ok[0] : null, tie = top && ok[1].c.score - top.c.score < .15;
    const lot = y => { const f = freeLot(y.x.p); return f ? `, 주차 ${f.free}자리` : ''; };
    return `<p>만날 곳 후보를 2~5곳 담으면 그 시간에 가장 한산할 곳을 골라 줍니다. 서울 안의 장소만 비교할 수 있습니다.</p>
      <form id="addform" class="add"><input id="add" type="search" aria-label="후보 추가" placeholder="후보 추가 (예: 강남역)" autocomplete="off"><button>담기</button></form><div id="addsug" class="seg slim" role="status"></div>
      <div class="seg slim" role="group" aria-label="만날 시각">${[0, 1, 2, 3].filter(i => h + i < 24).map(i => `<button type="button" data-ahead="${i}" aria-pressed="${ahead === i}">${i ? `${h + i}시` : '지금'}</button>`).join('')}</div>
      ${top ? `<p class="best">${ahead ? `${h + ahead}시에는 ` : '지금은 '}<b>${esc(top.x.name)}</b>${tie ? `, <b>${esc(ok[1].x.name)}</b> 두 곳이 비슷하게` : '에서'} ${top.last.level === LEVELS[0] ? (tie ? '한산해요.' : '만나면 가장 한산해요.') : (tie ? '덜 붐벼요.' : '만나면 가장 덜 붐벼요.')}</p>` : ''}
      <ul class="places">${r.map(y => `<li><button type="button" class="pick" data-go="${esc(y.x.name)}"><b>${esc(y.x.name)}</b>${badge(y.s)}<small>${y.c ? `${ahead ? `${h + ahead}시 예상 ` : '지금 '}약 ${man(ahead ? Math.round(y.c.pop / 100) * 100 : y.c.pop)} 명${ahead ? `, 지금보다 ${Math.abs(Math.round((y.c.pop / y.last.pop - 1) * 100))}% ${y.c.pop >= y.last.pop ? '많음' : '적음'}` : versus(y.last) ? `, ${versus(y.last)}` : ''}${lot(y)}` : '최신 자료가 없어 순위에서 뺐습니다.'}</small></button><button type="button" class="plus" data-pick="${esc(y.x.name)}" aria-label="${esc(y.x.name)} 빼기">빼기</button></li>`).join('') || '<li class="empty">아직 담은 곳이 없습니다. 위에서 추가하거나 목록에서 ‘비교’를 누르세요.</li>'}</ul>
      ${picks.length > 1 ? '<div class="act"><button type="button" id="meetshare">이 비교 링크 공유하기</button></div>' : ''}<p>오른쪽 표시는 지금 상태입니다. 앞으로의 순서는 지금 상태에 평소 시간대별 흐름을 더해 정합니다. 과거 기록으로 시험했을 때 1시간 뒤는 90%, 3시간 뒤는 84% 맞았습니다.</p>`;
  }
  function add(q) {
    const r = search(D.all.filter(isArea), q), p = r.hits[0], out = $('addsug');
    if (p && r.kind !== 'part') { if (picks.includes(p.name)) { out.textContent = '이미 담은 곳입니다.'; return; } toggle(p.name); draw(); $('add').focus(); return; }
    const l = [...r.hits, ...r.guess].slice(0, 3);
    out.innerHTML = l.length ? `혹시 이곳인가요? ${l.map(x => `<button type="button" data-pick="${esc(x.name)}">${esc(x.name)}</button>`).join('')}` : `‘${esc(q)}’은(는) 비교할 수 있는 서울 장소에 없습니다.`;
  }

  function draw() {
    if (!box.open) return;
    for (const t of box.querySelectorAll('[data-view]')) { t.setAttribute('aria-pressed', t.dataset.view === view); if (t.dataset.view === 'meet') t.textContent = `약속 장소 비교${picks.length ? ` ${picks.length}` : ''}`; }
    if (map && view !== 'map') { map.remove(); map = null; }
    body.classList.toggle('mapped', view === 'map');
    const keep = body.querySelector('.scroll')?.scrollLeft || 0;
    body.innerHTML = view === 'list' ? list() : view === 'map' ? mapView() : meet();
    if (body.querySelector('.scroll')) body.querySelector('.scroll').scrollLeft = keep;
    if (view === 'map') { map?.remove(); map = null; drawMap(); }
  }
  // 다시 그려도 누른 단추에 초점이 남게 한다
  const again = attr => { draw(); if (attr) body.querySelector(attr)?.focus({ preventScroll: true }); };
  box.onclick = e => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (e.target === box) return leave();
    if (!b) return;
    if (b.id === 'sheet-close') return leave();
    if (b.id === 'meetshare') return C.shareLink(b, `약속 장소 비교: ${picks.join(', ')}`, '?c=' + picks.map(encodeURIComponent).join(','), '이 비교 링크 공유하기');
    if (d.view) { view = d.view; draw(); body.scrollTop = 0; }
    else if (d.where) { where = d.where; if (kind && !all.some(x => (where === '전체' || x.region === where) && x.kind === kind)) kind = ''; again(`[data-where="${where}"]`); }
    else if (d.kind != null) { kind = d.kind; again(`[data-kind="${kind}"]`); }
    else if (d.sort === 'near') near();
    else if (d.sort) { sort = d.sort; again(`[data-sort="${sort}"]`); }
    else if (d.ahead) { ahead = +d.ahead; again(`[data-ahead="${ahead}"]`); }
    else if (d.pick) { toggle(d.pick); if (view === 'map') { map?.closePopup(); draw0(); } else again(`[data-pick="${CSS.escape(d.pick)}"]`); }
    else if (d.go) choose(d.go);
  };
  const draw0 = () => { const t = box.querySelector('[data-view=meet]'); t.textContent = `약속 장소 비교${picks.length ? ` ${picks.length}` : ''}`; };
  box.addEventListener('submit', e => { e.preventDefault(); const q = $('add').value.trim(); if (q) add(q); });
  return { open, shut, leave, count, refresh: () => { if (box.open && view !== 'map' && document.activeElement?.id !== 'add') { const y = body.scrollTop; draw(); body.scrollTop = y; } },
    meet: names => { const l = names.flatMap(n => { const r = search(D.all.filter(isArea), n); return r.kind === 'exact' || r.kind === 'typo' ? [r.hits[0].name] : []; }); if (l.length) { picks = [...new Set(l)].slice(0, 5); store.set('meet', picks); } open('meet'); } };
}
