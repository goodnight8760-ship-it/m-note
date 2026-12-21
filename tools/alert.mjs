// 시장경보(거래소 시장조치 공시): 투자주의·투자경고(지정예고 포함)·투자위험·단기과열·매매정지 → alert-data/alert.json
// KIND '오늘의 공시'를 최근 15거래일 날짜별로 읽어 시장조치 제목만 골라냄. 종목코드는 KIND 상장법인 목록으로 이름 → 코드.
// a[code] = { name, now: 현재 상태(예고·경고·위험·단기과열·주의 중 가장 최근), until: 예고 유효 끝(추정), list: [[날짜, 종류, 제목]] }
import { pushFiles, readJson, kstNow, kstStr } from "./lib.mjs";

const PROBE = !!process.env.PROBE;
const H = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", Referer: "https://kind.krx.co.kr/disclosure/todaydisclosure.do?method=searchTodayDisclosureMain" };
const dec = (buf) => { const u = new TextDecoder("utf-8").decode(buf); return u.includes("\uFFFD") ? new TextDecoder("euc-kr").decode(buf) : u; };
async function post(url, form) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { ...H, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" }, body: new URLSearchParams(form) });
      const t = dec(await r.arrayBuffer());
      if (r.ok && t.length > 200) return t;
      console.log("응답", r.status, t.length);
    } catch (e) { console.log("실패", e.message); }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return "";
}
const txt = (s) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// 휴장일(주말 외). 지정예고 유효기간 = 예고일 다음 거래일부터 10거래일(추정)
const HOLI = new Set(["2026-12-25", "2026-12-31", "2027-01-01", "2027-02-08", "2027-02-09", "2027-02-10", "2027-03-01"]);
const isBiz = (d) => { const w = new Date(d + "T00:00:00Z").getUTCDay(); return w > 0 && w < 6 && !HOLI.has(d); };
const addBiz = (d, n) => { let x = new Date(d + "T00:00:00Z"); while (n > 0) { x = new Date(x.getTime() + 864e5); if (isBiz(x.toISOString().slice(0, 10))) n--; } return x.toISOString().slice(0, 10); };
const today = kstNow().toISOString().slice(0, 10);
const days = []; for (let x = new Date(today + "T00:00:00Z"); days.length < 15; x = new Date(x.getTime() - 864e5)) { const d = x.toISOString().slice(0, 10); if (isBiz(d)) days.push(d); }

// 시장조치 종류(제목 기준). 순서 중요: 해제·예고를 먼저 봄
const KIND = [
  [/투자경고종목\s*지정\s*해제|투자경고종목\s*해제/, "경고해제"], [/투자위험종목\s*지정\s*해제|투자위험종목\s*해제/, "위험해제"], [/단기과열종목\s*지정\s*해제|단기과열.*해제/, "과열해제"],
  [/투자경고종목\s*지정\s*예고|투자경고.*지정예고/, "경고예고"], [/투자위험종목\s*지정\s*예고|투자위험.*지정예고/, "위험예고"], [/단기과열종목\s*지정\s*예고|단기과열.*예고/, "과열예고"],
  [/투자위험종목\s*지정/, "위험"], [/투자경고종목\s*지정/, "경고"], [/단기과열종목\s*지정/, "단기과열"],
  [/투자주의\s*환기/, "주의환기"], [/투자주의종목/, "주의"], [/매매거래\s*정지|거래정지/, "정지"],
];
const rows = [];
for (const d of days) {
  const html = await post("https://kind.krx.co.kr/disclosure/todaydisclosure.do", {
    method: "searchTodayDisclosureSub", currentPageSize: "3000", pageIndex: "1", orderMode: "0", orderStat: "D",
    marketType: "", forward: "todaydisclosure_sub", searchMode: "", searchCodeType: "", chose: "S", todayFlag: d === today ? "Y" : "N", selDate: d });
  const trs = html.split(/<tr/i).slice(1);
  let hit = 0;
  for (const tr of trs) {
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    if (td.length < 3) continue;
    const T = td.map(txt), title = T.find((x) => KIND.some(([re]) => re.test(x)));
    if (!title) continue;
    const kind = KIND.find(([re]) => re.test(title))[1];
    // 회사명 칸: 제목이 아닌 칸 중 시간(HH:MM)·제출인 제외
    const name = T.find((x, i) => x && x !== title && !/^\d{1,2}:\d{2}$/.test(x) && !/거래소|코스닥시장본부|유가증권시장본부|^\d+$/.test(x) && i < T.indexOf(title));
    const time = T.find((x) => /^\d{1,2}:\d{2}$/.test(x)) || "";
    if (name) { rows.push([d, time, name.replace(/^(유|코|넥|K|Y)\s+/, ""), kind, title]); hit++; }
  }
  console.log(d, "공시", trs.length, "시장조치", hit);
  if (PROBE && d === days[0]) { console.log(html.slice(0, 1500)); const i = html.search(/투자경고|투자주의|단기과열/); console.log("샘플:", i >= 0 ? html.slice(Math.max(0, i - 1500), i + 500) : "없음"); }
  await new Promise((r) => setTimeout(r, 400));
}
// 이름 → 코드 (KIND 상장법인 목록)
let list = "";
try { const r = await fetch("https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13", { headers: H }); list = new TextDecoder("euc-kr").decode(await r.arrayBuffer()); } catch (e) { console.log("목록 실패", e.message); }
const N2C = new Map();
for (const tr of list.split(/<tr/i).slice(1)) {
  const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => txt(m[1]));
  const code = td.find((x) => /^[0-9][0-9A-Z]{5}$/.test(x)); if (code && td[0]) N2C.set(td[0], code);
}
console.log("상장법인", N2C.size, "시장조치 공시", rows.length);
const a = {};
for (const [d, time, name, kind, title] of rows.sort((x, y) => (x[0] + x[1]).localeCompare(y[0] + y[1]))) {
  const code = N2C.get(name) || N2C.get(name.replace(/\s/g, "")) || null;
  const k = code || "N:" + name, o = a[k] ||= { name, code, list: [] };
  o.list.push([d, kind, title]);
}
// 현재 상태: 가장 최근 조치. 해제면 없음. 예고는 10거래일 지나면 만료(추정)
for (const o of Object.values(a)) {
  const last = o.list[o.list.length - 1], [d, kind] = last;
  if (/해제/.test(kind)) { o.now = null; continue; }
  if (/예고/.test(kind)) { o.until = addBiz(d, 10); o.now = o.until >= today ? kind : null; }
  else if (kind === "주의" || kind === "주의환기" || kind === "정지") o.now = d === today || d === days[1] ? kind : null; // 투자주의·정지는 하루짜리로 봄
  else o.now = kind; // 경고·위험·단기과열은 해제 공시 전까지 유지
  o.since = d;
}
const cur = Object.values(a).filter((o) => o.now);
console.log("현재 경보", cur.length, cur.slice(0, 15).map((o) => `${o.name}:${o.now}${o.until ? "~" + o.until : ""}`).join(", "));
if (!rows.length && !PROBE) { const prev = await readJson("alert-data", "alert.json"); if (prev) { console.log("이번엔 0건 → 지난 기록 유지"); process.exit(0); } }
if (!PROBE) pushFiles("alert-data", { "alert.json": { date: today, updated: kstStr(), days: [days[days.length - 1], days[0]], a } });
