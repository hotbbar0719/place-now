import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nearbyLots, pickForecast, km, parseGgXml } from '../gyeonggi-live.mjs';

test('주차: 가까운 순, 반경 밖·빈자리 미제공 제외', () => {
  const at = [37.5453, 127.2238], p = (id, lat) => ({ pkplcId: id, pkplcNm: id, latCrdn: String(lat), lonCrdn: '127.2238', pklotCnt: '100' });
  const lots = nearbyLots([p('먼', 37.56), p('가까운', 37.547), p('밖', 37.7), p('미제공', 37.546)],
    [['먼', '5'], ['가까운', '120'], ['밖', '9'], ['미제공', '']].map(([pkplcId, avblPklotCnt]) => ({ pkplcId, avblPklotCnt, pklotCnt: '100' })), at, { radiusKm: 3 });
  assert.deepEqual(lots.map(l => [l.name, l.free]), [['가까운', 100], ['먼', 5]]);
});
test('거리: 위도 0.01도는 약 1.1km', () => assert.ok(Math.abs(km([37, 127], [37.01, 127]) - 1.11) < 0.01));
test('예측: 이름이 똑같은 곳 우선, 없으면 null', () => {
  const i = (tAtsNm, cnctrRate) => ({ tAtsNm, cnctrRate, baseYmd: '20261226' });
  assert.deepEqual(pickForecast([i('에버랜드 캐리비안베이', '10'), i('에버랜드', '61.24')], '에버랜드'), { name: '에버랜드', days: [['2026-12-26', 61.2]] });
  assert.equal(pickForecast([i('에버랜드', '1')], '스타필드 하남'), null);
  // 서울은 이름이 겹치는 곳이 많아 똑같은 이름만 받는다
  assert.equal(pickForecast([i('코엑스 아쿠아리움', '1')], '코엑스', true), null);
  assert.equal(pickForecast([i('종묘 [유네스코 세계유산]', '1')], '종묘', true).name, '종묘 [유네스코 세계유산]');
});
test('장소 파일: 서울은 구역, 경기는 좌표와 시군구가 있고 링크는 https', () => {
  const read = f => JSON.parse(readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)));
  const { places, conditions } = read('places'), { areas } = read('baseline');
  assert.equal(new Set(places.map(p => p.name)).size, places.length);
  for (const p of places) {
    assert.ok(p.area ? areas[p.area] : p.sigungu, p.name);
    if (p.gu) assert.ok(/^11\d{3}$/.test(p.gu) && !p.sigungu, p.name);
    if (p.sigungu) assert.ok(/^41\d{3}$/.test(p.sigungu) && p.at[0] > 36.8 && p.at[0] < 38.3 && p.at[1] > 126.3 && p.at[1] < 127.9, p.name);
    for (const u of [...(p.parking || []), ...(p.tickets?.offers || [])]) assert.match(u.url, /^https:/, p.name);
    for (const o of p.tickets?.offers || []) assert.ok(!o.need || conditions[o.need]);
  }
});
test('경기도 XML: 항목과 오류 코드', () => {
  const r = parseGgXml('<ServiceResult><msgHeader><headerCd>0</headerCd><headerMsg>정상</headerMsg></msgHeader><msgBody><itemList><pkplcId>1</pkplcId><pkplcNm>A&amp;B</pkplcNm></itemList><itemList><pkplcId>2</pkplcId></itemList></msgBody></ServiceResult>').ServiceResult;
  assert.equal(r.msgHeader.headerCd, '0');
  assert.deepEqual(r.msgBody.itemList, [{ pkplcId: '1', pkplcNm: 'A&B' }, { pkplcId: '2' }]);
});

test('주차: 번호가 같은 다른 도시의 빈자리를 붙이지 않고, 오래된 값은 뺀다', () => {
  const at = [37.5, 127], now = Date.parse('2026-12-28T13:00:00+09:00');
  const p = (laeId, id) => ({ laeId, pkplcId: id, pkplcNm: laeId + id, latCrdn: '37.5', lonCrdn: '127', pklotCnt: '50' });
  const a = (laeId, id, n, t) => ({ laeId, pkplcId: id, avblPklotCnt: n, pklotCnt: '50', ocrnDt: t });
  const lots = nearbyLots([p('고양', '1'), p('과천', '1'), p('과천', '2')], [a('고양', '1', '7', '2026-12-28 12:55:00.1'), a('과천', '2', '9', '2026-12-27 12:55:00')], at, { now });
  assert.deepEqual(lots.map(l => [l.name, l.free]), [['고양1', 7]]);
});

test('경기 주차: 위치가 붙은 전체 목록에서도 믿을 수 없는 값은 뺀다', async () => {
  const { allLots } = await import('../gyeonggi-live.mjs');
  const info = ['1', '2', '3'].map(id => ({ laeId: 'A', pkplcId: id, pkplcNm: '주차장' + id, latCrdn: '37.3', lonCrdn: '127.1', pklotCnt: '50' })), now = Date.parse('2026-12-31T14:00:00+09:00');
  const avail = [{ laeId: 'A', pkplcId: '1', avblPklotCnt: '12', ocrnDt: '2026-12-31 13:50:00' }, { laeId: 'A', pkplcId: '2', avblPklotCnt: '9', ocrnDt: '2026-12-31 09:00:00' }];
  assert.deepEqual(allLots(info, avail, now), [{ name: '주차장1', address: '', total: 50, free: 12, updated: '2026-12-31 13:50:00', at: [37.3, 127.1] }]);
});
