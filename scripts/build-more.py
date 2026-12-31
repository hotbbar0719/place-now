# 카페·쇼핑·영화관 같은 '더 많은 장소' 목록(public/data/more.json)을 만든다. 석 달에 한 번쯤 다시 돌리면 된다.
# 자료: Overture Maps Foundation 장소·행정경계(열쇠 없이 받는 공개 자료). 필요한 것: pip install pyarrow shapely
# 사용: python3 scripts/build-more.py [받은 파일을 둘 폴더]
import collections, concurrent.futures as cf, io, json, math, os, re, sys, urllib.request
import pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq, shapely
HOST = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
W, S, E, N = 126.35, 36.88, 127.90, 38.32  # 서울·경기를 덮는 네모
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/overture'

class Remote(io.RawIOBase):  # 큰 파일에서 필요한 조각만 읽는다
    def __init__(s, key, size): s.url, s.size, s.at = HOST + key, size, 0
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.at
    def seek(s, o, w=0): s.at = (0, s.at, s.size)[w] + o; return s.at
    def read(s, n=-1):
        n = s.size - s.at if n is None or n < 0 else min(n, s.size - s.at)
        for t in range(4):
            if n <= 0: return b''
            try:
                d = urllib.request.urlopen(urllib.request.Request(s.url, headers={'Range': f'bytes={s.at}-{s.at + n - 1}'}), timeout=60).read()
                if len(d) == n: s.at += n; return d
            except OSError:
                if t == 3: raise
        raise OSError('덜 받았습니다')

def fetch(release, theme, kind, cols):
    out = f'{TMP}/{kind}.parquet'
    if os.path.exists(out): return pq.read_table(out).to_pylist()
    listing = urllib.request.urlopen(f'{HOST}?list-type=2&prefix={release}theme={theme}/type={kind}/').read().decode()
    files = [(k, int(n)) for k, n in re.findall(r'<Key>([^<]*)</Key>.*?<Size>(\d+)', listing)]
    def groups(f):
        m, hit = pq.read_metadata(pa.PythonFile(Remote(*f))), []
        for g in range(m.num_row_groups):
            rg = m.row_group(g); st = {rg.column(c).path_in_schema[5:]: rg.column(c).statistics for c in range(rg.num_columns) if rg.column(c).path_in_schema.startswith('bbox.')}
            if st['xmin'].min <= E and st['xmax'].max >= W and st['ymin'].min <= N and st['ymax'].max >= S: hit.append((f, m, g))
        return hit
    def rows(j):
        f, m, g = j; t = pq.ParquetFile(pa.PythonFile(Remote(*f)), metadata=m, pre_buffer=True).read_row_group(g, columns=cols); b = t.column('bbox').combine_chunks(); v = lambda k: pc.struct_field(b, k)
        return t.filter(pc.and_(pc.and_(pc.less_equal(v('xmin'), E), pc.greater_equal(v('xmax'), W)), pc.and_(pc.less_equal(v('ymin'), N), pc.greater_equal(v('ymax'), S))))
    with cf.ThreadPoolExecutor(8) as ex: t = pa.concat_tables(ex.map(rows, [j for l in ex.map(groups, files) for j in l]), promote_options='default')
    os.makedirs(TMP, exist_ok=True); pq.write_table(t, out); return t.to_pylist()

