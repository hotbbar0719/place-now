// 경기도 주차 자료 점검용: 두 목록을 잇는 번호가 겹치지 않는지, 전체 면수가 서로 맞는지 본다 (키는 출력하지 않는다)
import { fetchGgParking, lotKey } from '../gyeonggi-live.mjs';
const { info, avail } = await fetchGgParking(process.env.GG_PARKING_KEY.trim());
const dup = (l, f) => l.length - new Set(l.map(f)).size;
console.log('점검 개수', info.length, avail.length, '| 번호 중복', dup(info, lotKey), dup(avail, lotKey));
const by = Map.groupBy(info, lotKey), pairs = avail.flatMap(a => (by.get(lotKey(a)) || []).map(i => [i, a]));
console.log('점검 면수', pairs.length, '쌍 중 불일치', pairs.filter(([i, a]) => i.pklotCnt !== a.pklotCnt).length, '| 이름 불일치', pairs.filter(([i, a]) => i.pkplcNm !== a.pkplcNm).length, '| 짝 없는 빈자리', avail.filter(a => !by.has(lotKey(a))).length);
const age = avail.map(a => (Date.now() - Date.parse(`${String(a.ocrnDt).slice(0, 16).replace(' ', 'T')}:00+09:00`)) / 36e5);
console.log('점검 2시간 넘은 값', age.filter(h => h > 2).length, '| 시각 없음', age.filter(Number.isNaN).length, '| 빈자리가 전체보다 많음', avail.filter(a => +a.avblPklotCnt > +a.pklotCnt).length);
for (const w of ['고양종합운동장', '선경도서관', '정약용', '와부 제5', '공영노외']) for (const i of info.filter(x => x.pkplcNm?.includes(w)).slice(0, 3)) console.log('점검', i.laeNm, i.pkplcNm, i.pklotCnt, '=>', avail.filter(a => lotKey(a) === lotKey(i)).map(a => JSON.stringify(a)).join(' '));
