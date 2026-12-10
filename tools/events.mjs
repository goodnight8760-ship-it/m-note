// 증시 일정 자동 수집 → event-data/events.json
//  · 경제지표·중앙은행: Forex Factory 주간 캘린더(이번 주·다음 주, 영향도 High + 미국 Medium 일부)
//  · 미국 실적: Nasdaq 실적 캘린더(앞으로 14일, 시가총액 300억달러↑)
// 시각은 모두 한국시간. 지난 일정은 60일 동안 남겨 달력에 보이게 함.
// --test : 받은 결과만 출력하고 올리지 않음
import { pushFiles, readJson, kstNow, kstStr } from "./lib.mjs";
const TEST = process.argv.includes("--test");
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36", Accept: "application/json" };
const kst = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString(); return [d.slice(0, 10), d.slice(11, 16)]; };
const day = (off = 0) => new Date(kstNow().getTime() + off * 864e5).toISOString().slice(0, 10);

// 영문 지표명 → 한글. 여기 있는 미국 지표는 Medium 이어도 넣음. hot = 핵심 일정
const KO = [
  [/^Federal Funds Rate/, "FOMC 금리 결정", "fed", 1],
  [/^FOMC Press Conference/, "파월 의장 기자회견", "fed", 1],
  [/^FOMC Meeting Minutes/, "FOMC 의사록 공개", "fed", 1],
  [/^FOMC Economic Projections/, "FOMC 경제전망(점도표)", "fed", 1],
  [/^Fed Chair .* Speaks/, "연준 의장 연설", "fed", 0],
  [/^Core CPI m\/m/, "미국 근원 CPI", "us", 1],
  [/^CPI m\/m/, "미국 CPI(소비자물가)", "us", 1],
  [/^CPI y\/y/, null],
  [/^Core PPI m\/m/, "미국 근원 PPI", "us", 0],
  [/^PPI m\/m/, "미국 PPI(생산자물가)", "us", 1],
  [/^Non-Farm Employment Change/, "미국 고용보고서(비농업 고용)", "us", 1],
  [/^Unemployment Rate/, "미국 실업률", "us", 0],
  [/^Unemployment Claims/, "미국 신규 실업수당 청구", "us", 0],
  [/^Core PCE Price Index m\/m/, "미국 근원 PCE 물가", "us", 1],
  [/^Advance GDP q\/q/, "미국 GDP 속보치", "us", 1],
  [/^Prelim GDP q\/q/, "미국 GDP 잠정치", "us", 0],
  [/^Final GDP q\/q/, "미국 GDP 확정치", "us", 0],
  [/^Core Retail Sales m\/m/, "미국 근원 소매판매", "us", 0],
  [/^Retail Sales m\/m/, "미국 소매판매", "us", 1],
  [/^ISM Manufacturing PMI/, "미국 ISM 제조업지수", "us", 1],
  [/^ISM Services PMI/, "미국 ISM 서비스업지수", "us", 0],
  [/^JOLTS Job Openings/, "미국 JOLTS 구인", "us", 0],
  [/^ADP Non-Farm Employment Change/, "미국 ADP 고용", "us", 0],
  [/^Prelim UoM Consumer Sentiment/, "미국 미시간대 소비자심리", "us", 0],
  [/^CB Consumer Confidence/, "미국 컨퍼런스보드 소비자신뢰", "us", 0],
  [/^BOJ Policy Rate/, "일본은행 금리 결정", "fed", 1],
  [/^BOJ Press Conference/, "일본은행 총재 기자회견", "fed", 0],
  [/^Main Refinancing Rate/, "ECB 금리 결정", "fed", 1],
  [/^ECB Press Conference/, "ECB 총재 기자회견", "fed", 0],
  [/^Official Bank Rate/, "영란은행 금리 결정", "fed", 0],
];
const CC = { USD: "", JPY: "일본 ", EUR: "유로존 ", CNY: "중국 ", GBP: "영국 ", KRW: "한국 " };

