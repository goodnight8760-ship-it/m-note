// 종배 점수용 기준값(매일 아침 1번): 전 종목 Yahoo 일봉 → ref-data/ref.json
// r[code] = [시장 KS/KQ, 20일 평균 거래대금(억), 최근 19일 종가 합, 5거래일 전 종가, 1·2·3거래일 전 종가, 시가총액(억, 네이버·없으면 null)]
// 장중엔 오늘 값과 합쳐서: 대금 배수 = 오늘 대금 / 20일 평균, 20일선 = (19일 합 + 현재가)/20, 5일 상승률 = 현재가 / 5일 전 종가
import { pushFiles, readJson, kstNow, kstStr } from "./lib.mjs";

const UA = { headers: { "User-Agent": "Mozilla/5.0" } };
const day = (ts) => new Date((ts + 9 * 3600) * 1000).toISOString().slice(0, 10);
const today = kstNow().toISOString().slice(0, 10);
let html = "";
for (let i = 0; i < 4 && html.length < 10000; i++) {
  try { const r = await fetch("https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13", UA); html = new TextDecoder("euc-kr").decode(await r.arrayBuffer()); } catch (e) { console.log("KRX 실패", e.message); }
  if (html.length < 10000) await new Promise((r) => setTimeout(r, 5000));
}
const L = [];
for (const tr of html.split(/<tr/i).slice(1)) {
  const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1].replace(/<[^>]+>/g, "").trim());
  const code = td.find((x) => /^[0-9][0-9A-Z]{5}$/.test(x)), mk = td.find((x) => /유가|코스닥|코넥스/.test(x)) || "";
  if (code && !/코넥스/.test(mk)) L.push([code, /코스닥/.test(mk) ? "KQ" : "KS"]);
}
console.log("종목", L.length);
if (!L.length) { // KRX가 빈 응답일 때(아침에 종종) → 지난번 기준값의 종목 목록으로
  const prev = await readJson("ref-data", "ref.json");
  if (prev?.date === today) { console.log("오늘 기준값 이미 있음"); process.exit(0); }
  for (const [c, v] of Object.entries(prev?.r || {})) L.push([c, v[0]]);
  console.log("KRX 실패 → 지난 목록", L.length);
}
if (!L.length) process.exit(1);
const out = {}, q = [...L];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (q.length) {
    const [code, mk] = q.shift();
    for (const suf of [mk, mk === "KS" ? "KQ" : "KS"]) {
      try {
        const j = await (await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${code}.${suf}?range=3mo&interval=1d`, UA)).json();
        const res = j.chart?.result?.[0], Q = res?.indicators?.quote?.[0];
        if (!res?.timestamp?.length) continue;
        const B = res.timestamp.map((t, i) => [day(t), Q.close[i], Q.volume[i]]).filter((b) => b[1] != null && b[2] != null && b[0] < today);
        if (B.length < 21) break;
        const a20 = B.slice(-20).reduce((s, b) => s + b[1] * b[2], 0) / 20 / 1e8, s19 = B.slice(-19).reduce((s, b) => s + b[1], 0);
        out[code] = [mk, +a20.toFixed(1), Math.round(s19), B[B.length - 5][1], B[B.length - 1][1], B[B.length - 2][1], B[B.length - 3][1]];
        break;
      } catch { /* 다음 시장 */ }
    }
  }
}));
console.log("기준값", Object.keys(out).length);
if (Object.keys(out).length < 1000) process.exit(1);
// 시가총액(억): 비중 판단(대형주)용. 네이버 모바일 시총 목록, 실패하면 비워 둠
const cap = {};
for (const mk of ["KOSPI", "KOSDAQ"]) {
  for (let p = 1; p <= 40; p++) {
    try {
      const j = await (await fetch(`https://m.stock.naver.com/api/stocks/marketValue/${mk}?page=${p}&pageSize=100`, UA)).json();
      for (const x of j.stocks || []) { const v = +String(x.marketValue || "").replace(/,/g, ""); if (v) cap[x.itemCode] = v; }
      if (!j.stocks?.length || p * 100 >= j.totalCount) break;
    } catch (e) { console.log("시총 실패", mk, p, e.message); break; }
  }
}
console.log("시총", Object.keys(cap).length);
for (const [c, v] of Object.entries(out)) { while (v.length < 7) v.push(null); v[7] = cap[c] ?? null; }
pushFiles("ref-data", { "ref.json": { date: today, updated: kstStr(), r: out } });
