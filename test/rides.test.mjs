import test from 'node:test';
import assert from 'node:assert/strict';
import { packRides } from '../rides.mjs';
test('놀이기구: 대기 0분과 미공개를 구분하고 오늘 운영시간만 쓴다', () => {
  const live = { liveData: [{ name: 'A', entityType: 'ATTRACTION', status: 'OPERATING', queue: { STANDBY: { waitTime: 0 } } }, { name: 'B', entityType: 'ATTRACTION', status: 'CLOSED' }, { name: 'S', entityType: 'SHOW', status: 'OPERATING' }] };
  const plan = { schedule: [{ date: '2026-12-28', type: 'OPERATING', openingTime: '2026-12-28T10:00:00+09:00', closingTime: '2026-12-28T20:00:00+09:00' }] };
  assert.deepEqual(packRides(live, plan, '2026-12-28'), { list: [['A', 'OPERATING', 0], ['B', 'CLOSED', null]], hours: ['10:00', '20:00'] });
  assert.equal(packRides(live, {}, '2026-12-28').hours, null);
});
