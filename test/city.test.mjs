import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCity } from '../seoul-live.mjs';
import { addSample, summarize } from '../waits.mjs';
import { eventsOn, calmness } from '../public/logic.js';

test('도로·통제·행사 읽기: 한 겹 안의 평균값, 빈 응답', () => {
  const c = parseCity({ ROAD_TRAFFIC_STTS: { AVG_ROAD_DATA: { ROAD_TRAFFIC_IDX: '정체', ROAD_MSG: '차량이 많아요', ROAD_TRAFFIC_SPD: 12.4, ROAD_TRAFFIC_TIME: '2026-12-29 12:00' }, ROAD_TRAFFIC_STTS: [{}] },
    ACDNT_CNTRL_STTS: [{ ACDNT_INFO: '1차로 통제', ACDNT_TYPE: '공사' }, { ACDNT_INFO: '' }], EVENT_STTS: [{ EVENT_NM: '빛 축제', EVENT_PERIOD: '2026-12-20~2026-12-31', EVENT_PLACE: '광장', URL: 'https://a' }] });
  assert.equal(c.road.level, '정체'); assert.equal(c.blocks.length, 1); assert.equal(c.events[0].name, '빛 축제');
  assert.deepEqual(parseCity({ ROAD_TRAFFIC_STTS: {}, ACDNT_CNTRL_STTS: '', EVENT_STTS: [] }), { road: null, blocks: [], events: [] });
});
test('행사: 끝난 것과 먼 것은 빼고, 오늘 하는 짧은 행사부터', () => {
  const e = (name, period) => ({ name, period });
  assert.deepEqual(eventsOn([e('긴 전시', '2026-10-01~2027-03-01'), e('끝남', '2026-12-01~2026-12-28'), e('주말 축제', '2026-12-28~2026-12-30'), e('곧', '2027-01-02~2027-01-02'), e('멀다', '2027-02-01~2027-02-02'), e('주말 축제', '2026-12-28~2026-12-30'), e('날짜 없음', '')], '2026-12-29').map(x => [x.name, x.on]),
    [['주말 축제', true], ['긴 전시', true], ['곧', false]]);
});
test('대기시간: 문 연 시간에만 적고, 새 놀이기구가 나와도 칸이 맞는다', () => {
  const pack = l => ({ list: l, hours: ['10:00', '20:00'] }), op = (n, w) => [n, 'OPERATING', w];
  assert.equal(addSample(null, pack([op('가', 10), op('나', 20), op('다', 30)]), '09:50'), null);
  let d = addSample(null, pack([op('가', 10), op('나', 20), op('다', 30)]), '10:05');
  assert.equal(addSample(d, pack([op('가', 10), op('나', 20), op('다', 30)]), '10:07'), null);
  d = addSample(d, pack([op('가', 20), op('라', 40), op('다', 30), ['나', 'CLOSED', null]]), '10:40');
  assert.deepEqual(d, { t: ['10:05', '10:40'], r: { 가: [10, 20], 나: [20, null], 다: [30, 30], 라: [null, 40] } });
  const s = summarize([{ date: '2026-12-26', day: { t: ['11:00'], r: { 가: [60] } } }, { date: '2026-12-28', day: { t: ['11:00', '11:30'], r: { 가: [10, 30] } } }, { date: '2026-12-29', day: d }], {}, '2026-12-29');
  assert.deepEqual(s.days, { on: 1, off: 1 }); assert.equal(s.rides.가.on[11], 20); assert.equal(s.hour.off[11], 60); assert.deepEqual(s.today, { 10: 26 }); // 가15 나20 다30 라40 평균
});
test('약속 장소: 앞으로 붐빌 곳은 뒤로 밀린다', () => {
  const row = f => Array.from({ length: 24 }, (_, h) => [0, f(h), 0]), at = '2026-12-29 12:00';
  const up = row(h => h > 13 ? 3000 : 1000), flat = row(() => 1000);
  const s = (level, r, h) => calmness([at, level, 1000], r, h, 3000).score;
  assert.ok(s('여유', up, 12) < s('보통', flat, 12)); assert.ok(s('여유', up, 15) > s('보통', flat, 15));
});
