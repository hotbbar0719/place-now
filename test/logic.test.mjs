import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { search, closedOn, hoursOn, adultFee, forecast, advise, gate, usually, meter, against, gist, dayRead } from '../public/logic.js';
const read = f => JSON.parse(readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)));
const hol = read('holidays'), P = read('places'), areas = Object.keys(read('baseline').areas);
const own = new Set(P.places.map(p => p.name));
const all = [...P.places, ...areas.filter(a => !own.has(a)).map(a => ({ name: a, area: a, aliases: P.areaAliases[a] }))];
const top = q => { const r = search(all, q); return [r.kind, r.hits[0]?.name]; };

test('검색: 이름, 별명, 오타', () => {
  for (const [q, name] of Object.entries({ 롯데월드: '롯데월드', 잠실: '잠실역', 홍대: '홍대 관광특구', 강남: '강남역', 더현대: '더현대 서울', 광교: '광교호수공원', 여의도: '여의도', '일산 호수공원': '일산호수공원', 캐리비안베이: '캐리비안베이', 과천과학관: '국립과천과학관', '스타필드 하남': '스타필드 하남', 덕수궁: '덕수궁', 서울숲: '서울숲공원' })) assert.deepEqual(top(q), ['exact', name], q);
  for (const [q, name] of Object.entries({ 롯대월드: '롯데월드', 에버렌드: '에버랜드', 경북궁: '경복궁', 스타필두하남: '스타필드 하남', 캐리비언베이: '캐리비안베이' })) assert.deepEqual(top(q), ['typo', name], q);
  assert.equal(top('스타필드 위례')[0], 'part'); // 다른 말이 섞이면 바꿔 보여 준다고 알린다
  for (const q of ['해운대', '코스트코', '경주', 'ㅋㅋㅋ']) assert.equal(top(q)[0], 'none', q);
});
test('장소 자료: 구역 이름이 실제로 있고 이름이 겹치지 않는다', () => {
  assert.equal(own.size, P.places.length);
  for (const p of P.places) { if (p.area) assert.ok(areas.includes(p.area), p.name); if (p.sigungu) assert.ok(/^41\d{3}$/.test(p.sigungu) && p.at?.length === 2, p.name); assert.ok(p.area || p.sigungu, p.name); }
  for (const a in P.areaAliases) assert.ok(areas.includes(a), a);
});

