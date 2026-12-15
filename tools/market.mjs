// 시장 지표(Yahoo 지연 시세 등) → market-data/market.json
//  items: 상단 띠·시장 지표 카드(당일 5분 흐름 포함)
//  filter: 주요 지수 20일선 대비 %
//  macro: 위험 지표(공포탐욕·VIX·하이일드 스프레드 등)
//  us: 전일 미국장 강한 섹터(ETF)·특징 종목(+7%↑, 거래대금순) — 6시간에 한 번만 새로 계산
import { pushFiles, readJson, kstStr } from "./lib.mjs";

const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function chart(sym, range, interval) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`, { headers: UA });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const res = (await r.json()).chart?.result?.[0];
  if (!res) throw new Error("빈 응답");
  return res;
}
const closes = (res) => (res.indicators?.quote?.[0]?.close || []).map((v, i) => [res.timestamp?.[i], v]).filter((x) => x[1] != null);

const LIST = [["코스피", "^KS11"], ["코스닥", "^KQ11"], ["나스닥선물", "NQ=F"], ["S&P선물", "ES=F"], ["달러/원", "KRW=X"], ["미10년물", "^TNX"], ["WTI", "CL=F"], ["금", "GC=F"], ["비트코인", "BTC-USD"]];
const items = [];
for (const [name, sym] of LIST) {
  try {
    const res = await chart(sym, "2d", "5m"), m = res.meta;
    const prev = m.chartPreviousClose ?? m.previousClose, price = m.regularMarketPrice;
    const lastT = res.timestamp?.[res.timestamp.length - 1] || 0;
    const pts = closes(res).filter(([t]) => t >= lastT - 18 * 3600).map(([t, v]) => [Math.round(t / 60), +v.toFixed(4)]);
    items.push({ name, sym, price, prev, chg: prev ? (price / prev - 1) * 100 : 0, pts: pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1) });
  } catch (e) { console.log("실패", sym, e.message); }
}

// 20일선 대비
const filter = [];
for (const [name, sym] of [["코스피", "^KS11"], ["코스닥", "^KQ11"], ["나스닥", "^IXIC"], ["S&P500", "^GSPC"]]) {
  try {
    const c = closes(await chart(sym, "3mo", "1d")).map((x) => x[1]);
    if (c.length < 21) continue;
    const ma = c.slice(-20).reduce((a, b) => a + b, 0) / 20, last = c[c.length - 1];
    filter.push({ name, last, ma20: ma, gap: (last / ma - 1) * 100 });
  } catch (e) { console.log("20일선 실패", sym, e.message); }
}

// 위험 지표
const macro = [];
async function yq(name, sym, unit = "") {
  try {
    const res = await chart(sym, "5d", "1d"), c = closes(res).map((x) => x[1]), m = res.meta;
    const last = m.regularMarketPrice ?? c[c.length - 1], prev = c.length > 1 ? c[c.length - 2] : m.chartPreviousClose;
    macro.push({ name, value: last, chg: prev ? (last / prev - 1) * 100 : null, unit });
  } catch (e) { console.log("지표 실패", sym, e.message); }
}
try {
  const r = await fetch("https://production.dataviz.cnn.io/index/fearandgreed/graphdata", { headers: { ...UA, Accept: "application/json", Referer: "https://edition.cnn.com/" } });
  const j = await r.json(), fg = j.fear_and_greed;
  if (fg?.score != null) macro.push({ name: "공포탐욕지수", value: Math.round(fg.score), prev: fg.previous_close != null ? Math.round(fg.previous_close) : null, rating: fg.rating, unit: "점" });
} catch (e) { console.log("공포탐욕 실패", e.message); }
await yq("VIX 변동성", "^VIX");
try {
  let t = "";
  for (let i = 0; i < 3 && !t; i++) { try { t = await (await fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=BAMLH0A0HYM2", { headers: UA, signal: AbortSignal.timeout(20000) })).text(); } catch { await sleep(2000); } }
  const rows = t.trim().split("\n").slice(1).map((l) => l.split(",")).filter((x) => x[1] && x[1] !== ".");
  const [d, v] = rows[rows.length - 1], p = rows[rows.length - 2]?.[1];
  macro.push({ name: "하이일드 스프레드", value: +v, diff: p ? Math.round((+v - +p) * 100) : null, date: d.slice(5).replace("-", "."), unit: "%" });
} catch (e) { console.log("하이일드 실패", e.message); }
await yq("미국 10년물", "^TNX", "%");
await yq("달러인덱스", "DX-Y.NYB");
await yq("달러/원", "KRW=X", "원");
await yq("엔/원(100엔)", "JPYKRW=X");
await yq("WTI 유가", "CL=F", "$");
await yq("금", "GC=F", "$");
await yq("구리", "HG=F", "$");
await yq("비트코인", "BTC-USD", "$");
await yq("필라델피아 반도체", "^SOX");

// 전일 미국장
const prevFile = await readJson("market-data", "market.json");
let us = prevFile?.us || null;
const SECT = [["반도체", "SMH"], ["소프트웨어", "IGV"], ["인터넷", "FDN"], ["비트코인", "IBIT"], ["항공", "JETS"], ["에너지", "XLE"], ["금융", "XLF"], ["헬스케어", "XLV"], ["바이오", "XBI"], ["방산", "ITA"], ["원자력·우라늄", "URA"], ["태양광", "TAN"], ["리튬·배터리", "LIT"], ["로봇·AI", "BOTZ"], ["금광", "GDX"], ["유틸리티", "XLU"], ["산업재", "XLI"], ["소비재", "XLY"], ["필수소비재", "XLP"], ["부동산", "XLRE"], ["통신", "XLC"], ["소재", "XLB"], ["중국", "FXI"], ["양자컴퓨터", "QTUM"], ["사이버보안", "CIBR"], ["클라우드", "SKYY"], ["우주항공", "UFO"]];
const STK = {
  반도체: "NVDA AMD AVGO MU INTC QCOM TXN AMAT LRCX KLAC MRVL ARM TSM ASML SMCI ON MCHP NXPI WDC STX COHR CRDO ALAB",
  소프트웨어: "MSFT ORCL CRM ADBE NOW PLTR SNOW DDOG MDB NET CRWD PANW ZS FTNT SNPS CDNS INTU WDAY TEAM SHOP APP MSTR NBIS CRWV",
  인터넷: "GOOGL META AMZN NFLX UBER ABNB DASH RDDT PINS SNAP SPOT BKNG",
  "자동차·부품": "TSLA RIVN LCID GM F MOD",
  "에너지·전력": "XOM CVX OXY SLB VST CEG NRG GEV TLN OKLO SMR NNE CCJ LEU BE FSLR ENPH",
  "금융·코인": "JPM GS MS BAC C SCHW HOOD COIN SOFI PYPL V MA AFRM MARA RIOT CLSK IREN CORZ",
  "헬스케어": "LLY NVO UNH JNJ PFE MRK ABBV AMGN GILD VRTX REGN MRNA ISRG HIMS",
  "산업·방산": "BA LMT RTX NOC GD CAT DE GE HON ETN PWR VRT RKLB ASTS LUNR ACHR JOBY KTOS",
  "소비·기타": "AAPL WMT COST HD MCD NKE SBUX DIS",
  양자컴퓨터: "IONQ RGTI QBTS QUBT",
};
const fresh = us && Date.now() - (us.at || 0) < 6 * 3600e3;
if (!fresh) {
  try {
    const sect = [];
    for (const [name, sym] of SECT) {
      try { const c = closes(await chart(sym, "5d", "1d")).map((x) => x[1]); if (c.length >= 2) sect.push({ name, sym, chg: (c[c.length - 1] / c[c.length - 2] - 1) * 100 }); } catch { /* 건너뜀 */ }
      await sleep(80);
    }
    const movers = [];
    let day = null;
    for (const [sec, list] of Object.entries(STK)) for (const sym of list.split(" ")) {
      try {
        const res = await chart(sym, "5d", "1d"), q = res.indicators.quote[0], n = res.timestamp.length;
        const c = q.close, v = q.volume;
        if (n < 2 || c[n - 1] == null || c[n - 2] == null) continue;
        day = new Date(res.timestamp[n - 1] * 1000).toISOString().slice(0, 10);
        movers.push({ sym, sec, name: res.meta.shortName || res.meta.longName || sym, chg: (c[n - 1] / c[n - 2] - 1) * 100, value: c[n - 1] * (v[n - 1] || 0) });
      } catch { /* 건너뜀 */ }
      await sleep(80);
    }
    sect.sort((a, b) => b.chg - a.chg);
    us = { at: Date.now(), day, sect, movers: movers.filter((m) => m.chg >= 7).sort((a, b) => b.value - a.value).slice(0, 12), losers: movers.filter((m) => m.chg <= -7).sort((a, b) => b.value - a.value).slice(0, 6) };
    console.log("미국장", day, "섹터", sect.length, "특징", us.movers.length, "/", movers.length);
  } catch (e) { console.log("미국장 실패", e.message); }
}

console.log("items", items.length, "filter", filter.length, "macro", macro.length);
// 오늘 밤 미국장(프리 18:00~23:30 · 본장 23:30~06:00 · 애프터 ~10:00 KST, 겨울 기준): 선물·한국 ETF(EWY)·주요 종목 시간외 포함 현재가
const night = { items: [] };
{
  const et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), hm = et.getHours() * 60 + et.getMinutes(), wd = et.getDay();
  night.ses = wd === 0 || wd === 6 ? "휴장" : hm >= 240 && hm < 570 ? "프리마켓" : hm >= 570 && hm < 960 ? "정규장" : hm >= 960 && hm < 1200 ? "애프터마켓" : "장 마감";
  night.etDay = `${et.getFullYear()}-${String(et.getMonth() + 1).padStart(2, "0")}-${String(et.getDate()).padStart(2, "0")}`;
  const NL = [["나스닥100 선물", "NQ=F"], ["S&P500 선물", "ES=F"], ["한국 ETF (EWY)", "EWY"], ["반도체 ETF (SMH)", "SMH"], ["엔비디아", "NVDA"], ["마이크론", "MU"], ["브로드컴", "AVGO"], ["TSMC", "TSM"], ["테슬라", "TSLA"], ["애플", "AAPL"], ["마이크로소프트", "MSFT"], ["팔란티어", "PLTR"], ["비트코인 ETF", "IBIT"]];
  for (const [name, sym] of NL) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=1d&interval=5m&includePrePost=true`, { headers: UA });
      const res = (await r.json()).chart?.result?.[0], m = res.meta, c = closes(res);
      const last = c[c.length - 1]?.[1] ?? m.regularMarketPrice, prev = m.chartPreviousClose ?? m.previousClose;
      const reg = m.regularMarketPrice, regT = m.regularMarketTime;
      night.items.push({ name, sym, price: +last.toFixed(2), chg: prev ? +((last / prev - 1) * 100).toFixed(2) : null, regChg: prev && reg ? +((reg / prev - 1) * 100).toFixed(2) : null, t: c[c.length - 1]?.[0] || regT,
        pts: c.filter((_, i) => i % 3 === 0).map(([t, v]) => [Math.round(t / 60), +v.toFixed(2)]) });
    } catch (e) { console.log("야간 실패", sym, e.message); }
  }
}
if (items.length) pushFiles("market-data", { "market.json": { updated: kstStr(), items, filter, macro, us, night } });