# ── 고르는 규칙 ── 분류 값에는 잡음이 많아(쇼핑몰에 다이소, 백화점 안 매장) 이름으로 고른다
AREAS = 'https://raw.githubusercontent.com/seongilp/seoul-vibe/HEAD/public/areas.geojson'  # 서울시 주요 121장소 경계(서울 열린데이터광장)를 옮긴 것. 안팎을 가릴 때만 쓴다
KINDS = ['카페', '쇼핑몰', '영화관', '도서관', '전시·공연', '공원·자연', '번화가·시장', '놀이·체험']
BRANDS = [  # (분류, 보여 줄 이름, 찾는 말)
    *[(0, a, b) for a, b in [('스타벅스', r'스타벅스(커피)?(코리아)?|starbucks( coffee| reserve)?'), ('투썸플레이스', r'투썸( ?플레이스)?|(a )?twosome( place)?'), ('이디야커피', r'이디야( ?커피)?|ediya( coffee)?( lab)?'), ('메가MGC커피', r'메가( ?mgc)?( ?커피)|메가엠지씨( ?커피)?|mega( mgc)? ?coffee'),
      ('컴포즈커피', r'컴포즈( ?커피)?|compose coffee'), ('빽다방', r"빽다방( ?빵연구소)?|paik'?s? ?(coffee|dabang)"), ('할리스', r'할리스( ?커피)?|hollys( coffee)?'), ('커피빈', r'커피빈( ?코리아)?|(the )?coffee bean( ?& ?tea leaf)?'), ('폴바셋', r'폴 ?바셋|paul bassett'),
      ('파스쿠찌', r'(카페 ?)?파스쿠찌|(caffe )?pascucci'), ('엔제리너스', r'엔제리너스( ?커피)?|angel-?in-?us( coffee)?'), ('탐앤탐스', r'탐앤탐스( ?커피)?|tom ?n ?toms( coffee)?'), ('공차', r'공차|gong ?cha'), ('더벤티', r'더 ?벤티|the venti'), ('블루보틀', r'블루보틀( ?커피)?|blue bottle( coffee)?')]],
    *[(1, a, b) for a, b in [('이마트 트레이더스', r'(이마트 ?)?트레이더스( ?홀세일 ?클럽)?'), ('이마트', r'이마트|e-?mart'), ('홈플러스', r'홈플러스( ?스페셜)?|homeplus'), ('롯데마트', r'롯데마트( ?맥스)?|lotte ?mart'), ('코스트코', r'코스트코( ?홀세일)?|costco( wholesale)?'), ('롯데백화점', r'롯데백화점|lotte department store'),
      ('현대백화점', r'현대백화점|hyundai department store'), ('신세계백화점', r'신세계( ?백화점)?|shinsegae( department store)?'), ('갤러리아백화점', r'갤러리아( ?백화점)?'), ('AK플라자', r'ak ?(플라자|plaza|&)'), ('NC백화점', r'nc ?(백화점|department store)'), ('뉴코아아울렛', r'뉴코아( ?아울렛)?'), ('2001아울렛', r'2001 ?아울렛'), ('이케아', r'이케아|ikea'), ('스타필드', r'스타필드( ?시티)?|starfield( city)?')]],
    *[(2, a, b) for a, b in [('CGV', r'cgv|씨지브이'), ('롯데시네마', r'롯데시네마|lotte cinema'), ('메가박스', r'메가박스|megabox')]]]
