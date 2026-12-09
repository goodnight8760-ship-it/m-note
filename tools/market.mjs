// 상단 띠 지표: Yahoo Finance(지연 시세) → market-data/market.json
import { pushFiles, kstStr } from "./lib.mjs";
const LIST = [["코스피", "^KS11"], ["코스닥", "^KQ11"], ["나스닥선물", "NQ=F"], ["S&P선물", "ES=F"], ["달러/원", "KRW=X"], ["미10년물", "^TNX"], ["WTI", "CL=F"], ["금", "GC=F"]];
const items = [];
for (const [name, sym] of LIST) {
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=5m`, { headers: { "User-Agent": "Mozilla/5.0" } });
    const m = (await r.json()).chart.result[0].meta;
    const prev = m.chartPreviousClose ?? m.previousClose, price = m.regularMarketPrice;
    items.push({ name, sym, price, chg: prev ? (price / prev - 1) * 100 : 0 });
  } catch (e) { console.log("실패", sym, e.message); }
}
if (items.length) pushFiles("market-data", { "market.json": { updated: kstStr(), items } });
