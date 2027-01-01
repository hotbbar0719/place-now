import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from '../net.mjs';
import { live } from '../live.mjs';

test('서버가 멈추면 열다섯 번까지만 기다리고, 다른 서버는 계속 부른다', async () => {
  const real = globalThis.fetch, calls = {}; let ok = false;
  globalThis.fetch = async u => { const h = new URL(u).host; calls[h] = (calls[h] || 0) + 1; if (h === 'a.kr' && !ok) throw new Error('시간 초과'); return new Response('답'); };
  try {
    for (let i = 0; i < 14; i++) await assert.rejects(get('http://a.kr/x'));
    ok = true; assert.equal((await get('http://a.kr/x')).text, '답'); ok = false; // 한 번 답하면 처음부터 다시 센다
    for (let i = 0; i < 40; i++) await assert.rejects(get('http://a.kr/x'));
    assert.equal(calls['a.kr'], 14 + 1 + 15);
    assert.equal((await get('http://b.kr/x')).text, '답');
  } finally { globalThis.fetch = real; }
});
test('예측과 관광안내를 새로 받지 못하면 사흘까지는 지난번 결과를 쓰고, 받은 때는 그대로 둔다', async () => {
  const real = globalThis.fetch; globalThis.fetch = async () => { throw new Error('막음'); };
  process.env.DATA_GO_KR_KEY = 't'; delete process.env.GG_PARKING_KEY; delete process.env.SEOUL_API_KEY;
  const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), p = { name: '한국민속촌', sigungu: '41463', at: [37.26, 127.12] };
  const prev = h => ({ forecast: { name: '가' }, forecastAt: ago(h), forecastFor: '한국민속촌#2', info: { title: '나' }, infoAt: ago(h), infoFor: '한국민속촌' });
  try {
    const old = prev(30), r = await live(p, old);
    assert.deepEqual([r.tour, r.forecast.name, r.forecastAt, r.guide, r.info.title, r.infoAt], ['ok', '가', old.forecastAt, 'ok', '나', old.infoAt]);
    const gone = await live(p, prev(80));
    assert.deepEqual([gone.tour, gone.forecast, gone.guide, gone.info], ['error', null, 'error', null]);
  } finally { globalThis.fetch = real; delete process.env.DATA_GO_KR_KEY; }
});
