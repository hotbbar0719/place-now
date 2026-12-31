// 경기도: 교통정보센터 주차장 빈자리(GG_PARKING_KEY) + 한국관광공사 30일 집중률 예측(DATA_GO_KR_KEY)
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const arr = v => (Array.isArray(v) ? v : v ? [v] : []);
export const norm = s => String(s ?? '').toLowerCase().replace(/[\s·()[\]]/g, '');

const unxml = s => s.replace(/&(lt|gt|quot|apos|#39|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", amp: '&' })[e]);

// 경기도 API 는 XML 로 답한다: <msgHeader><headerCd/></msgHeader><msgBody><itemList>…</itemList>…</msgBody>
export function parseGgXml(xml) {
  const tag = (src, t) => unxml(src.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1] ?? '');
  return { ServiceResult: {
    msgHeader: { headerCd: tag(xml, 'headerCd'), headerMsg: tag(xml, 'headerMsg') },
    msgBody: { itemList: [...xml.matchAll(/<itemList>([\s\S]*?)<\/itemList>/g)].map(m =>
      Object.fromEntries([...m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map(f => [f[1], unxml(f[2])]))) }
  } };
}

export async function getApi(url, label) {
  const ask = () => fetch(url, {
    headers: { accept: 'application/json, */*; q=0.01' }, signal: AbortSignal.timeout(12000)
  }).then(r => r.text());
  let text;
  try { text = await ask(); } catch { text = await ask().catch(() => { throw new Error(`${label}: 연결 실패`); }); } // 가끔 끊겨서 한 번 더
  if (/^\s*</.test(text)) {
    const err = text.match(/<(?:returnAuthMsg|errMsg)>([^<]+)/)?.[1];
    if (err) throw new Error(`${label}: ${err}`);
    return parseGgXml(text);
  }
  let json;
  try { json = JSON.parse(text); } catch { throw new Error(`${label}: 응답을 읽을 수 없습니다`); }
  const denied = json.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (denied) throw new Error(`${label}: ${denied.returnAuthMsg || denied.errMsg}`);
  return json;
}

export function km([aLat, aLon], [bLat, bLon]) {
  const r = Math.PI / 180, h = Math.sin((bLat - aLat) * r / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin((bLon - aLon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const ggItems = (json, label) => {
  const r = json?.ServiceResult, code = String(r?.msgHeader?.headerCd ?? '');
  if (code === '4') return []; // 결과 없음
  if (code !== '0') throw new Error(`${label}: ${r?.msgHeader?.headerMsg || '응답을 읽을 수 없습니다'}`);
  return arr(r.msgBody?.itemList);
};

// 기본정보(위치)와 가용정보(빈자리)를 합쳐 가까운 순으로 고른다.
// 주차장 번호(pkplcId)는 도시마다 따로 매겨져 겹치므로 도시 번호(laeId)까지 함께 맞춰야 한다.
export const lotKey = x => `${x.laeId}/${x.pkplcId}`;
const stale = (t, now) => /^\d{4}-\d\d-\d\d \d\d:\d\d/.test(t || '') && now - Date.parse(`${t.slice(0, 16).replace(' ', 'T')}:00+09:00`) > 2 * 3600e3;
// 빈자리를 믿을 수 있는 주차장 전부
export function allLots(info, avail, now = Date.now()) {
  const free = new Map(avail.map(a => [lotKey(a), a]));
  return info.flatMap(p => {
    const a = free.get(lotKey(p)), left = num(a?.avblPklotCnt), total = num(a?.pklotCnt) ?? num(p.pklotCnt);
    const lat = num(p.latCrdn), lon = num(p.lonCrdn);
    if (left === null || stale(a.ocrnDt, now) || !total || !lat || !lon) return [];
    return [{
      name: p.pkplcNm, address: p.roadNmAddr || p.lotnoAddr || '', total,
      free: Math.max(0, Math.min(left, total)), updated: a.ocrnDt || '', at: [lat, lon]
    }];
  });
}
export const nearbyLots = (info, avail, at, { radiusKm = 1.5, max = 8, now = Date.now() } = {}) => allLots(info, avail, now)
  .map(({ at: spot, ...l }) => ({ ...l, dist: km(at, spot) })).filter(l => l.dist <= radiusKm)
  .sort((x, y) => x.dist - y.dist).slice(0, max).map(({ dist, ...l }) => ({ ...l, km: Math.round(dist * 10) / 10 }));

export async function fetchGgParking(key, base = process.env.GG_API_BASE || 'https://openapigits.gg.go.kr/api/rest') {
  const q = `?serviceKey=${encodeURIComponent(key)}`;
  const [info, avail] = await Promise.all(['getParkingPlaceInfoList', 'getParkingPlaceAvailabilityInfoList']
    .map(async op => ggItems(await getApi(`${base}/${op}${q}`, '경기도 주차'), '경기도 주차')));
  return { info, avail };
}

// strict: 이름이 똑같은 곳만. 서울은 '코엑스'에 '코엑스 아쿠아리움'처럼 이름이 겹치는 곳이 많다.
export function pickForecast(items, tourName, strict) {
  const want = norm(tourName);
  const names = [...new Set(items.map(i => i.tAtsNm).filter(Boolean))];
  const name = names.find(n => norm(n) === want) || names.find(n => norm(n.replace(/[[(].*?[\])]/g, '')) === want) || !strict && names.filter(n => norm(n).includes(want)).sort((a, b) => a.length - b.length)[0];
  if (!name) return null;
  const days = items.filter(i => i.tAtsNm === name && /^\d{8}$/.test(i.baseYmd) && num(i.cnctrRate) !== null)
    .map(i => [i.baseYmd.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3'), Math.round(num(i.cnctrRate) * 10) / 10])
    .sort((a, b) => a[0].localeCompare(b[0]));
  return days.length ? { name, days } : null;
}

export async function fetchForecast(sigungu, key, base = process.env.TOUR_API_BASE || 'https://apis.data.go.kr/B551011/TatsCnctrRateService') {
  const k = key.includes('%') ? key : encodeURIComponent(key); // 포털의 '인코딩 키'와 '디코딩 키' 둘 다 받는다
  const items = [];
  for (let page = 1; page <= 10; page++) {
    const j = await getApi(`${base}/tatsCnctrRatedList?serviceKey=${k}&MobileOS=ETC&MobileApp=placenow&_type=json` +
      `&areaCd=${sigungu.slice(0, 2)}&signguCd=${sigungu}&pageNo=${page}&numOfRows=1000`, '관광공사 집중률');
    if (j?.response?.header?.resultCode !== '0000') throw new Error(`관광공사 집중률: ${j?.response?.header?.resultMsg || '응답 오류'}`);
    const got = arr(j.response.body?.items?.item);
    items.push(...got);
    if (!got.length || items.length >= Number(j.response.body.totalCount)) break;
  }
  return items;
}
