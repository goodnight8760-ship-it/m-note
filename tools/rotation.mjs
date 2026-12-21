// 일별 테마 순환: 자체 테마표(sectors.js + 기사 자동 분류) 종목을 Yahoo 일봉으로 날짜별 집계
// → rotation-data/rotation.json  days[D] = { idx:{k:[종가,등락],q:[..]}, th:[[테마, 대금억, 가중등락, 상승수, 종목수, [[코드,이름,등락,대금억]...]]] }
// 12월 1일부터 쌓고, 매일 장 마감 뒤(daily.yml) 다시 계산
import fs from "node:fs";
import vm from "node:vm";
import { pushFiles, readJson, kstStr } from "./lib.mjs";

const FROM = "2026-12-01";
const UA = { headers: { "User-Agent": "Mozilla/5.0" } };
const day = (ts) => new Date((ts + 9 * 3600) * 1000).toISOString().slice(0, 10);

// 1) 테마표: 종목명 → 테마
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL("../data/sectors.js", import.meta.url), "utf8"), ctx);
const TH = {};
for (const [t, l] of Object.entries(ctx.window.SECTORS)) for (const n of l) TH[n] ||= t;
const auto = await readJson("theme-data", "auto.json");
for (const [n, v] of Object.entries(auto?.names || {})) TH[n] ||= v[0];

// 2) 종목명 → [코드, KS|KQ]: KRX 상장사 목록 + 수집기 기록(우선주 등 보충)
const CODE = {};
try {
  const r = await fetch("https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13", UA);
  const html = new TextDecoder("euc-kr").decode(await r.arrayBuffer());
  for (const tr of html.split(/<tr/i).slice(1)) {
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").trim());
    const code = td.find((x) => /^[0-9][0-9A-Z]{5}$/.test(x)), mk = td.find((x) => /유가|코스닥|코넥스/.test(x));
    if (code && td[0] && !/코넥스/.test(mk || "")) CODE[td[0]] = [code, /코스닥/.test(mk || "") ? "KQ" : mk ? "KS" : null];
  }
  console.log("KRX 목록:", Object.keys(CODE).length);
} catch (e) { console.log("KRX 목록 실패:", e.message); }
const prev = (await readJson("rotation-data", "rotation.json")) || { days: {} };
const lt = await readJson("live-data", "live/latest.json");
for (const D of [lt?.date].filter(Boolean)) {
  const dy = await readJson("live-data", `live/${D}.json`);
  for (const x of dy?.snaps || []) for (const r of x.s.concat(x.up || [])) if (!CODE[r[1]]) CODE[r[1]] = [r[0], null];
}
for (const [n, v] of Object.entries(prev.codes || {})) if (!CODE[n]) CODE[n] = v;
// 키움 약칭·영문 표기와 KRX 정식명이 다른 종목(코드로 직접 연결)
const ALIAS = { 금호석유: "011780", 계룡건설: "013580", 한국석유: "004090", 삼화전자: "011230", 현대엘리베이: "017800", "KT&G": "033780", KCC: "002380", SK바이오팜: "326030" };
for (const [n, c] of Object.entries(ALIAS)) if (!CODE[n]) CODE[n] = [c, null];