async function ff() {
  const out = [];
  for (const w of ["thisweek", "nextweek"]) {
    try {
      const r = await fetch(`https://nfs.faireconomy.media/ff_calendar_${w}.json`, { headers: UA });
      if (!r.ok) { console.log("FF", w, r.status); continue; }
      const L = await r.json();
      for (const e of L) {
        if (!(e.country in CC) || !e.date) continue;
        // 미국 지표 이름표는 USD 일 때만(일본 GDP 가 '미국 GDP' 로 붙지 않게). 중앙은행 이름표는 나라 상관없음
        const k = KO.find(([re, , cat]) => re.test(e.title) && (cat === "fed" || e.country === "USD"));
        if (k && k[1] === null) continue;
        if (!k && (e.impact !== "High" || e.country === "USD" && /Speaks/.test(e.title))) continue;
        if (!k && (e.country === "USD" || /Speaks/.test(e.title))) continue; // 모르는 미국 지표는 뺌, 다른 나라는 High 만
        const [d, t] = kst(e.date);
        out.push({ date: d, time: /All Day|Tentative/.test(e.time || "") ? "" : t, title: k ? k[1] : CC[e.country] + e.title, cat: k ? k[2] : "us",
          hot: k ? !!k[3] : true, src: "ff", ...(e.forecast ? { fc: e.forecast } : {}), ...(e.previous ? { pv: e.previous } : {}) });
      }
      console.log("FF", w, L.length, "→", out.length);
    } catch (err) { console.log("FF 실패", w, err.message); }
  }
  return out;
}

async function earnings() {
  const out = [];
  for (let i = -1; i <= 14; i++) {
    const d = day(i);
    try {
      const r = await fetch(`https://api.nasdaq.com/api/calendar/earnings?date=${d}`, { headers: UA });
      if (!r.ok) { console.log("Nasdaq", d, r.status); continue; }
      const rows = (await r.json())?.data?.rows || [];
      for (const x of rows) {
        const cap = Number(String(x.marketCap || "").replace(/[^\d]/g, ""));
        if (cap < 30e9) continue;
        const pre = /pre-market/.test(x.time || ""), aft = /after-hours/.test(x.time || "");
        // 미국 장전 발표 → 한국시간 그날 밤, 장후 발표 → 한국시간 다음날 새벽
        const kd = aft ? new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10) : d;
        out.push({ date: kd, time: pre ? "밤(장전)" : aft ? "새벽(장후)" : "", title: `${x.symbol} 실적`, cat: "earn", hot: cap >= 300e9, src: "nq", cap: Math.round(cap / 1e9) });
      }
    } catch (err) { console.log("Nasdaq 실패", d, err.message); }
  }
  console.log("Nasdaq 실적", out.length);
  return out;
}

const [F, N] = await Promise.all([ff(), earnings()]);
if (TEST) { for (const e of [...F, ...N].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) console.log(e.date, e.time, e.hot ? "★" : " ", e.title, e.fc ? `(예상 ${e.fc}, 이전 ${e.pv})` : ""); process.exit(0); }

const old = (await readJson("event-data", "events.json"))?.items || [];
// 새로 받은 범위(소스별 날짜)는 새것으로 바꾸고, 그 밖의 지난 일정은 60일까지 유지
const span = (L) => L.length ? [L.reduce((m, e) => e.date < m ? e.date : m, "9"), L.reduce((m, e) => e.date > m ? e.date : m, "0")] : null;
const keep = old.filter((e) => {
  if (e.date < day(-60)) return false;
  const s = span(e.src === "ff" ? F : N);
  return !(s && e.date >= s[0] && e.date <= s[1]);
});
const items = [...keep, ...F, ...N].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
pushFiles("event-data", { "events.json": { updated: kstStr(), items } });
console.log("저장", items.length);
