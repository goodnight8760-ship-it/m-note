// 종목 테마 자동 분류: 장중 상승 종목 중 data/sectors.js 표에 없는 종목을
// 구글 뉴스에서 "종목명 특징주"로 찾아, 그 종목이 나온 기사 제목의 단어로 테마를 정함 → theme-data/auto.json
// 저장: 종목명 → [테마, 근거 기사 제목, 링크, 날짜]. 찾은 건 14일 유지, 못 찾은 건 3시간 뒤 다시 시도.
// 점검: node tools/autotheme.mjs --test 삼현 지니언스  (업로드 없이 결과만 출력)
import fs from "node:fs";
import vm from "node:vm";
import { pushFiles, readJson, kstNow, kstStr } from "./lib.mjs";

const TEST = process.argv.includes("--test") ? process.argv.slice(process.argv.indexOf("--test") + 1) : null;
const MAX = 30;
// 제목 단어 → 테마 (data/sectors.js 의 테마 이름과 맞춤). 앞에 있을수록 같은 점수일 때 우선
// 키워드표는 data/themekw.js 하나로 관리(화면과 같이 씀)
const KW = (() => { const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(new URL("../data/themekw.js", import.meta.url), "utf8"), ctx); return ctx.window.THEME_KW.map(([re, th]) => [new RegExp(re), th]); })();
const ETF = /^(KODEX|TIGER|ACE|RISE|SOL|PLUS|HANARO|KIWOOM|KOSEF|ARIRANG|TIMEFOLIO|TIME|1Q|BNK|WON|KCGI|UNICORN|TRUSTON|FOCUS|VITA|HK|마이다스|에셋플러스|파워|히어로즈)\b|ETN|레버리지|인버스|스팩|선물/;
const clean = (s) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").trim();
function parseRss(xml) {
  const tag = (s, n) => (s.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`)) || [])[1] || "";
  const cd = (s) => s.replace(/^<!\[CDATA\[|\]\]>$/g, "");
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    const src = clean(cd(tag(it, "source")));
    let title = clean(cd(tag(it, "title")));
    if (src && title.endsWith(" - " + src)) title = title.slice(0, -(src.length + 3));
    return { title, url: clean(cd(tag(it, "link"))), t: new Date(tag(it, "pubDate")).getTime() };
  });
}
async function news(q) {
  const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error("구글 뉴스 " + r.status);
  return parseRss(await r.text());
}
export function classify(name, items) {
  const score = new Map(), why = new Map();
  for (const it of items) {
    if (!it.title.includes(name)) continue;
    // 종목 이름 뒤쪽(재료 설명)에 무게를 둠
    const tail = it.title.slice(it.title.indexOf(name) + name.length);
    const feat = /특징주|급등|상한가|강세|↑/.test(it.title) ? 2 : 1;
    KW.forEach(([re, th], i) => {
      const m = re.test(tail) ? 2 : re.test(it.title) ? 1 : 0;
      if (!m) return;
      score.set(th, (score.get(th) || 0) + m * feat + (KW.length - i) * 0.001);
      if (!why.has(th)) why.set(th, it);
    });
  }
  const best = [...score].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 2 ? [best[0], why.get(best[0])] : null;
}

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL("../data/sectors.js", import.meta.url), "utf8"), ctx);
const KNOWN = new Set(Object.values(ctx.window.SECTORS).flat());
const now = Date.now(), day = kstNow().toISOString().slice(0, 10);
const db = (await readJson("theme-data", "auto.json")) || { names: {}, miss: {} };
for (const [n, v] of Object.entries(db.names)) if (now - new Date(v[3]).getTime() > 14 * 864e5) delete db.names[n];
for (const [n, t] of Object.entries(db.miss)) if (now - t > 3 * 3600e3) delete db.miss[n];

let want = TEST;
if (!want) {
  const lt = await readJson("live-data", "live/latest.json");
  const d = lt && (await readJson("live-data", `live/${lt.date}.json`));
  const last = d?.snaps?.[d.snaps.length - 1];
  if (!last) { console.log("오늘 장중 데이터 없음"); process.exit(0); }
  const rows = new Map();
  for (const r of last.s.concat(last.up || [])) if (!rows.has(r[0])) rows.set(r[0], r);
  want = [...rows.values()].filter((r) => !ETF.test(r[1]) && r[2] >= 3 && (r[3] >= 30 || r[2] >= 10))
    .sort((a, b) => b[3] - a[3]).map((r) => r[1]).filter((n) => !KNOWN.has(n) && !db.names[n] && !db.miss[n]).slice(0, MAX);
}
console.log("찾을 종목", want.length, want.join(", "));
let found = 0;
for (const name of want) {
  try {
    let items = await news(`"${name}" 특징주 when:7d`);
    if (items.filter((x) => x.title.includes(name)).length < 2) items = items.concat(await news(`"${name}" when:7d`));
    const c = classify(name, items);
    if (c) { db.names[name] = [c[0], c[1].title, c[1].url, day]; found++; console.log("  ", name, "→", c[0], "|", c[1].title); }
    else { db.miss[name] = now; console.log("  ", name, "→ 못 찾음"); }
  } catch (e) { console.log("  ", name, "실패", e.message); }
  await new Promise((r) => setTimeout(r, 400));
}
db.updated = kstStr();
console.log("분류", found, "/", want.length, "· 저장된 종목", Object.keys(db.names).length);
if (!TEST && want.length) pushFiles("theme-data", { "auto.json": db });