if (process.argv.includes("--names")) {
  const BYC = Object.fromEntries(Object.entries(CODE).map(([n, v]) => [v[0], n]));
  for (const c of (process.env.CODES || "").split(",").filter(Boolean)) console.log("CODE", c, "→", BYC[c] || "(KRX 목록에 없음)");
  const norm = (x) => x.replace(/[\s()㈜·.-]/g, "").toUpperCase(), K = Object.keys(CODE);
  for (const n of Object.keys(TH).filter((n) => !CODE[n])) {
    const a = norm(n), c = K.filter((k) => { const b = norm(k); return b.includes(a) || a.includes(b) && b.length >= 2 || b.slice(0, 3) === a.slice(0, 3); }).slice(0, 8);
    console.log("MISS", n, "|", TH[n], "|", c.map((k) => `${k}(${CODE[k][0]})`).join(", "));
  }
  process.exit(0);
}
// 3) Yahoo 일봉
const want = Object.keys(TH).filter((n) => CODE[n]);
console.log("테마 종목", Object.keys(TH).length, "· 코드 찾음", want.length, "· 못 찾음", Object.keys(TH).filter((n) => !CODE[n]).slice(0, 30).join(","));
async function candles(code, mk) {
  for (const suf of mk ? [mk, mk === "KS" ? "KQ" : "KS"] : ["KS", "KQ"]) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${code}.${suf}?range=2mo&interval=1d`, UA);
      if (!r.ok) continue;
      const res = (await r.json()).chart?.result?.[0], q = res?.indicators?.quote?.[0];
      if (!res?.timestamp?.length || !q) continue;
      const m = [];
      res.timestamp.forEach((t, i) => { if (q.close[i] != null) m.push([day(t), q.close[i], q.volume[i] || 0]); });
      if (m.length) return { m, suf };
    } catch { /* 다음 */ }
  }
  return null;
}
const data = {};
const queue = [...want];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const n = queue.shift(), [code, mk] = CODE[n], c = await candles(code, mk);
    if (c) { data[n] = c.m; CODE[n] = [code, c.suf]; }
    await new Promise((r) => setTimeout(r, 80));
  }
}));
console.log("일봉 받음", Object.keys(data).length);
async function index(sym) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=2mo&interval=1d`, UA);
  const res = (await r.json()).chart?.result?.[0], q = res?.indicators?.quote?.[0], m = [];
  res?.timestamp?.forEach((t, i) => { if (q.close[i] != null) m.push([day(t), q.close[i]]); });
  return m;
}
const IX = { k: await index("^KS11").catch(() => []), q: await index("^KQ11").catch(() => []) };

// 4) 날짜별 테마 집계(전일 종가 대비)
const dates = [...new Set(Object.values(data).flatMap((m) => m.map((x) => x[0])))].filter((d) => d >= FROM).sort();
const days = {};
for (const D of dates) {
  const T = {};
  for (const [n, m] of Object.entries(data)) {
    const i = m.findIndex((x) => x[0] === D);
    if (i < 1) continue;
    const rate = (m[i][1] / m[i - 1][1] - 1) * 100, amt = m[i][1] * m[i][2] / 1e8;
    if (!isFinite(rate) || Math.abs(rate) > 31) continue; // 거래정지·액면변경 등 이상치 제외
    (T[TH[n]] ||= []).push([CODE[n][0], n, +rate.toFixed(2), Math.round(amt)]);
  }
  const th = Object.entries(T).map(([t, L]) => {
    const a = L.reduce((s, x) => s + x[3], 0);
    const w = a ? L.reduce((s, x) => s + x[2] * x[3], 0) / a : 0;
    const top = L.filter((x) => x[3] >= 20).sort((x, y) => y[2] - x[2]).slice(0, 6);
    return [t, Math.round(a), +w.toFixed(2), L.filter((x) => x[2] > 0).length, L.length, top];
  }).filter((x) => x[4] >= 2).sort((x, y) => y[1] - x[1]);
  const ix = (L) => { const i = L.findIndex((x) => x[0] === D); return i >= 1 ? [Math.round(L[i][1] * 100) / 100, +((L[i][1] / L[i - 1][1] - 1) * 100).toFixed(2)] : null; };
  days[D] = { idx: { k: ix(IX.k), q: ix(IX.q) }, th };
}
const out = { days: { ...prev.days, ...days }, codes: Object.fromEntries(Object.entries(CODE).filter(([n]) => TH[n])), updated: kstStr() };
console.log("날짜", dates.join(","));
if (process.argv.includes("--dry")) { fs.writeFileSync("rotation.json", JSON.stringify(out)); process.exit(0); }
pushFiles("rotation-data", { "rotation.json": out });
