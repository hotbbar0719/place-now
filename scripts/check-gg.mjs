// 경기도 주차 자료 점검용: 두 목록을 잇는 번호가 겹치지 않는지, 전체 면수가 서로 맞는지 본다 (키는 출력하지 않는다)
import { fetchGgParking } from '../gyeonggi-live.mjs';
const { info, avail } = await fetchGgParking(process.env.GG_PARKING_KEY.trim());
const dup = (l, f) => l.length - new Set(l.map(f)).size;
console.log('점검 개수', info.length, avail.length, '| 번호 중복', dup(info, x => x.pkplcId), dup(avail, x => x.pkplcId));
console.log('점검 항목', Object.keys(info[0]).join(','), '//', Object.keys(avail[0]).join(','));
for (const l of [info, avail]) console.log('점검 예시', l.slice(0, 2).map(x => JSON.stringify(x)).join(' '));
const by = Map.groupBy(info, x => x.pkplcId), pairs = avail.flatMap(a => (by.get(a.pkplcId) || []).map(i => [i, a]));
console.log('점검 면수', pairs.length, '쌍 중 불일치', pairs.filter(([i, a]) => i.pklotCnt !== a.pklotCnt).length);
for (const w of ['고양종합운동장', '선경도서관', '정약용', '와부 제5', '공영노외']) for (const i of info.filter(x => x.pkplcNm?.includes(w)).slice(0, 3)) console.log('점검', JSON.stringify(i), '=>', avail.filter(a => a.pkplcId === i.pkplcId).map(a => JSON.stringify(a)).join(' '));
