import test from 'node:test';
import assert from 'node:assert/strict';
import { pickSpot, readInfo } from '../tour-info.mjs';
test('관광정보: 이름이 같은 곳 우선, 멀거나 음식점이면 제외', () => {
  const s = (title, contenttypeid, mapy) => ({ title, contenttypeid, mapy: String(mapy), mapx: '127.2026' });
  const at = [37.294, 127.2026];
  assert.equal(pickSpot([s('에버랜드 식당', '39', 37.294), s('에버랜드 장미원', '12', 37.294), s('에버랜드', '12', 37.294)], '에버랜드', at).title, '에버랜드');
  assert.equal(pickSpot([s('에버랜드', '12', 35)], '에버랜드', at), null);
});
test('관광정보: 유형별 항목과 태그 제거', () => {
  assert.deepEqual(readInfo('가', { usetimeculture: '09:00<br>18:00', usefee: '', parkingfee: '무료' }, [{ infoname: '입 장 료', infotext: '3,000원&nbsp;' }]),
    { title: '가', hours: '09:00\n18:00', closed: '', fee: '3,000원', parking: '무료' });
  assert.equal(readInfo('나', {}, []), null);
});
