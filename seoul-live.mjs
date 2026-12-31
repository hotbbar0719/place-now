// 서울 실시간 도시데이터 직접 호출 (SEOUL_API_KEY 가 있을 때만): 5분 주기 혼잡도 + 공영주차장
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

export function parseLots(list) {
  return (Array.isArray(list) ? list : []).flatMap(p => {
    const total = num(p.CPCTY), parked = num(p.CUR_PRK_CNT);
    // CUR_PRK_YN 이 Y 가 아니면 실시간 미제공. 빈 값을 0으로 읽으면 '만차/텅 빔'으로 둔갑한다.
    if (p.CUR_PRK_YN !== 'Y' || !total || parked === null) return [];
    return [{
      name: p.PRK_NM, address: p.ROAD_ADDR || p.ADDRESS || '', total,
      // 명세서엔 '주차 가능 면수'라고 돼 있지만 실제 값은 '주차된 차량 수'라는 대조 결과를 따른다.
      // https://github.com/ryu-han-kr/CrowdView/pull/449
      free: Math.max(0, total - parked),
      updated: p.CUR_PRK_TIME || '', ...(num(p.LAT) && num(p.LNG) ? { at: [num(p.LAT), num(p.LNG)] } : {}),
      baseFee: num(p.RATES), baseMin: num(p.TIME_RATES), addFee: num(p.ADD_RATES), addMin: num(p.ADD_TIME_RATES)
    }];
  }).sort((a, b) => b.free - a.free);
}

// 주변 행사, 도로 흐름, 사고·통제. 같은 응답에 함께 들어 있다. 비어 있으면 빈 배열이나 빈 문자열로 올 때가 많다.
const list = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? [v] : []);
const t = v => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
export function parseCity(d) {
  const road = list(d.ROAD_TRAFFIC_STTS?.AVG_ROAD_DATA ?? d.ROAD_TRAFFIC_STTS)[0] ?? {};
  return {
    road: t(road.ROAD_TRAFFIC_IDX) ? { level: t(road.ROAD_TRAFFIC_IDX), msg: t(road.ROAD_MSG), speed: num(road.ROAD_TRAFFIC_SPD), time: t(road.ROAD_TRAFFIC_TIME) } : null,
    blocks: list(d.ACDNT_CNTRL_STTS).filter(x => t(x.ACDNT_INFO)).slice(0, 3).map(x => ({ type: t(x.ACDNT_TYPE), info: t(x.ACDNT_INFO), until: t(x.EXP_CLR_DT) })),
    events: list(d.EVENT_STTS).filter(x => t(x.EVENT_NM)).map(x => ({ name: t(x.EVENT_NM), period: t(x.EVENT_PERIOD), place: t(x.EVENT_PLACE), url: t(x.URL), free: t(x.PAY_YN) }))
  };
}

export function parseCityData(json) {
  const d = json?.CITYDATA;
  if (!d) throw new Error(json?.RESULT?.['RESULT.MESSAGE'] || json?.RESULT?.MESSAGE || '서울시 응답을 읽을 수 없습니다');
  const p = d.LIVE_PPLTN_STTS?.[0];
  return {
    connected: true,
    now: p?.PPLTN_TIME ? [p.PPLTN_TIME, p.AREA_CONGEST_LVL, Math.round((+p.AREA_PPLTN_MIN + +p.AREA_PPLTN_MAX) / 2)] : null,
    lots: parseLots(d.PRK_STTS),
    city: parseCity(d),
    lotsWithoutLive: (Array.isArray(d.PRK_STTS) ? d.PRK_STTS : []).filter(x => x.CUR_PRK_YN !== 'Y').length
  };
}

export async function fetchLive(area, key, base = process.env.SEOUL_API_BASE || 'http://openapi.seoul.go.kr:8088') {
  const url = `${base}/${encodeURIComponent(key)}/json/citydata/1/5/${encodeURIComponent(area)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`서울시 API HTTP ${res.status}`);
  return parseCityData(await res.json());
}
