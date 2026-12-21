// 장 마감 기록: live-data 의 오늘 파일로 15:30 레이더·수급패턴·특징주·신고가·지수·수급을 계산해 history-data/history.json 에 쌓음
import { pushFiles, readJson } from "./lib.mjs";
import { scoreAll } from "./score.mjs";
import { simAll } from "./sim.mjs";
await import("../radar.js");
const RD = globalThis.Radar;
// 화면과 같은 자체 테마 분류(사람 표 > 기사 자동 분류)
{
  const fs = await import("node:fs"), vm = await import("node:vm"), ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../data/sectors.js", import.meta.url), "utf8"), ctx);
  const M = {}; for (const [t, l] of Object.entries(ctx.window.SECTORS)) for (const n of l) if (!M[n]) M[n] = t;
  const auto = await readJson("theme-data", "auto.json");
  RD.setOwn(M, auto?.names ? Object.fromEntries(Object.entries(auto.names).map(([n, v]) => [n, v[0]])) : null);
}
const ETF = /KODEX|TIGER|KBSTAR|RISE|ACE|SOL |HANARO|KOSEF|ARIRANG|PLUS|ETN|레버리지|인버스|선물|액티브/;
const lt = await readJson("live-data", "live/latest.json");
if (!lt) { console.log("live 데이터 없음"); process.exit(0); }
const [day, th] = await Promise.all([readJson("live-data", `live/${lt.date}.json`), readJson("live-data", "live/themes.json")]);
const T = th?.themes || {};
const R = RD.build(day, T, { t: "15:30" });
if (!R) { console.log(`${lt.date}: 15:30 이전 기록이 없음(수집 시작 ${day.snaps?.[0]?.t || "-"}) → 장 마감 기록 건너뜀. PC에서 run_backfill.bat 후 다시 실행`); process.exit(0); }
const snaps = day.snaps.filter((x) => x.t <= "15:35");
const last = snaps[snaps.length - 1];
const lastWith = (k) => [...snaps].reverse().find((x) => x[k] && Object.keys(x[k]).length)?.[k] || null;
// 특징주: 상한가 + 15%↑이면서 대금 300억↑ (ETF 제외)
const seen = new Set(), feats = [];
for (const r of [...(day.limits || []).map((x) => [x[0], x[1], x[2], null]), ...last.s, ...(last.up || [])]) {
  if (seen.has(r[0]) || ETF.test(r[1])) continue;
  if (r[2] >= 29.5 || (r[2] >= 15 && r[3] >= 300)) { seen.add(r[0]); feats.push([r[0], r[1], r[2], r[3] == null ? null : Math.round(r[3])]); }
}
const amtOf = new Map(last.s.concat(last.up || []).map((r) => [r[0], r[3]]));
for (const f of feats) if (f[3] == null && amtOf.has(f[0])) f[3] = Math.round(amtOf.get(f[0]));
feats.sort((a, b) => b[2] - a[2]);
const hist = (await readJson("history-data", "history.json")) || { days: {} };
const prevTop = hist.days[lt.date]?.top; // 오늘 앞서 기록한 탑다운(미국 선물 값 유지용)
hist.days[lt.date] = {
  t: R.t,
  themes: R.themes.slice(0, 6).map((g) => [g.name, Math.round(g.sum), g.stocks.slice(0, 6).map((s) => [s.code, s.name, s.rate, Math.round(s.amt)])]),
  patterns: Object.fromEntries(Object.entries(R.patterns).map(([k, v]) => [k, v.slice(0, 15).map((x) => [x.code, x.name, x.rate, Math.round(x.amt), ...(day.fi?.[x.code] ? [day.fi[x.code][2], day.fi[x.code][5]] : [])])])),
  pmIn: R.pmIn.slice(0, 10).map((s) => [s.code, s.name, s.rate, Math.round(s.aft)]),
  feats: feats.slice(0, 30),
  highs: (day.highs || []).slice(0, 40).map((h) => [h[0], h[1], h[2], amtOf.has(h[0]) ? Math.round(amtOf.get(h[0])) : null]),
  idx: lastWith("idx"),
  inv: lastWith("inv"),
  alerts: RD.alerts(day, T, "15:30").slice(-40),
};
// 종배 후보(15:20 기준) + 조건별 묶음 → 성적표에서 패턴과 함께 채점
{
  const ref = await readJson("ref-data", "ref.json");
  if (!ref) console.log("ref-data 없음 → 대금 배수·이격·5일 상승률 없이 계산");
  const J = RD.jongbae(day, T, { t: "15:20", ref: ref?.r });
  const q = (v, d = 1) => v == null ? null : +v.toFixed(d);
  if (J) {
    hist.days[lt.date].jbv = 2; // 2 = 2026-12 새 점수(코스닥·대금 배수·위치·과열), 1 = 이전 점수
    hist.days[lt.date].jb = Object.fromEntries(Object.entries(J.groups).map(([k, L]) => [k, L.map((x) => [x.code, x.name, x.rate, Math.round(x.amt), x.score, day.fi?.[x.code]?.[6] ?? null, day.fi?.[x.code]?.[7] ?? null,
      x.x ? { mk: x.x.mk, vr: q(x.x.vr), pos: q(x.x.pos, 2), wick: q(x.x.wick, 2), g20: q(x.x.gap20), r5: q(x.x.r5), old: x.old, sc: x.sc2 ?? x.score } : { t40: x.f || null }])]));
  }
}
// 탑다운 종배(시장 → 섹터 → 종목, 상위 3). 미국 선물은 처음 기록할 때(15:40 실행) 값을 고정해서 저녁 재실행에도 유지
{
  const fs = await import("node:fs"), vm = await import("node:vm"), load = (f, k) => { const c = { window: {} }; vm.runInNewContext(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"), c); return c.window[k] || []; };
  const kw = load("themekw.js", "THEME_KW").map(([re, th]) => [new RegExp(re), th]);
  const ev = [...load("events.js", "EVENTS"), ...((await readJson("event-data", "events.json"))?.items || [])];
  const old = prevTop;
  const mk = await readJson("market-data", "market.json"), ks = mk?.items?.find((x) => x.sym === "^KS11");
  let us = old?.mkt?.nq != null ? { nq: old.mkt.nq, es: old.mkt.es } : null;
  if (!us) { const it = mk?.night?.items || []; us = { nq: it.find((x) => x.sym === "NQ=F")?.chg ?? null, es: it.find((x) => x.sym === "ES=F")?.chg ?? null }; }
  const ref = await readJson("ref-data", "ref.json");
  const alerts = await readJson("alert-data", "alert.json");
  const T2 = RD.jongbaeTop(day, T, { t: "15:20", ref: ref?.r, us, kw, events: ev, kpts: ks?.pts, alerts });
  if (T2) {
    const q1 = (v) => v == null ? null : +(+v).toFixed(2);
    hist.days[lt.date].top = { v: 2, t: T2.t, bad: T2.bad, why: T2.why, m: T2.m, mkt: { k: q1(T2.mkt.k), q: q1(T2.mkt.q), kc: q1(T2.mkt.kc), ko: q1(T2.mkt.ko), f: T2.mkt.f, o: T2.mkt.o, nq: q1(T2.mkt.nq), es: q1(T2.mkt.es) }, themes: T2.themes.map((g) => [g.name, Math.round(g.sum), q1(g.avg)]),
      picks: T2.picks.map((x) => ({ code: x.code, name: x.name, rate: q1(x.rate), amt: Math.round(x.amt), price: x.price, score: x.score, rank: x.rank, grade: x.grade, th: x.th, inRank: x.inRank, hiGap: q1(x.hiGap), am: q1(x.am), both: x.both, it: x.it, bd: x.bd, ev: x.ev, al: x.al || null })) };
    (hist.days[lt.date].jb ||= {}).jbD = T2.picks.map((x) => [x.code, x.name, x.rate, Math.round(x.amt), x.score, day.fi?.[x.code]?.[6] ?? null, day.fi?.[x.code]?.[7] ?? null, { grade: x.grade, rank: x.rank }]);
  }
}
// 키움 수집 가격으로 일봉 근사(시가는 09:05 이전 첫 값, 고가·저가·종가는 15:35까지) → Yahoo에 없을 때 성적표 대체용
const pxOf = (dy) => {
  const m = {}, sn = (dy?.snaps || []).filter((x) => x.t <= "15:35");
  for (const x of sn) for (const r of x.s.concat(x.up || [])) {
    const p = r[4]; if (!p) continue;
    const o = m[r[0]] ||= [x.t <= "09:05" ? p : null, p, p, p];
    o[1] = Math.max(o[1], p); o[2] = Math.min(o[2], p); o[3] = p;
  }
  return m;
};
hist.days[lt.date].px = pxOf(day);
for (const D of Object.keys(hist.days)) if (!hist.days[D].px && D !== lt.date) {
  const dy = await readJson("live-data", `live/${D}.json`); if (!dy) continue;
  hist.days[D].px = pxOf(dy);
  for (const L of Object.values(hist.days[D].jb || {})) for (const x of L) if (x.length < 7) x.push(dy.fi?.[x[0]]?.[6] ?? null, dy.fi?.[x[0]]?.[7] ?? null);
}
// 수급 잔류(15:30 종가 기준, 상위 3): 최근 7거래일 종배 후보 중 오늘도 외인+기관 돈이 남은 종목. 지난 날짜도 없으면 채움
{
  const alerts = await readJson("alert-data", "alert.json");
  const one = (D, dy) => {
    const Z = RD.residue(dy, hist, D);
    if (!Z) return;
    const q = (v, d = 1) => v == null ? null : +(+v).toFixed(d);
    hist.days[D].res = { t: Z.t, n: Z.n, picks: Z.picks.map((x) => ({ al: RD.alertOf(alerts, x.code, D), code: x.code, name: x.name, rate: q(x.rate, 2), amt: Math.round(x.amt), price: x.price, hold: q(x.hold), fnet: q(x.fnet), onet: q(x.onet), pos: q(x.pos, 2), share: q(x.share), dates: x.dates })) };
    (hist.days[D].jb ||= {}).jbR = Z.picks.map((x) => [x.code, x.name, x.rate, Math.round(x.amt), q(x.share), x.fnet ?? null, x.onet ?? null, { hold: q(x.hold), dates: x.dates }]);
  };
  for (const D of Object.keys(hist.days).sort()) {
    if (D === lt.date || hist.days[D].res || D < "2026-12-17") continue;
    const dy = await readJson("live-data", `live/${D}.json`); if (dy) one(D, dy);
  }
  one(lt.date, day);
  console.log("수급 잔류:", (hist.days[lt.date].res?.picks || []).map((x) => x.name).join(", ") || "없음");
}
// 수급패턴 다음날 성적표(Yahoo 일봉). 실패해도 기록은 올림
let scores = (await readJson("history-data", "scores.json")) || null;
try { scores = await scoreAll(hist, scores); } catch (e) { console.log("성적표 실패:", e.message); }
try { if (scores) scores = await simAll(scores); } catch (e) { console.log("매도 시뮬 실패:", e.message); }
pushFiles("history-data", scores ? { "history.json": hist, "scores.json": scores } : { "history.json": hist });
