// 주요 공시: DART OpenAPI(최근 3일) → 종류별로 걸러 dart-data/dart.json
// 수주(단일판매ㆍ공급계약) 공시는 원문(document.xml)을 열어 계약금액·매출액 대비(%)·계약상대를 붙임(한 번 읽은 건 cache.json에 보관)
// 필요: DART_KEY (opendart.fss.or.kr 인증키)
import zlib from "node:zlib";
import { pushFiles, readJson, kstNow, kstStr } from "./lib.mjs";
const KEY = process.env.DART_KEY;
const KINDS = [["수주", /단일판매|공급계약/], ["실적", /영업\(잠정\)실적|매출액또는손익구조/], ["증자", /유상증자|무상증자/], ["자사주", /자기주식/],
  ["CB·BW", /전환사채|신주인수권부사채|교환사채/], ["최대주주", /최대주주.*변경/], ["합병·분할", /합병|분할/], ["소송", /소송/], ["거래정지", /거래정지|관리종목|상장폐지/]];
const MK = { Y: "코스피", K: "코스닥", N: "코넥스" };
const d = (n) => new Date(kstNow().getTime() - n * 864e5).toISOString().slice(0, 10).replace(/-/g, "");

// zip 안 첫 파일들을 풀어 글자로 (중앙 디렉터리 기준)
function unzipText(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("zip 아님");
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16), out = "";
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28), data = buf.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    out += (method === 8 ? zlib.inflateRawSync(data) : data).toString("utf8");
    p += 46 + nl + xl + cl;
  }
  return out;
}
const num = (s) => (s ? Number(String(s).replace(/[^\d.-]/g, "")) || null : null);
export function parseContract(xml) {
  const t = xml.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ");
  const after = (label, re) => { const i = t.search(label); if (i < 0) return null; const m = t.slice(i, i + 300).match(re); return m ? m[1] : null; };
  const amt = num(after(/계약금액\s*(총액)?\s*\(원\)|계약금액/, /([\d,]{5,})/));
  const sales = num(after(/최근\s*매출액\s*\(원\)|최근\s*매출액/, /([\d,]{5,})/));
  let ratio = num(after(/매출액\s*대비\s*\(%\)/, /\(%\)\s*([\d.,]+)/));
  if (ratio == null && amt && sales) ratio = Math.round((amt / sales) * 1000) / 10;
  const party = (after(/계약상대(방)?/, /계약상대방?\s*([^\d][^|]{1,40}?)\s+(?:-|최근|매출|회사|사업|계약|주요|관계|판매)/) || "").trim() || null;
  return { amt, sales, ratio, party };
}
async function contract(no) {
  const r = await fetch(`https://opendart.fss.or.kr/api/document.xml?crtfc_key=${KEY}&rcept_no=${no}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.readUInt32LE(0) !== 0x04034b50) return null; // 원문 아직 없음(공시 직후) → 다음에 다시
  return parseContract(unzipText(buf));
}
if (process.argv.includes("--test")) {
  console.log(parseContract("<td>계약금액 총액(원)</td><td>182,400,000,000</td><td>최근 매출액(원)</td><td>410,000,000,000</td><td>매출액 대비(%)</td><td>44.49</td><td>계약상대방</td><td>미국 전력회사</td><td>-최근 매출액</td>"));
  process.exit(0);
}
const items = [];
for (let page = 1; page <= 20; page++) {
  const r = await fetch(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${KEY}&bgn_de=${d(3)}&end_de=${d(0)}&page_no=${page}&page_count=100`);
  const j = await r.json();
  if (j.status !== "000") { console.log("DART:", j.status, j.message); break; }
  for (const x of j.list) {
    if (!MK[x.corp_cls]) continue;
    const k = KINDS.find(([, re]) => re.test(x.report_nm));
    if (!k) continue;
    items.push({ kind: k[0], corp: x.corp_name, code: x.stock_code, title: x.report_nm.replace(/\s+/g, " ").trim(), market: MK[x.corp_cls],
      date: x.rcept_dt.replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3"), url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${x.rcept_no}`, no: x.rcept_no });
  }
  if (page >= j.total_page) break;
}
items.sort((a, b) => b.no.localeCompare(a.no));
const cache = (await readJson("dart-data", "cache.json")) || {};
let fetched = 0;
for (const x of items.filter((y) => y.kind === "수주")) {
  if (!(x.no in cache) && fetched < 40) {
    try { const c = await contract(x.no); if (c) cache[x.no] = c; fetched++; } catch (e) { console.log("원문 실패", x.no, e.message); }
  }
  if (cache[x.no]) Object.assign(x, cache[x.no]);
}
for (const k of Object.keys(cache)) if (k < d(10)) delete cache[k];
console.log("공시", items.length, "수주 원문 새로 읽음", fetched);
pushFiles("dart-data", { "dart.json": { updated: kstStr(), items }, "cache.json": cache });
