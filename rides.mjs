// ThemeParks.wiki 공개 API(키 없음): 놀이기구별 운행 여부와 대기시간, 오늘 운영시간
const BASE = process.env.RIDES_BASE || 'https://api.themeparks.wiki/v1/entity';
export async function fetchRides(id, today) {
  const get = async op => {
    const r = await fetch(`${BASE}/${id}/${op}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`대기시간: HTTP ${r.status}`);
    return r.json();
  };
  const [live, plan] = await Promise.all([get('live'), get('schedule').catch(() => ({}))]);
  return packRides(live, plan, today);
}
export function packRides(live, plan, today) {
  const open = (plan.schedule || []).find(s => s.date === today && s.type === 'OPERATING');
  return {
    list: live.liveData.filter(x => x.entityType === 'ATTRACTION').map(x => [x.name, x.status, x.queue?.STANDBY?.waitTime ?? null]),
    hours: open ? [open.openingTime.slice(11, 16), open.closingTime.slice(11, 16)] : null
  };
}
