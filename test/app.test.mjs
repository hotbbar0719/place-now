import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, groupRecent } from '../feed.mjs';
import { parseLots, parseCityData } from '../seoul-live.mjs';
import { summarize } from '../scripts/build-data.mjs';

test('CSV: BOM, 따옴표, 쉼표', () => {
  assert.deepEqual(parseCsv('\uFEFF"a","b"\r\n"x,1","y""z"\r\n'), [{ a: 'x,1', b: 'y"z' }]);
});
test('같은 시간대는 마지막 값만', () => {
  const g = groupRecent([
    { area: 'A', time: '2026-12-25 10:30', level: '보통', pop: 2 },
    { area: 'A', time: '2026-12-25 10:00', level: '여유', pop: 1 }]);
  assert.deepEqual(g.A, [['2026-12-25 10:30', '보통', 2]]);
});
test('평소값: 날짜별로 먼저 평균, 공휴일 분리', () => {
  const r = (time, pop) => ({ area: 'A', time, pop });
  const s = summarize([r('2026-12-04 10:00', 100), r('2026-12-04 10:30', 300), r('2026-12-11 10:00', 400), r('2026-12-25 10:00', 9999)], { '2026-12-25': '성탄절' });
  assert.deepEqual(s.areas.A['5'][10], [200, 300, 400]);
  assert.equal(s.areas.A.H[10][1], 9999);
  assert.equal(s.areas.A['5'][11], null);
});
test('주차: 빈자리 = 전체 - 주차된 차, 미제공은 제외', () => {
  const lots = parseLots([
    { PRK_NM: '가', CPCTY: '100', CUR_PRK_CNT: '42', CUR_PRK_YN: 'Y' },
    { PRK_NM: '나', CPCTY: '50', CUR_PRK_CNT: '60', CUR_PRK_YN: 'Y' },
    { PRK_NM: '다', CPCTY: '50', CUR_PRK_CNT: '', CUR_PRK_YN: 'N' },
    { PRK_NM: '라', CPCTY: '50', CUR_PRK_CNT: '', CUR_PRK_YN: 'Y' }]);
  assert.deepEqual(lots.map(l => [l.name, l.free]), [['가', 58], ['나', 0]]);
});
test('서울시 오류 응답은 예외', () => {
  assert.throws(() => parseCityData({ RESULT: { 'RESULT.MESSAGE': '인증키 오류' } }), /인증키 오류/);
});

test('날씨는 장소마다 가장 최근 값만 남긴다', async () => {
  const { latestSky } = await import('../feed.mjs');
  const row = (time, t) => ({ area: '가', time, sky: [t, '없음', '30', '10'] });
  assert.deepEqual(latestSky([row('2026-12-28 09:05', '1.0'), row('2026-12-28 08:00', '-2'), { area: '나', time: 'x', sky: ['', '', '', ''] }]),
    { 가: ['2026-12-28 09:05', '1.0', '없음', '30', '10'] });
});

test('자료 서버가 잠깐 오류를 내면 다시 받는다', async () => {
  const { patient } = await import('../feed.mjs');
  const real = globalThis.fetch, codes = [503, 0, 200]; let n = 0;
  globalThis.fetch = async () => { const c = codes[n++]; if (!c) throw new Error('끊김'); return { status: c }; };
  try {
    assert.equal((await patient('x', { wait: 1 })).status, 200); assert.equal(n, 3);
    n = 0; codes.splice(0, 3, 404);
    assert.equal((await patient('x', { wait: 1 })).status, 404); assert.equal(n, 1);
  } finally { globalThis.fetch = real; }
});