const PALACE = '매주 화요일\n※ 단, 정기휴일이 공휴일 및 대체공휴일과 겹칠 경우에는 개방하며, 그 다음의 첫 번째 비공휴일이 정기휴일임';
const shut = (t, d) => { const c = closedOn(t, d, hol); return c ? (c.sure ? '휴무' : '확인') : '-'; };
test('휴무일: 실제 등록 문구', () => {
  assert.equal(shut(PALACE, '2026-12-29'), '휴무');
  assert.equal(shut(PALACE, '2026-12-30'), '-');
  assert.equal(shut('매주 월요일\n※ 계절 및 기상 상황에 따라 변경될 수 있으므로 방문 전 홈페이지 참조', '2026-12-28'), '휴무');
  assert.equal(shut('연중무휴\n※ 기상 상태에 따라 일부 어트랙션 중단 가능', '2027-01-01'), '-');
  assert.equal(shut('1월 1일 / 설·추석 당일\n※ 시설 별로 상이', '2027-01-01'), '휴무');
  const MUSEUM = '[휴관일]1월 1일 / 설·추석 당일\n[정기휴실일]매년 3월/6월/9월/12월 첫 번째 월요일';
  assert.equal(shut(MUSEUM, '2026-12-07'), '휴무'); assert.equal(shut(MUSEUM, '2026-12-14'), '-'); assert.equal(shut(MUSEUM, '2027-01-04'), '-');
  assert.equal(shut('매주 월요일~목요일', '2026-12-29'), '휴무'); assert.equal(shut('매주 월요일~목요일', '2026-12-26'), '-');
  assert.equal(shut('매주 화요일, 수요일 (비수기)', '2026-12-29'), '확인');
  assert.equal(shut('[주제원(온실, 주제정원)] 매주 월요일\n[열린숲 / 호수원 / 습지원] 연중무휴', '2026-12-28'), '확인');
  const FOREST = '매주 월요일 / 1월 1일 / 설·추석 연휴\n※ 동절기(12월~2월) 매주 일요일';
  assert.equal(shut(FOREST, '2026-12-27'), '휴무'); assert.equal(shut(FOREST, '2027-05-30'), '-');
  const VALLEY = '[포천아트밸리]\n- 매달 첫 번째 화요일 (단, 정기휴장일이 공휴일인 경우 그 다음날 휴장)\n[모노레일]\n- 매주 월요일 오전 점검';
  assert.equal(shut(VALLEY, '2027-01-05'), '휴무'); assert.equal(shut(VALLEY, '2027-01-12'), '-');
  assert.deepEqual(closedOn(VALLEY, '2026-12-28', hol), { sure: false, why: '모노레일 매주 월요일' }); // 일부 시설만 쉬면 단정하지 않는다
  assert.equal(shut('설∙추석 당일', '2027-02-07'), '휴무'); assert.equal(shut('설∙추석 당일', '2027-02-08'), '-'); assert.equal(shut('설·추석 연휴', '2027-02-06'), '휴무');
  assert.equal(shut('명절', '2027-09-15'), '휴무'); assert.equal(shut('명절', '2027-09-16'), '확인'); assert.equal(shut('명절 당일', '2027-09-16'), '-');
  assert.equal(shut('연중무휴\n※ 시설별 쉬는날 상이', '2027-02-07'), '-'); assert.equal(shut('※ 시설 별 상이', '2027-02-07'), '-');
  assert.equal(shut('점포별로 상이함', '2026-12-29'), '-'); assert.equal(shut('', '2026-12-29'), '-');
});
test('휴무일: 공휴일과 겹치면 열고 다음 날 쉰다', () => {
  const h = { '2027-03-01': '삼일절' }; // 월요일
  const M = '매주 월요일 (단, 월요일이 공휴일인 경우 다음의 첫 평일 대체 휴관)';
  assert.equal(closedOn(M, '2027-03-01', h), null);
  assert.equal(closedOn(M, '2027-03-02', h).sure, true);
  assert.equal(closedOn(M, '2027-03-03', h), null);
});
test('운영시간: 계절과 요일에 맞는 줄', () => {
  const at = (t, d) => { const h = hoursOn(t, d, hol); return h && (h.always ? '상시' : `${h.open}-${h.close}${h.last ? '/' + h.last : ''}`); };
  const LW = '[월요일~목요일/일요일]- 10:00~21:00 (입장 마감 20:00)\n[금요일~토요일]- 10:00~22:00 (입장 마감 21:00)';
  assert.equal(at(LW, '2026-12-29'), '10:00-21:00/20:00'); assert.equal(at(LW, '2027-01-02'), '10:00-22:00/21:00');
  assert.equal(at('[1월~2월/11월~12월]09:00~17:00 (입장마감 16:00)\n[3월~5월/9월~10월]09:00~18:00 (입장마감 17:00)\n[6월~8월] 09:00~18:30 (입장마감 17:30)', '2026-12-29'), '09:00-17:00/16:00');
  assert.equal(at('[3월~4월/9월~10월]- 09:00~18:00\n[5월~8월]-09:00~19:00\n[11월~2월]-09:00~17:00 (입장 마감 16:00)\n[전시온실]- 10:00~17:00', '2027-01-20'), '09:00-17:00/16:00');
  assert.equal(at('[남한산성 행궁]하절기(4월~10월) 10:00~18:00 동절기(11월~3월) 10:00~17:00\n※ 30분전 매표 마감', '2026-12-29'), '10:00-17:00');
  const OUT = '[하절기(5월~10월)]\n- 일반매장 10:30~21:00\n- 전문식당가 11:00~21:00\n[동절기(11월~4월)]\n- 일반매장 월요일~목요일 10:30~20:30\n- 일반매장 금요일~일요일 및 공휴일 10:30~21:00\n- 전문식당가 11:00~21:00';
  assert.equal(at(OUT, '2026-12-29'), '10:30-20:30'); assert.equal(at(OUT, '2027-01-01'), '10:30-21:00');
  const MU = '[실내 전시실]\n- 월요일~화요일/목요일~금요일/일요일 09:30~17:30 (입장 마감 17:00)\n- 수요일/토요일 09:30~21:00 (입장 마감 20:30)\n[옥외 전시장(정원)]- 07:00~22:00';
  assert.equal(at(MU, '2026-12-29'), '09:30-17:30/17:00'); assert.equal(at(MU, '2026-12-30'), '09:30-21:00/20:30');
  assert.equal(at('- 평일 10:00~22:30\n- 주말· 공휴일 10:00~23:00\n※ 마감 30분 전까지', '2027-01-01'), '10:00-23:00');
  assert.equal(at('월요일~목요일 10:30~20:00금요일~일요일 10:30~20:30', '2026-12-27'), '10:30-20:30');
  assert.equal(at('[6월 29일~9월 18일]\n- 평일·일요일 10:00~19:00\n[9월 19일~다음 해 6월 13일]\n- 평일·일요일 10:00~21:00 (입장 마감 20:00)\n- 토요일·공휴일·연휴 10:00~22:00', '2026-12-29'), '10:00-21:00/20:00');
  assert.equal(at('[하절기(4~10월)]09:00~18:00\n[동절기(11~3월)]09:00~17:00', '2026-12-29'), '09:00-17:00');
  const GARDEN = '[1월~2월/12월]10:00~17:00\n[3월/11월]09:30~17:30\n[4월/7월~10월]09:00~18:00\n[5월~6월]09:00~18:30';
  for (const [d, h] of [['2026-12-29', '10:00-17:00'], ['2027-03-10', '09:30-17:30'], ['2027-04-10', '09:00-18:00'], ['2027-05-10', '09:00-18:30']]) assert.equal(at(GARDEN, d), h);
  assert.equal(at('상시 개방', '2026-12-29'), '상시'); assert.equal(at('점포별로 상이함', '2026-12-29'), null);
});
test('어른 요금 읽기', () => {
  assert.equal(adultFee('- 개인 대인 3,000원'), 3000); assert.equal(adultFee('- 성인(만 19세 이상~만 65세 미만) 11,000원'), 11000);
  assert.equal(adultFee('무료\n※ 유료 특별 전시 제외'), 0); assert.equal(adultFee('- 성인/청소년 39,000원'), 39000); assert.equal(adultFee('※ 홈페이지 참조'), null);
});

