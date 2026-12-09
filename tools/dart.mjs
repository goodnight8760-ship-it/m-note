// 주요 공시: DART OpenAPI(최근 3일) → 종류별로 걸러 dart-data/dart.json
// 필요: DART_KEY (opendart.fss.or.kr 인증키 신청)
import { pushFiles, kstNow, kstStr } from "./lib.mjs";
const KINDS = [["수주", /단일판매|공급계약/], ["실적", /영업\(잠정\)실적|매출액또는손익구조/], ["증자", /유상증자|무상증자/], ["자사주", /자기주식/],
  ["CB·BW", /전환사채|신주인수권부사채|교환사채/], ["최대주주", /최대주주.*변경/], ["합병·분할", /합병|분할/], ["소송", /소송/], ["거래정지", /거래정지|관리종목|상장폐지/]];
const MK = { Y: "코스피", K: "코스닥", N: "코넥스" };
const d = (n) => new Date(kstNow().getTime() - n * 864e5).toISOString().slice(0, 10).replace(/-/g, "");
const items = [];
for (let page = 1; page <= 20; page++) {
  const r = await fetch(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${process.env.DART_KEY}&bgn_de=${d(3)}&end_de=${d(0)}&page_no=${page}&page_count=100`);
  const j = await r.json();
  if (j.status !== "000") { console.log("DART:", j.status, j.message); break; }
  for (const x of j.list) {
    if (!MK[x.corp_cls]) continue;
    const k = KINDS.find(([, re]) => re.test(x.report_nm));
    if (!k) continue;
    items.push({ kind: k[0], corp: x.corp_name, title: x.report_nm.replace(/\s+/g, " ").trim(), market: MK[x.corp_cls], date: x.rcept_dt.replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3"),
      url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${x.rcept_no}`, no: x.rcept_no });
  }
  if (page >= j.total_page) break;
}
items.sort((a, b) => b.no.localeCompare(a.no));
pushFiles("dart-data", { "dart.json": { updated: kstStr(), items } });