BR = [(k, n, re.compile(rf'(?:{p})(?=$|[^a-z])', re.I)) for k, n, p in BRANDS]
SKIP = r'주차|화장실|정류장|입구|매표|사무|관리|협회|재단|물류|센터점포|attic|office|연수원|smoking|익스프레스|express|에브리데이|everyday|노브랜드|문화센터|주유|atm|약국|안경|미용|헤어|네일|학원|부동산|하이마트|토이저러스|푸드코트|식당가|고객|전시장$|인터내|이마트 ?24|e-?mart ?24|jaju|면세|인터넷|영업점|왁골프|골프|유플렉스|창고'
OTHER = [(3, r'도서관$', r'작은|독서실|대학|학교|초등|어린이집|렌탈|커피|만화', {'library'}), (4, r'(박물관|미술관|과학관|기념관|아트홀|문화회관|예술회관|아트센터|예술의전당|종합운동장|월드컵경기장|야구장|체육관)$', r'학교|대학|풋살|태권|유도|복싱|합기|배드민턴|스크린|연습장|주짓수|검도|탁구|휘트니스|무에타이|댄스|배움|연기|교회|주년|창립|아카데미|(?<!시민)(?<!구민)(?<!종합)(?<!실내)(?<!국민)(?<!장충)(?<!학생)(?<!생활)체육관$', None),
    (5, r'(공원|수목원|식물원|자연휴양림|유원지|생태원|호수|습지|둘레길)$', r'어린이공원|추모|묘|소공원|메모리얼|테크노|아파트|납골|주차', {'park', 'historic_site', 'geographic_entities', 'nature_outdoors', 'recreational_trail', 'garden', 'arts_and_entertainment', 'national_park', 'campground', 'lake', 'body_of_water', 'mountain', 'amusement_park', 'zoo'}),
    (6, r'(시장|상가|거리)$', r'(?<!지하)(?<!도)(?<!수입)(?<!전자)상가$|포차|식당|호프|맥주|집$|수산시장점|노래|아파트|주상|단지|빌딩|부동산|통닭|국수', {'farmers_market', 'market', 'shopping_mall', 'shopping', 'historic_site', 'food_and_beverage_store'}),
    (7, r'(아쿠아플라넷.*|아쿠아리움|워터파크|눈썰매장|썰매장|스키장|스파랜드|동물원|주렁주렁.*|쥬라리움.*|뽀로로파크.*|키자니아.*|챔피언.*|바운스.*|놀이공원|테마파크)$', r'용품|수족관|카페|챔피언스|선수촌|증권', None)]
norm = lambda s: re.sub(r'[\s·()\[\].,&\-_|/]', '', s.lower())
hangul = lambda s: bool(re.search('[가-힣]', s))

def pick(p):
    raw = re.sub(r'\s+', ' ', re.sub(r'[®™]', '', p['names']['primary'])).strip()
    if re.search(SKIP, raw, re.I): return None
    for k, name, rx in BR:
        m = rx.match(raw)
        if not m: continue
        rest = raw[m.end():].strip(' -–,()|')
        rest = re.sub(r'\s*[(|/].*$', '', rest); rest = re.sub(r"^(coffee|커피|korea|코리아|reserve|r)\b\s*", '', rest, flags=re.I).strip()
        if re.search('[a-z]', rest, re.I) and not hangul(rest): rest = ''
        # 지점 이름은 '…점'으로 끝나는 짧은 말만 믿는다. 백화점 안 다른 매장 이름이 붙은 것은 버린다
        b = re.match(r'^([가-힣A-Za-z0-9·]{1,14}(?: [가-힣A-Za-z0-9·]{1,12}){0,2}점|[가-힣A-Za-z0-9]{1,10} ?(?:DT|R|리저브))$', rest, re.I)
        if rest and not b:
            if k == 1 or len(rest) > 14: return None
            if k == 2 and hangul(rest) and ' ' not in rest: b = [rest]
            elif k == 0: b = None
            else: return None
        return k, name, (b if isinstance(b, list) else [b.group(0)])[0].strip() if b else ''
    ko = raw if hangul(raw) else ''
    ko = re.sub(r'\s*[(\[|/].*$', '', ko); ko = re.sub(r'\s+[A-Za-z][A-Za-z .\'&-]*$', '', ko).strip(' -,·')
    for k, want, no, cats in OTHER:
        if 3 <= len(ko) <= 20 and re.search(want, ko) and not re.search(no, ko) and (cats is None or p['basic_category'] in cats): return k, ko, None
    return None

def agrees(g):  # 주소에 적힌 구·시와 지도 위치가 다르면 위치를 믿을 수 없다
    m = re.search(r'(?:서울\S*|경기\S*|인천\S*|부산\S*|대구\S*|대전\S*|충\S+|강원\S*)\s+([가-힣]+[시군구])(?:\s+([가-힣]+구))?', g['ad'])
    here = f"{g['gu']} {g.get('dong', '')}"
    return not m or m.group(1) in here or (m.group(2) or '-') in here
