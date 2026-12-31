import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from '../live.mjs';
test('하루 단위 관광 자료는 20시간 안이면 다시 요청하지 않는다', async () => {
  const real = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('막음'); };
  process.env.DATA_GO_KR_KEY = 't'; delete process.env.GG_PARKING_KEY; delete process.env.SEOUL_API_KEY;
  try {
    const p = { name: '에버랜드', sigungu: '41461', at: [37.29, 127.2] }, now = new Date().toISOString();
    const r = await live(p, { forecast: { name: '가' }, forecastAt: now, forecastFor: '에버랜드#2', info: null, infoAt: now, infoFor: '에버랜드' });
    assert.equal(calls, 0); assert.equal(r.tour, 'ok'); assert.equal(r.guide, 'ok'); assert.equal(r.forecast.name, '가');
    const old = await live(p, { forecast: { name: '가' }, forecastAt: '2026-01-01T00:00:00Z' });
    assert.ok(calls > 0); assert.equal(old.tour, 'error');
  } finally { globalThis.fetch = real; delete process.env.DATA_GO_KR_KEY; }
});
