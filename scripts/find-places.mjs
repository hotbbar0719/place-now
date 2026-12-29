// 장소를 추가할 때 쓴다: 관광공사에 등록된 정확한 이름, 좌표, 법정동 코드, 운영시간·휴무일을 찾아 보여 준다 (키는 출력하지 않는다)
// 사용: NAMES="창덕궁,덕수궁" node scripts/find-places.mjs
import { getApi } from '../gyeonggi-live.mjs';
import { pickSpot, readInfo } from '../tour-info.mjs';
const key = process.env.DATA_GO_KR_KEY.trim(), k = key.includes('%') ? key : encodeURIComponent(key);
const call = async (op, q) => { const i = (await getApi(`https://apis.data.go.kr/B551011/KorService2/${op}?serviceKey=${k}&MobileOS=ETC&MobileApp=placenow&_type=json&${q}`, '관광공사')).response?.body?.items?.item; return Array.isArray(i) ? i : i ? [i] : []; };
for (const name of (process.env.NAMES || '').split(',').map(s => s.trim()).filter(Boolean)) try {
  const found = await call('searchKeyword2', `numOfRows=50&pageNo=1&keyword=${encodeURIComponent(name)}`), s = pickSpot(found, name);
  if (!s) { console.log('없음', name, '|', found.filter(i => ![32, 39].includes(+i.contenttypeid)).map(i => `${i.title}(${i.contenttypeid},${i.mapy},${i.mapx},${i.lDongRegnCd}${i.lDongSignguCd})`).slice(0, 8).join(' / ')); continue; }
  const info = readInfo(s.title, (await call('detailIntro2', `contentId=${s.contentid}&contentTypeId=${s.contenttypeid}`))[0]);
  console.log('찾음', JSON.stringify({ name, title: s.title, at: [+s.mapy, +s.mapx], code: `${s.lDongRegnCd}${s.lDongSignguCd}`, addr: s.addr1, hours: info?.hours, closed: info?.closed, fee: info?.fee?.slice(0, 60) }));
} catch (e) { console.log('오류', name, e.message); }
