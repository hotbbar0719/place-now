// 한국관광공사 국문 관광정보(KorService2): 운영시간·휴무일·입장료·주차 안내. DATA_GO_KR_KEY 로 전국 관광지를 찾는다.
import { getApi, km, norm } from './gyeonggi-live.mjs';

const text = s => String(s ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim();
const arr = v => (Array.isArray(v) ? v : v ? [v] : []);
const first = (o, ...keys) => text(keys.map(k => o[k]).find(v => text(v)) ?? '');

export function pickSpot(items, name, at) {
  const want = norm(name);
  return items.filter(i => ['12', '14', '28', '38'].includes(String(i.contenttypeid)) && norm(i.title).includes(want))
    .filter(i => !at || !Number(i.mapy) || km(at, [Number(i.mapy), Number(i.mapx)]) < 5)
    .sort((a, b) => (norm(b.title) === want) - (norm(a.title) === want) || a.title.length - b.title.length)[0] ?? null;
}

// 관광지·문화시설·레포츠·쇼핑은 같은 뜻의 항목 이름이 서로 다르다
export function readInfo(title, intro = {}, extra = []) {
  const named = re => text(extra.find(e => re.test(String(e.infoname).replace(/\s/g, '')))?.infotext);
  const out = {
    title,
    hours: first(intro, 'usetime', 'usetimeculture', 'usetimeleports', 'opentime'),
    closed: first(intro, 'restdate', 'restdateculture', 'restdateleports', 'restdateshopping'),
    fee: first(intro, 'usefee', 'usefeeleports') || named(/입장료|관람료|이용요금|이용료/),
    parking: [first(intro, 'parking', 'parkingculture', 'parkingleports', 'parkingshopping'),
      first(intro, 'parkingfee', 'parkingfeeleports') || named(/주차요금/)].filter(Boolean).join('\n')
  };
  return out.hours || out.closed || out.fee || out.parking ? out : null;
}

export async function fetchTourInfo(name, at, key, base = process.env.KOR_API_BASE || 'https://apis.data.go.kr/B551011/KorService2') {
  const k = key.includes('%') ? key : encodeURIComponent(key);
  const call = async (op, q) => {
    const r = (await getApi(`${base}/${op}?serviceKey=${k}&MobileOS=ETC&MobileApp=placenow&_type=json&${q}`, '관광공사 관광정보')).response;
    if (r?.header?.resultCode !== '0000') throw new Error(`관광공사 관광정보: ${r?.header?.resultMsg || '응답 오류'}`);
    return arr(r.body?.items?.item);
  };
  const spot = pickSpot(await call('searchKeyword2', `numOfRows=50&pageNo=1&keyword=${encodeURIComponent(name)}`), name, at);
  if (!spot) return null;
  const q = `contentId=${spot.contentid}&contentTypeId=${spot.contenttypeid}`;
  const [intro, extra] = await Promise.all([call('detailIntro2', q), call('detailInfo2', q)]);
  return readInfo(text(spot.title), intro[0], extra);
}