const row = Array.from({ length: 24 }, (_, h) => [0, h < 9 ? 100 : h <= 18 ? 1000 : 400, 0]); // 9~18시 붐비고 19시부터 한산
test('도착 예상은 지금 붐비는 정도를 이어 간다', () => {
  assert.equal(forecast(row, ['2026-12-29 12:00', '여유', 1500], 14), 1500);
  assert.equal(forecast(row, ['2026-12-29 12:00', '여유', 1500], 19), 600);
  assert.equal(forecast(row, ['2026-12-29 12:00', '여유', 9000], 14), 2500); // 지나친 비율은 막는다
});
test('한 줄 결론', () => {
  const say = (clock, level, x = {}) => advise({ clock: `2026-12-29 ${clock}`, last: [`2026-12-29 ${clock}`, level, 1000], row, ...x });
  assert.equal(say('12:10', '여유').title, '지금 가도 좋아요');
  assert.equal(say('16:10', '붐빔').lead, '19시 이후를 추천해요');
  assert.equal(say('16:10', '붐빔', { hours: { open: '10:00', close: '18:00', last: null } }).lead, undefined); // 문 닫은 뒤를 추천하지 않는다
  assert.deepEqual(say('12:10', '여유', { closed: { sure: true, why: '매주 화요일' } }), { tone: 'no', title: '오늘은 쉬는 날이에요', sub: '쉬는 날: 매주 화요일.', plan: [] });
  assert.equal(say('02:10', '여유').title, '지금은 한산해요');
  assert.deepEqual(say('12:10', '여유').plan.map(p => p.hour), [13, 14, 15]);
  assert.deepEqual(say('19:10', '여유', { hours: { open: '10:00', close: '22:00', last: '21:00' } }).plan.map(p => p.hour), [20]);
  const g = (t, hours) => gate({ clock: `2026-12-29 ${t}`, hours })?.title;
  const H = { open: '10:00', close: '21:00', last: '20:00' };
  assert.equal(g('09:30', H), '아직 문 열기 전이에요'); assert.equal(g('19:20', H), '곧 입장이 끝나요'); assert.equal(g('20:30', H), '오늘 입장은 끝났어요'); assert.equal(g('21:00', H), '오늘은 문을 닫았어요'); assert.equal(g('12:00', H), undefined);
  assert.equal(usually(row, 12), '보통 붐비는 시간이에요'); assert.equal(usually(row, 21), '보통 한산한 시간이에요');
});
test('평소와 비교: 평소를 100%로 채우고 넘친 만큼 따로 그린다', () => {
  assert.deepEqual(meter(20, 100), { ratio: .2, diff: -80, mark: 66.7, fill: 13.3, over: 0 });
  const m = meter(130, 100); assert.equal(m.diff, 30); assert.equal(m.fill, m.mark); assert.equal(m.over, 20);
  const far = meter(250, 100); assert.equal(far.mark, 40); assert.equal(far.fill + far.over, 100); // 1.5배를 넘으면 눈금이 늘어난다
  assert.equal(meter(10, 0), null); assert.equal(meter(undefined, 5), null);
  assert.equal(against(3), '평소와 비슷해요'); assert.equal(against(-28), '평소보다 28% 적어요'); assert.equal(against(35), '평소보다 35%나 많아요'); assert.equal(against(0, '평소 목요일'), '평소 목요일과 비슷해요');
  assert.match(gist(3, 40), /다른 곳/); assert.match(gist(2, -12), /그래도 붐비는/); assert.match(gist(0, 30), /아직 붐비지는/);
});
test('하루 예측 읽기: 30일 안의 같은 요일과 비교하고 순위로 세 단계', () => {
  const days = Array.from({ length: 28 }, (_, i) => [new Date(Date.UTC(2027, 1, 1 + i)).toISOString().slice(0, 10), i]); // 2/1 월요일부터 0~27
  const r = dayRead(days, '2027-02-27'); assert.equal(r.level, 2); assert.equal(r.avg, (5 + 12 + 19) / 3); assert.equal(r.lo, 5); assert.equal(r.hi, 19);
  assert.equal(dayRead(days, '2027-02-02').level, 0); assert.equal(dayRead(days, '2027-02-15').level, 1);
  assert.equal(dayRead(days, '2027-02-27', { '2027-02-06': '휴일' }).lo, 12); assert.equal(dayRead(days, '2027-05-01'), null);
});
