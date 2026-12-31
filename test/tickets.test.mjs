import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deals } from '../public/logic.js';
const { places, conditions } = JSON.parse(readFileSync(new URL('../public/data/places.json', import.meta.url)));
const T = n => places.find(p => p.name === n).tickets;

test('입장권: 해가 바뀌면 12월 할인이 빠지고 1월에도 쓰는 가격만 남는다', () => {
  const t = { types: ['가'], list: { 가: 100 }, listUntil: '2026-12-31', offers: [{ name: '12월', price: { 가: 50 }, until: '2026-12-31' }, { name: '1월', price: { 가: 60 }, from: '2027-01-01', until: '2027-01-31' }, { name: '카드', need: 'c', price: { 가: 40 } }] };
  const names = (d, have) => deals(t, d, '가', have)?.mine.map(o => o.name);
  assert.deepEqual(names('2026-12-31'), ['12월', '정가']);
  assert.deepEqual(names('2027-01-01'), ['1월']); // 정가 기한도 끝나 정가는 모르는 것으로
  assert.deepEqual(names('2027-01-01', { c: true }), ['카드', '1월']);
  const card = deals(t, '2027-02-01', '가');
  assert.equal(card.best, null); assert.equal(card.ok.length, 1); // 카드가 있어야만 가격이 나온다
  assert.equal(deals({ ...t, offers: t.offers.slice(0, 2) }, '2027-02-01', '가'), null);
});
test('입장권 자료: 날짜와 조건이 바르고, 할인 가격은 정가보다 싸다', () => {
  const day = /^\d{4}-\d\d-\d\d$/;
  for (const { name, tickets: t } of places.filter(p => p.tickets)) {
    assert.match(t.checked, day, name); if (t.listUntil) assert.match(t.listUntil, day, name);
    for (const x of t.types) assert.ok(t.list[x] > 0, name);
    for (const o of t.offers) {
      for (const k of ['from', 'until']) if (o[k]) assert.match(o[k], day, o.name);
      if (o.need) assert.ok(conditions[o.need], o.need);
      for (const x in o.price) assert.ok(t.types.includes(x) && o.price[x] < t.list[x], `${name} ${o.name}`);
    }
  }
});
