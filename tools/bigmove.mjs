// 다음날 급등주 역추적: 전 종목 Yahoo 일봉(약 3개월)으로 "다음날 급등한 종목의 전날 모습"을 조건별로 집계
// 급등 = 다음날 종가 +15%↑ (장중 고가 +10%↑도 따로). 조건마다 '그 조건인 종목 중 다음날 급등 비율'을 전체 평균과 비교(배수).
import { pushFiles, kstStr } from "./lib.mjs";

const UA = { headers: { "User-Agent": "Mozilla/5.0" } };
const day = (ts) => new Date((ts + 9 * 3600) * 1000).toISOString().slice(0, 10);
let html = "";
for (let i = 0; i < 4 && html.length < 10000; i++) {
  try { const r = await fetch("https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13", UA); html = new TextDecoder("euc-kr").decode(await r.arrayBuffer()); console.log("KRX 응답", r.status, html.length); } catch (e) { console.log("KRX 실패", e.message); }
  if (html.length < 10000) await new Promise((r) => setTimeout(r, 5000));
}
const L = [];
for (const tr of html.split(/<tr/i).slice(1)) {
  const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim());
  const code = td.find((x) => /^[0-9][0-9A-Z]{5}$/.test(x)), mk = td.find((x) => /유가|코스닥|코넥스/.test(x)) || "";
  if (code && !/코넥스/.test(mk) && !/스팩|리츠|ETN/.test(td[0])) L.push([td[0], code, /코스닥/.test(mk) ? "KQ" : "KS"]);
}
console.log("종목", L.length);
if (!L.length) { console.log(html.slice(0, 500)); process.exit(1); }
const S = [];
const q = [...L];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (q.length) {
    const [name, code, mk] = q.shift();
    for (const suf of [mk, mk === "KS" ? "KQ" : "KS"]) {
      try {
        const j = await (await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${code}.${suf}?range=4mo&interval=1d`, UA)).json();
        const res = j.chart?.result?.[0], Q = res?.indicators?.quote?.[0];
        if (!res?.timestamp?.length) continue;
        const B = res.timestamp.map((t, i) => [day(t), Q.open[i], Q.high[i], Q.low[i], Q.close[i], Q.volume[i]]).filter((b) => b[4] != null && b[1] != null && b[5] != null);
        if (B.length > 30) { S.push({ name, code, mk: suf, B }); break; }
      } catch { /* 다음 */ }
    }
  }
}));
console.log("일봉 받음", S.length);

// 표본: 종목×날짜(D) — D의 특징, D+1 결과
const rows = [];
for (const { name, code, mk, B } of S) {
  for (let i = 21; i < B.length - 1; i++) {
    const [d, o, h, l, c, v] = B[i], pc = B[i - 1][4], [, no, nh, , nc] = B[i + 1];
    if (!pc || !c || !v) continue;
    const rate = (c / pc - 1) * 100, nret = (nc / c - 1) * 100, nhi = (nh / c - 1) * 100;
    if (Math.abs(rate) > 31 || Math.abs(nret) > 31) continue; // 거래정지·액면변경 등
    const av = B.slice(i - 20, i).reduce((s, b) => s + b[5], 0) / 20, vr = av ? v / av : null;
    const hi20 = Math.max(...B.slice(i - 20, i).map((b) => b[2]));
    const amt = c * v / 1e8, pos = h > l ? (c - l) / (h - l) : 0.5;
    const ma20 = B.slice(i - 19, i + 1).reduce((s, b) => s + b[4], 0) / 20, ma5 = B.slice(i - 4, i + 1).reduce((s, b) => s + b[4], 0) / 5;
    let up = 0; for (let k = i; k > 0 && B[k][4] > B[k - 1][4]; k--) up++;
    const ma60 = i >= 59 ? B.slice(i - 59, i + 1).reduce((s, b) => s + b[4], 0) / 60 : null;
    const wick = h > l ? (h - Math.max(o, c)) / (h - l) : 0, gapUp = (o / pc - 1) * 100, intra = (c / o - 1) * 100;
    const r5 = i >= 5 ? (c / B[i - 5][4] - 1) * 100 : null;
    rows.push({ d, name, mk, rate, amt, vr, newHi: c >= hi20, pos, gap20: (c / ma20 - 1) * 100, ma: ma5 > ma20, arr: ma60 ? (ma5 > ma20 && ma20 > ma60 ? "up" : ma5 < ma20 && ma20 < ma60 ? "dn" : "mix") : null, up, wick, gapUp, intra, r5, nret, nhi, nopen: (no / c - 1) * 100 });
  }
}
const base = rows.filter((x) => x.nret >= 15).length / rows.length;
console.log("표본", rows.length, "· 다음날 종가 +15%↑", rows.filter((x) => x.nret >= 15).length, `(${(base * 100).toFixed(2)}%)`);
const G = [
  ["전날 등락률", [["−5% 이하", (x) => x.rate <= -5], ["−5~0%", (x) => x.rate > -5 && x.rate <= 0], ["0~5%", (x) => x.rate > 0 && x.rate < 5], ["5~10%", (x) => x.rate >= 5 && x.rate < 10], ["10~20%", (x) => x.rate >= 10 && x.rate < 20], ["20~29%", (x) => x.rate >= 20 && x.rate < 29.5], ["상한가", (x) => x.rate >= 29.5]]],
  ["전날 거래대금", [["50억 미만", (x) => x.amt < 50], ["50~300억", (x) => x.amt >= 50 && x.amt < 300], ["300~1,000억", (x) => x.amt >= 300 && x.amt < 1000], ["1,000억 이상", (x) => x.amt >= 1000]]],
  ["거래량(20일 평균 대비)", [["1배 미만", (x) => x.vr < 1], ["1~3배", (x) => x.vr >= 1 && x.vr < 3], ["3~10배", (x) => x.vr >= 3 && x.vr < 10], ["10배 이상", (x) => x.vr >= 10]]],
  ["종가 위치(당일 저가~고가)", [["저가 쪽 (하위 30%)", (x) => x.pos < 0.3], ["중간", (x) => x.pos >= 0.3 && x.pos < 0.8], ["고가 쪽 (상위 20%)", (x) => x.pos >= 0.8]]],
  ["20일 신고가", [["신고가 마감", (x) => x.newHi], ["아님", (x) => !x.newHi]]],
  ["연속 상승", [["0일", (x) => x.up === 0], ["1일", (x) => x.up === 1], ["2일", (x) => x.up === 2], ["3일 이상", (x) => x.up >= 3]]],
  ["시장", [["코스피", (x) => x.mk === "KS"], ["코스닥", (x) => x.mk === "KQ"]]],
];
const stat = (A) => { const n = A.length, k = A.filter((x) => x.nret >= 15).length, h = A.filter((x) => x.nhi >= 10).length, avg = n ? A.reduce((s, x) => s + x.nret, 0) / n : 0; return { n, k, p: n ? k / n * 100 : 0, lift: n ? k / n / base : 0, h: n ? h / n * 100 : 0, avg }; };
const out = { updated: kstStr(), n: rows.length, base: base * 100, from: rows.map((x) => x.d).sort()[0], groups: [] };
for (const [g, B] of G) {
  console.log("\n■", g);
  const gg = [];
  for (const [nm, f] of B) { const s = stat(rows.filter(f)); gg.push([nm, s]); console.log(`  ${nm.padEnd(16)} 표본 ${String(s.n).padStart(6)}  다음날+15% ${String(s.k).padStart(4)}건 ${s.p.toFixed(2)}% (평균의 ${s.lift.toFixed(1)}배)  장중+10% ${s.h.toFixed(1)}%  평균 ${s.avg.toFixed(2)}%`); }
  out.groups.push([g, gg]);
}
// 조합
const C = [
  ["전날 +10~29% · 거래량 3배↑ · 고가 마감", (x) => x.rate >= 10 && x.rate < 29.5 && x.vr >= 3 && x.pos >= 0.8],
  ["전날 상한가 · 거래량 3배↑", (x) => x.rate >= 29.5 && x.vr >= 3],
  ["전날 +5~20% · 20일 신고가 · 고가 마감 · 코스닥", (x) => x.rate >= 5 && x.rate < 20 && x.newHi && x.pos >= 0.8 && x.mk === "KQ"],
  ["전날 대금 1,000억↑ · +2%↑ (지금 종배 대상과 비슷)", (x) => x.amt >= 1000 && x.rate >= 2],
  ["전날 대금 100억↑ · +2%↑ · 고가 마감 (종배 근사)", (x) => x.amt >= 100 && x.rate >= 2 && x.pos >= 0.8],
];
console.log("\n■ 조합");
out.combos = C.map(([nm, f]) => { const s = stat(rows.filter(f)); console.log(`  ${nm.padEnd(40)} 표본 ${s.n}  +15% ${s.k}건 ${s.p.toFixed(2)}% (${s.lift.toFixed(1)}배) 장중+10% ${s.h.toFixed(1)}% 평균 ${s.avg.toFixed(2)}%`); return [nm, s]; });
// ── 종배 대상(+2~29.5%, 대금 30억↑, 상한가 제외) 안에서 조건별 다음날 성적 ──
{
  const U = rows.filter((x) => x.rate >= 2 && x.rate < 29.5 && x.amt >= 30);
  const st = (A) => { const n = A.length; if (!n) return null; const avg = A.reduce((s, x) => s + x.nret, 0) / n; return { n, avg: +avg.toFixed(2), win: +(A.filter((x) => x.nret > 0).length / n * 100).toFixed(1), h3: +(A.filter((x) => x.nhi >= 3).length / n * 100).toFixed(1), o: +(A.reduce((s, x) => s + x.nopen, 0) / n).toFixed(2), hi: +(A.reduce((s, x) => s + x.nhi, 0) / n).toFixed(2) }; };
  const all = st(U);
  console.log(`\n■■ 종배 대상 ${all.n}건: 다음날 평균 종가 ${all.avg}% · 종가 상승 ${all.win}% · 장중 +3% ${all.h3}% · 시가 ${all.o}% · 고가 ${all.hi}%`);
  const F = [
    ["등락률", [["2~5%", (x) => x.rate < 5], ["5~10%", (x) => x.rate >= 5 && x.rate < 10], ["10~20%", (x) => x.rate >= 10 && x.rate < 20], ["20~29.5%", (x) => x.rate >= 20]]],
    ["대금", [["30~100억", (x) => x.amt < 100], ["100~300억", (x) => x.amt >= 100 && x.amt < 300], ["300~1,000억", (x) => x.amt >= 300 && x.amt < 1000], ["1,000억↑", (x) => x.amt >= 1000]]],
    ["거래량 배수", [["~1.5배", (x) => x.vr < 1.5], ["1.5~3배", (x) => x.vr >= 1.5 && x.vr < 3], ["3~10배", (x) => x.vr >= 3 && x.vr < 10], ["10배↑", (x) => x.vr >= 10]]],
    ["종가 위치", [["저가 쪽", (x) => x.pos < 0.4], ["중간", (x) => x.pos >= 0.4 && x.pos < 0.8], ["고가 쪽(80%↑)", (x) => x.pos >= 0.8], ["고가 마감(97%↑)", (x) => x.pos >= 0.97]]],
    ["윗꼬리", [["거의 없음(<10%)", (x) => x.wick < 0.1], ["10~40%", (x) => x.wick >= 0.1 && x.wick < 0.4], ["40%↑", (x) => x.wick >= 0.4]]],
    ["시가 갭", [["갭하락", (x) => x.gapUp < 0], ["0~3%", (x) => x.gapUp >= 0 && x.gapUp < 3], ["3%↑ 갭상승", (x) => x.gapUp >= 3]]],
    ["시가→종가", [["음봉", (x) => x.intra < 0], ["양봉 0~5%", (x) => x.intra >= 0 && x.intra < 5], ["양봉 5%↑", (x) => x.intra >= 5]]],
    ["20일선 이격", [["0~5%", (x) => x.gap20 < 5], ["5~15%", (x) => x.gap20 >= 5 && x.gap20 < 15], ["15~30%", (x) => x.gap20 >= 15 && x.gap20 < 30], ["30%↑", (x) => x.gap20 >= 30]]],
    ["이평 배열", [["정배열", (x) => x.arr === "up"], ["혼조", (x) => x.arr === "mix"], ["역배열", (x) => x.arr === "dn"]]],
    ["20일 신고가", [["신고가", (x) => x.newHi], ["아님", (x) => !x.newHi]]],
    ["5일 상승률", [["0% 미만", (x) => x.r5 < 0], ["0~10%", (x) => x.r5 >= 0 && x.r5 < 10], ["10~30%", (x) => x.r5 >= 10 && x.r5 < 30], ["30%↑", (x) => x.r5 >= 30]]],
    ["연속 상승", [["1일", (x) => x.up <= 1], ["2일", (x) => x.up === 2], ["3일↑", (x) => x.up >= 3]]],
    ["시장", [["코스피", (x) => x.mk === "KS"], ["코스닥", (x) => x.mk === "KQ"]]],
  ];
  out.jb = { all, groups: F.map(([g, B]) => [g, B.map(([nm, f]) => [nm, st(U.filter(f))])]) };
  for (const [g, B] of out.jb.groups) { console.log(" ▶", g); for (const [nm, v] of B) if (v) console.log(`    ${nm.padEnd(14)} n=${String(v.n).padStart(5)} 평균 ${v.avg.toFixed(2).padStart(6)}% 승 ${v.win}% 장중+3% ${v.h3}% 시가 ${v.o}% 고가 ${v.hi}%`); }
  // 새 종배 점수(일봉으로 계산 가능한 부분) 백테스트
  const SC = (x) => (x.mk === "KQ" ? 2 : 0) + (x.vr >= 3 && x.vr < 10 ? 2 : 0) + (x.rate >= 5 && x.rate < 20 ? 1 : 0) + (x.pos < 0.8 ? 1 : 0) + (x.wick >= 0.4 ? 1 : 0)
    - (x.pos >= 0.97 ? 2 : 0) - (x.vr >= 10 ? 2 : 0) - (x.gap20 >= 30 || x.r5 >= 30 ? 2 : 0);
  out.jb.score = [];
  console.log(" ▶ 새 점수별");
  for (let k = -6; k <= 7; k++) { const v = st(U.filter((x) => SC(x) === k)); if (v) { out.jb.score.push([k, v]); console.log(`    ${String(k).padStart(2)}점 n=${String(v.n).padStart(5)} 평균 ${v.avg.toFixed(2).padStart(6)}% 승 ${v.win}% 장중+3% ${v.h3}% 시가 ${v.o}% 고가 ${v.hi}%`); } }
  for (const t of [3, 4, 5, 6]) { const v = st(U.filter((x) => SC(x) >= t)); console.log(`    ${t}점 이상 n=${v.n} 평균 ${v.avg}% 승 ${v.win}% 장중+3% ${v.h3}% 시가 ${v.o}% 고가 ${v.hi}%`); }
  // 기간 앞/뒤 절반 따로(우연 확인)
  const ds = [...new Set(U.map((x) => x.d))].sort(), mid = ds[Math.floor(ds.length / 2)];
  for (const [nm, f] of [["앞 절반", (x) => x.d < mid], ["뒤 절반", (x) => x.d >= mid]]) { const a = st(U.filter(f)), b = st(U.filter((x) => f(x) && SC(x) >= 5)); console.log(`    ${nm}: 전체 평균 ${a.avg}% 장중+3% ${a.h3}% | 5점↑ n=${b.n} 평균 ${b.avg}% 장중+3% ${b.h3}%`); }
  // 날짜별로 시장 영향 빼기: 그날 대상 평균 대비 초과
  const byD = new Map(); for (const x of U) (byD.get(x.d) || byD.set(x.d, []).get(x.d)).push(x);
  const dm = new Map([...byD].map(([d, A]) => [d, A.reduce((s, x) => s + x.nret, 0) / A.length]));
  out.jb.days = byD.size;
  console.log(" 날짜 수", byD.size, "· 날짜별 대상 평균의 표준편차", Math.sqrt([...dm.values()].reduce((s, v) => s + (v - all.avg) ** 2, 0) / dm.size).toFixed(2));
}
// 다음날 +15% 종목들의 전날 모습 요약
const W = rows.filter((x) => x.nret >= 15);
const q3 = (a) => { if (!a.length) return []; a = a.slice().sort((x, y) => x - y); return [a[Math.floor(a.length * .25)], a[Math.floor(a.length * .5)], a[Math.floor(a.length * .75)]].map((v) => +v.toFixed(1)); };
out.winners = { n: W.length, rate: q3(W.map((x) => x.rate)), amt: q3(W.map((x) => x.amt)), vr: q3(W.map((x) => x.vr || 0)), kq: W.filter((x) => x.mk === "KQ").length, amt100: W.filter((x) => x.amt >= 100 && x.rate >= 2).length };
console.log("\n■ 다음날 +15% 종목의 전날(25%·중앙·75%)", JSON.stringify(out.winners));
console.log("최근 사례:", W.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 25).map((x) => `${x.d} ${x.name}(전날 ${x.rate.toFixed(1)}%, ${Math.round(x.amt)}억, 거래량 ${x.vr?.toFixed(1)}배 → ${x.nret.toFixed(1)}%)`).join(" | "));
pushFiles("bigmove-data", { "bigmove.json": out });
