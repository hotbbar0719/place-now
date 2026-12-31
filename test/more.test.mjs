import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { unpack, find, search, norm } from '../public/logic.js';
const read = async f => JSON.parse(await readFile(new URL(`../public/data/${f}.json`, import.meta.url)));
const raw = await read('more'), areas = await read('areas'), curated = (await read('places')).places, list = unpack(raw), f = q => find(list, q, raw.brands);

test('더 많은 장소: 목록이 온전하다', () => {
  assert.ok(list.length > 8000);
  assert.equal(new Set(list.map(p => norm(p.name))).size, list.length, '이름이 겹치면 링크가 엉뚱한 곳을 연다');
  const taken = new Set([...Object.keys(areas), ...curated.flatMap(p => [p.name, ...(p.aliases || [])])].map(norm));
  assert.deepEqual(list.filter(p => taken.has(norm(p.name))).map(p => p.name), []);
  for (const p of list) {
    assert.ok(p.at[0] > 36.8 && p.at[0] < 38.4 && p.at[1] > 126.3 && p.at[1] < 128, p.name);
    assert.ok(!p.area || areas[p.area], p.name); assert.ok(p.far >= 0 && p.far <= 300); assert.ok(p.cat && p.where);
    assert.ok(!/undefined|null/.test(p.name + p.key), p.name);
  }
  const count = b => list.filter(p => p.brand === b).length;
  for (const [b, n] of Object.entries({ 스타벅스: 1100, 컴포즈커피: 1100, 빽다방: 700, 이디야커피: 800, 더벤티: 380, 메가MGC커피: 2300, 블루보틀: 15, CGV: 60, 코스트코: 8 })) assert.ok(count(b) >= n, `${b} ${count(b)}`);
  assert.ok(list.filter(p => p.cat === '카페' && /점 .*점$/.test(p.name)).length < 20, '뒤섞인 지점 이름'); assert.match(raw.cafes, /^20\d\d-\d\d$/);
});
test('더 많은 장소: 상호와 역·동네를 섞어 찾는다', () => {
  const near = f('강남역 스타벅스'); assert.ok(near.length >= 5); assert.ok(near.every(p => p.brand === '스타벅스' && p.key.includes('강남역')));
  for (const q of ['스타벅스 강남역', '강남역스타벅스', '스벅 강남역', '스타벅스 강남역점', '강남역 근처 스타벅스', '강남역 스타벅수']) assert.equal(f(q).length, near.length, q);
  assert.ok(f('메가커피 수원').every(p => p.brand === '메가MGC커피')); assert.ok(f('메가커피').length > 1500);
  assert.ok(f('영화관 홍대').length); assert.ok(f('도서관 분당').length);
  assert.equal(f(list[10].name)[0], list[10]); assert.deepEqual(f('없는말없는말'), []); assert.deepEqual(f('  '), []);
});
test('더 많은 장소: 이미 있던 장소 찾기를 가로채지 않는다', () => {
  for (const q of ['롯데월드', '강남역', '에버랜드', '코엑스']) assert.equal(search([...curated, ...Object.keys(areas).map(name => ({ name }))], q).kind, 'exact', q);
});