def road(ad):  # '강남대로 390', 없으면 '역삼동 812-3'
    m = re.search(r'(?<![가-힣])((?!대로)[가-힣0-9·]+(?:로|길))\s*(\d+(?:-\d+)?)(?![\d가-힣])', ad) or re.search(r'([가-힣]+[0-9가]*(?:동|리))\s*(?:산)?(\d+(?:-\d+)?)', ad)
    if m: return f'{m[1]} {m[2]}'
    m = re.search(r'(\d+(?:-\d+)?)\s+([가-힣]+[0-9]*(?:동|리))$', ad)
    return f'{m[2]} {m[1]}' if m else ''

def km(a, b): return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 88.3)

def main():
    rel = sorted(re.findall(r'<Prefix>(release/\d[^<]*)', urllib.request.urlopen(f'{HOST}?list-type=2&prefix=release/&delimiter=/').read().decode()))[-1]
    places = fetch(rel, 'places', 'place', ['id', 'bbox', 'names', 'basic_category', 'confidence', 'addresses', 'operating_status', 'sources'])
    div = [d for d in fetch(rel, 'divisions', 'division_area', ['id', 'bbox', 'geometry', 'names', 'subtype', 'country', 'region', 'class']) if d['country'] == 'KR' and d['region'] in ('KR-11', 'KR-41') and d['class'] == 'land']
    got = []
    for p in places:
        c = p['confidence'] or 0; hit = c >= .5 and p['operating_status'] not in ('permanently_closed', 'temporarily_closed') and pick(p)
        if hit and (hit[0] == 0 or c >= .7): b = p['bbox']; got.append(dict(k=hit[0], n=hit[1], b=hit[2], at=((b['ymin'] + b['ymax']) / 2, (b['xmin'] + b['xmax']) / 2), c=c, ad=((p['addresses'] or [{}])[0] or {}).get('freeform') or '', src={s['dataset'] for s in p['sources']}))
    pts = shapely.points([g['at'][1] for g in got], [g['at'][0] for g in got])
    for level, key in (('county', 'gu'), ('locality', 'dong')):
        ds = [d for d in div if d['subtype'] == level]; tree = shapely.STRtree([shapely.from_wkb(d['geometry']) for d in ds])
        q, t = tree.query(pts, predicate='within')
        for i, j in zip(q, t): got[i][key] = ds[j]['names']['primary']; got[i]['r'] = ds[j]['region']
    got = [g for g in got if g.get('gu') and agrees(g)]
    # 같은 곳을 합친다: 이름이 같은 곳은 300m, 지점 이름이 없는 매장은 80m 안이면 하나로 본다
    got.sort(key=lambda g: (g['b'] == '', -len(g['src']), -g['c'])); keep = []; near = collections.defaultdict(list)
    for g in got:
        same = [h for h in near[(g['k'], g['n'])] if km(g['at'], h['at']) < (.5 if g['k'] in (1, 2) else 1 if g['b'] is None or norm(g['b'] or '') == norm(h['b'] or '') and g['b'] else .08) or g['k'] in (1, 2) and km(g['at'], h['at']) < 3 and road(g['ad']) and road(g['ad']) == road(h['ad'])]
        if not same: keep.append(g); near[(g['k'], g['n'])].append(g)
    return keep, places, rel

