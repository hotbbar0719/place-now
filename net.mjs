// 서버 한 곳이 멈춰도 전체 갱신이 막히지 않게 한다: 열다섯 번 잇달아 연결되지 않으면 5분 동안 그 서버를 부르지 않는다.
const lost = new Map();
export async function get(url, headers = {}, wait = 12000) {
  const { host } = new URL(url), l = lost.get(host);
  if (l?.row >= 15 && Date.now() - l.at < 5 * 60e3) throw new Error('서버가 답하지 않아 잠시 쉽니다');
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(wait) }), text = await r.text();
    lost.delete(host);
    return { ok: r.ok, status: r.status, text };
  } catch (e) { lost.set(host, { row: (lost.get(host)?.row || 0) + 1, at: Date.now() }); throw e; }
}
