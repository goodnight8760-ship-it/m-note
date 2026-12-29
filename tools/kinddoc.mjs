// KIND 공시 원문 읽기(로그로 출력): NAME=종목명 DATE=YYYY-MM-DD KW=제목 키워드
const H = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", Referer: "https://kind.krx.co.kr/" };
const dec = (buf) => { const u = new TextDecoder("utf-8").decode(buf); return u.includes("\uFFFD") ? new TextDecoder("euc-kr").decode(buf) : u; };
const get = async (u, form) => dec(await (await fetch(u, form ? { method: "POST", headers: { ...H, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" }, body: new URLSearchParams(form) } : { headers: H })).arrayBuffer());
const txt = (s) => s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|tr|div|li|h\d)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
const { NAME, DATE, KW = "" } = process.env;
for (const d of DATE.split(",")) {
  const html = await get("https://kind.krx.co.kr/disclosure/todaydisclosure.do", { method: "searchTodayDisclosureSub", currentPageSize: "3000", pageIndex: "1", orderMode: "0", orderStat: "D", marketType: "", forward: "todaydisclosure_sub", searchMode: "", searchCodeType: "", chose: "S", todayFlag: "N", selDate: d });
  for (const tr of html.split(/<tr/i).slice(1)) {
    if (!tr.includes(NAME)) continue;
    const acpt = tr.match(/openDisclsViewer\('(\d+)'/)?.[1], title = tr.match(/openDisclsViewer\([^)]*\)" title='([^']*)'/)?.[1] || "";
    if (!acpt || (KW && !title.includes(KW))) continue;
    console.log(`\n===== ${d} ${NAME} ${title} (${acpt})`);
    const v = await get(`https://kind.krx.co.kr/common/disclsviewer.do?method=search&acptno=${acpt}&docno=&viewerhost=&viewerport=`);
    const docNo = v.match(/<option[^>]*value=['"](\d+)\|/)?.[1] || v.match(/docNo['"]?\s*[:=]\s*['"]?(\d+)/)?.[1];
    let body = "";
    if (docNo) {
      const c = await get(`https://kind.krx.co.kr/common/disclsviewer.do?method=searchContents&docNo=${docNo}`);
      const p = c.match(/setPath\([^,]*,\s*['"]([^'"]+\.htm)['"]/)?.[1] || c.match(/(\/external\/[^'"\s]+\.htm)/)?.[1];
      if (p) body = await get(p.startsWith("http") ? p : "https://kind.krx.co.kr" + p);
      else console.log("경로 못 찾음:", c.slice(0, 600));
    } else console.log("docNo 못 찾음:", v.slice(0, 800));
    console.log(txt(body).slice(0, 4000));
  }
}