def write(keep, places, rel):
    data = lambda f: json.load(open(f'{ROOT}/public/data/{f}.json'))
    mine, areas = data('places')['places'], data('areas')
    # 이미 따로 정리해 둔 장소와 겹치면 뺀다
    known = [(norm(n), p.get('at') or areas.get(p.get('area'), [0, 0])[:2]) for p in mine for n in [p['name'], *p.get('aliases', [])]] + [(norm(a), v[:2]) for a, v in areas.items()]
    exact = {n for n, _ in known}
    def dup(g):
        n = norm(g['n'] + (g['b'] or '')); return n in exact or any(len(k) > 2 and (k in n or g['b'] is None and n in k) and km(g['at'], at) < 1 for k, at in known) and g['k'] != 0
    keep = [g for g in keep if g['b'] not in ('백화점', g['n']) and not dup(g) and not (g['b'] is None and re.fullmatch('(어린이|체육|근린|생태|수변|문화|소)?(공원|도서관|시장|거리|호수|박물관|미술관|체육관|아트홀)', g['n']))]
    # 가까운 역
    st = {}
    for p in fetch(rel, 'base', 'infrastructure', ['bbox', 'names', 'subtype', 'class']):
        n = re.sub(r'\s|\(.*', '', (p['names'] or {}).get('primary') or '')
        if p['class'] in ('railway_station', 'subway_station', 'railway_halt') and re.fullmatch('[가-힣0-9·.]{2,12}', n): st.setdefault(n if n.endswith('역') and n not in ('구역',) else n + '역', []).append(((p['bbox']['ymin'] + p['bbox']['ymax']) / 2, (p['bbox']['xmin'] + p['bbox']['xmax']) / 2))
    stations = [(n, at) for n, l in st.items() for at in l]
    # 서울시 구역의 안인지, 밖이면 경계까지 몇 m 인지(300m 까지만)
    kx, ky = 88.3e3, 111.2e3; m = lambda la, lo: shapely.Point(lo * kx, la * ky)
    zones = []
    for f in json.load(urllib.request.urlopen(AREAS))['features']:
        if f['properties']['nm'] in areas: zones.append((f['properties']['nm'], shapely.transform(shapely.geometry.shape(f['geometry']).buffer(0), lambda c: c * [kx, ky])))
    assert len(zones) > 110, len(zones)
    tree, zs = shapely.STRtree([z[1] for z in zones]), [z[1] for z in zones]
    gus, dongs, sts, ars = [], [], [], list(areas); idx = lambda l, v: l.index(v) if v in l else (l.append(v), len(l) - 1)[1]
    brands = list(dict.fromkeys(n for _, n, _ in BRANDS)); rows = []; used = set(exact)
    for g in sorted(keep, key=lambda g: (g['k'], g['n'], g['gu'], g.get('dong') or '', g['at'])):
        pt = m(*g['at']); z = min((zs[i].distance(pt), zs[i].area, i) for i in tree.query(pt.buffer(300))) if len(tree.query(pt.buffer(300))) else None
        near = min(((km(g['at'], at), n) for n, at in stations), default=(9, '')); near = near if near[0] <= .8 else None
        r = road(g['ad']); dong = g.get('dong') or ''; gu = g['gu']
        base = g['n'] if g['b'] is None else f"{g['n']} {g['b'] or r or dong or gu}"; name = base
        name = base = re.sub(r'(?i)\bdt|(?<=[가-힣])dt', 'DT', base)
        for extra in ([dong or gu, r, gu] if g['b'] is not None else [gu, dong, r]) + [str(i) for i in range(2, 99)]:
            if norm(name) not in used: break
            if extra.isdigit(): name = f'{base} {extra}'
            elif extra and extra not in base: name = f'{base} ({extra})'
        used.add(norm(name))
        rows.append([name, g['k'], brands.index(g['n']) if g['b'] is not None else -1, round(g['at'][0], 4), round(g['at'][1], 4), int(g['r'] == 'KR-41'), idx(gus, gu), idx(dongs, dong), r, idx(sts, near[1]) if near else -1, ars.index(zones[z[2]][0]) if z and z[0] <= 300 else -1, round(z[0] / 10) * 10 if z and z[0] <= 300 else 0])
    out = dict(source=rel.split('/')[1][:10], kinds=KINDS, brands=brands, gu=gus, dong=dongs, station=sts, areas=ars, rows=rows)
    json.dump(out, open(f'{ROOT}/public/data/more.json', 'w'), ensure_ascii=False, separators=(',', ':')); return out

if __name__ == '__main__':
    o = write(*main()); c = collections.Counter(('경기' if r[5] else '서울', KINDS[r[1]]) for r in o['rows'])
    print(len(o['rows']), '곳', dict(c)); print('구역 안', sum(r[10] >= 0 and r[11] == 0 for r in o['rows']), '구역 300m 안', sum(r[10] >= 0 and r[11] > 0 for r in o['rows']))
