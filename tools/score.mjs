// 수급패턴 다음날 성적표: history.json 의 날짜별 패턴 종목을 Yahoo 일봉으로 채점
// days[D][k] = [[코드, 이름, D종가, 다음날 시가, 고가, 저가, 종가, 다음날 날짜]]
import { kstNow, kstStr } from "./lib.mjs";

const day = (ts) => new Date((ts + 9 * 3600) * 1000).toISOString().slice(0, 10);
async function candles(code, sym) {
  for (const suf of sym[code] ? [sym[code]] : ["KS", "KQ"]) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${code}.${suf}?range=6mo&interval=1d`, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) continue;
      const res = (await r.json()).chart?.result?.[0], q = res?.indicators?.quote?.[0];
      if (!res?.timestamp?.length || !q) continue;
      const m = new Map();
      res.timestamp.forEach((t, i) => { if (q.close[i] != null) m.set(day(t), [q.open[i], q.high[i], q.low[i], q.close[i], q.volume?.[i] ?? null]); });
      if (m.size) { sym[code] = suf; return m; }
    } catch { /* 다음 시장으로 */ }
  }
  return null;
}

const KEYS_JB = ["jbT", "jbD", "jbR", "jb", "jbB", "jbN", "jbL", "jbO"]; // 대금 상위40 4점 · 탑다운 상위3 · 수급 잔류 상위3 · 종배 후보 · 외인기관 동반 · 고가 근처(이전) · 테마 대장 · 이전 방식 점수
// 종배 묶음 읽기: 새 점수(v2) 이전 날짜의 jb 는 이전 방식 점수였으므로 jbO 로 봄
export const jbRows = (d, k) => d.v === 2 ? d[k] || [] : k === "jb" ? [] : k === "jbO" ? (d.jbO?.length ? d.jbO : d.jb || []) : d[k] || [];
export async function scoreAll(hist, prev) {
  const out = prev && prev.days ? prev : { days: {} };
  out.sym ||= {};
  const now = kstNow(), today = now.toISOString().slice(0, 10), settled = (d) => d < today || now.getUTCHours() >= 18;
  const want = [];
  for (const [D, d] of Object.entries(hist.days || {}).sort()) {
    // 이미 확정된 날이라도 나중에 생긴 묶음(예: 수급 잔류 jbR)이 있으면 다시 채점
    if ((out.days[D]?.final && KEYS_JB.every((k) => !d.jb?.[k]?.length || out.days[D][k]?.length)) || !d.patterns) continue;
    for (const k of ["1", "2", "3", "4"]) for (const x of d.patterns[k] || []) if (Array.isArray(x)) want.push([D, k, x[0], x[1]]);
    for (const k of KEYS_JB) for (const x of d.jb?.[k] || []) want.push([D, k, x[0], x[1]]);
  }
  const cache = new Map();
  for (const code of new Set(want.map((w) => w[2]))) { cache.set(code, await candles(code, out.sym)); await new Promise((r) => setTimeout(r, 150)); }
  const touched = new Set(want.map((w) => w[0]));
  for (const D of touched) out.days[D] = { final: true, v: hist.days[D].jbv || 1, 1: [], 2: [], 3: [], 4: [], ...Object.fromEntries(KEYS_JB.map((k) => [k, []])) };
  for (const [D, k, code, name] of want) {
    const m = cache.get(code), row = [code, name, null, null, null, null, null, null];
    if (m) {
      row[2] = m.get(D)?.[3] ?? null;
      const nx = [...m.keys()].sort().find((x) => x > D);
      if (nx) { const c = m.get(nx); row[3] = c[0]; row[4] = c[1]; row[5] = c[2]; row[6] = c[3]; row[7] = nx; }
    }
    // Yahoo에 없는 날·종목은 키움 수집 가격(history px)으로 채움
    if (row[2] == null) row[2] = hist.days[D]?.px?.[code]?.[3] ?? null;
    if (!row[7]) {
      const nx = Object.keys(hist.days).sort().find((x) => x > D), c = nx && hist.days[nx].px?.[code];
      if (c) { row[3] = c[0]; row[4] = c[1]; row[5] = c[2]; row[6] = c[3]; row[7] = nx; }
    }
    if (!row[7] || !settled(row[7]) || row[2] == null) out.days[D].final = false;
    out.days[D][k].push(row);
  }
  // 종배 후보 조건 기록(승률 분석용): 이평 배열·거래량 배수(Yahoo 일봉) + 외인·기관 순매수·대금·등락률(수집기)
  out.feat ||= {};
  for (const D of touched) {
    const F = out.feat[D] ||= {};
    for (const k of KEYS_JB) for (const x of hist.days[D].jb?.[k] || []) {
      const sv = hist.days[D].jbv || 1, e = x[7] || {};
      const f = F[x[0]] ||= { rate: x[2], amt: x[3], f: x[5] ?? null, o: x[6] ?? null, sv };
      if (e.sc != null) f.sc ??= e.sc; else if (k === "jbO") f.old ??= x[4]; else if (k === "jbT") f.t40 ??= x[4]; else if (k === "jbD") f.top ??= x[4]; else if (k === "jbR") f.res ??= x[4]; else f.sc ??= x[4] ?? null;
      if (e.old != null) f.old ??= e.old;
      if (sv === 1 && f.old == null) f.old = f.sc;
      for (const key of ["vr", "pos", "wick", "g20", "r5"]) if (e[key] != null && f[key] == null) f[key] = e[key];
      if (e.mk) f.mk ||= e.mk;
      const m = cache.get(x[0]);
      if (m && f.ar == null) {
        const ks = [...m.keys()].sort().filter((d) => d <= D);
        if (ks[ks.length - 1] === D) {
          const C = ks.map((d) => m.get(d)[3]), V = ks.map((d) => m.get(d)[4]);
          const ma = (n) => C.length >= n ? C.slice(-n).reduce((a, b) => a + b, 0) / n : null;
          const [a5, a20, a60] = [ma(5), ma(20), ma(60)];
          if (a5 && a20 && a60) f.ar = a5 > a20 && a20 > a60 ? "up" : a5 < a20 && a20 < a60 ? "dn" : "mix";
          if (a20) f.ab20 = C[C.length - 1] >= a20;
          const [o, h, l, c] = m.get(D);
          if (f.pos == null && h > l) { f.pos = +((c - l) / (h - l)).toFixed(2); f.wick = +((h - Math.max(o, c)) / (h - l)).toFixed(2); }
          if (f.r5 == null && C.length >= 6) f.r5 = +((C[C.length - 1] / C[C.length - 6] - 1) * 100).toFixed(1);
          if (f.g20 == null && a20) f.g20 = +((C[C.length - 1] / a20 - 1) * 100).toFixed(1);
          f.mk ||= out.sym[x[0]] || null;
          const pv = V.slice(-21, -1).filter((v) => v);
          if (pv.length >= 10 && V[V.length - 1] && f.vr == null) f.vr = +(V[V.length - 1] / (pv.reduce((a, b) => a + b, 0) / pv.length)).toFixed(2);
        }
      }
    }
  }
  out.updated = kstStr();
  console.log("성적표:", touched.size, "일,", want.length, "건");
  return out;
}

if (process.argv.includes("--test")) {
  const r = await scoreAll({ days: { "2026-12-01": { patterns: { 1: [["005930", "삼성전자"], ["247540", "에코프로비엠"]], 4: [["000660", "SK하이닉스"]] } } } }, null);
  console.log(JSON.stringify(r));
}
