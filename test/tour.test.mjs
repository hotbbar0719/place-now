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
test('관광정보: 이름이 비슷하기만 한 매장은 붙이지 않는다', () => {
  const s = (title, contenttypeid) => ({ title, contenttypeid });
  assert.equal(pickSpot([s('롯데월드 쇼핑몰', '38'), s('롯데월드 민속박물관', '14')], '롯데월드'), null);
  assert.equal(pickSpot([s('수원 화성 [유네스코 세계유산]', '12')], '수원화성').contenttypeid, '12');
});
test('관광정보: 붙어 있는 문장을 줄로 나눈다', () => {
  assert.equal(readInfo('가', { usetime: '[평일]10:00~22:00 (입장 21:00)[주말]10:00~23:00※ 문의' }).hours, '[평일]10:00~22:00 (입장 21:00)\n[주말]10:00~23:00\n※ 문의');
  assert.equal(readInfo('가', { usefee: '- 어른 31,000원- 어린이 27,000원' }).fee, '- 어른 31,000원\n- 어린이 27,000원');
});
