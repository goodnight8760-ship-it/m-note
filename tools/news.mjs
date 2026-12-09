// 당일 뉴스: 네이버 검색 API → 테마별로 여러 언론이 함께 다룬 소식 상위 3건 + 관심도(기사량 배수)
// 필요: NAVER_ID, NAVER_SECRET (developers.naver.com 애플리케이션 → 검색 API)
// 점검: node tools/news.mjs --test  (업로드 없이 결과만 출력)
import fs from "node:fs";
import { pushFiles, readJson, kstNow, kstStr } from "./lib.mjs";
const TEST = process.argv.includes("--test");
const THEMES = Object.entries(JSON.parse(fs.readFileSync(new URL("./news-themes.json", import.meta.url)))).filter(([k]) => !k.startsWith("_"));
const PRESS = { "hankyung.com": "한국경제", "mk.co.kr": "매일경제", "edaily.co.kr": "이데일리", "mt.co.kr": "머니투데이", "news1.kr": "뉴스1", "yna.co.kr": "연합뉴스",
  "yonhapnewstv.co.kr": "연합뉴스TV", "asiae.co.kr": "아시아경제", "fnnews.com": "파이낸셜뉴스", "sedaily.com": "서울경제", "heraldcorp.com": "헤럴드경제", "newsis.com": "뉴시스",
  "etnews.com": "전자신문", "zdnet.co.kr": "지디넷", "chosun.com": "조선일보", "joongang.co.kr": "중앙일보", "donga.com": "동아일보", "hankookilbo.com": "한국일보",
  "thebell.co.kr": "더벨", "infostock.co.kr": "인포스탁", "bizwatch.co.kr": "비즈워치", "ajunews.com": "아주경제", "dt.co.kr": "디지털타임스", "inews24.com": "아이뉴스24",
  "newspim.com": "뉴스핌", "biz.chosun.com": "조선비즈", "sbs.co.kr": "SBS", "kbs.co.kr": "KBS", "mbn.co.kr": "MBN", "wowtv.co.kr": "한국경제TV", "seoul.co.kr": "서울신문" };
const press = (u) => { try { const h = new URL(u).hostname.replace(/^(www|m|news|biz)\./, ""); return PRESS[h] || Object.entries(PRESS).find(([k]) => h.endsWith(k))?.[1] || h; } catch { return ""; } };
const clean = (s) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").trim();
const grams = (s) => { const t = s.replace(/[^가-힣A-Za-z0-9]/g, ""), g = new Set(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };
const sim = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };

async function search(q) {
  const out = [];
  for (const start of [1, 101]) {
    const r = await fetch(`https://openapi.naver.com/v1/search/news.json?query=${encodeURIComponent(q)}&display=100&start=${start}&sort=date`,
      { headers: { "X-Naver-Client-Id": process.env.NAVER_ID, "X-Naver-Client-Secret": process.env.NAVER_SECRET } });
    if (!r.ok) throw new Error(`네이버 API ${r.status}: ${await r.text()}`);
    const j = await r.json();
    out.push(...j.items);
    if (j.items.length < 100) break;
  }
  return out;
}
const since = Date.now() - 24 * 3600e3, today = kstNow().toISOString().slice(0, 10);
const hist = (await readJson("news-data", "trend-hist.json")) || {};
const res = [];
for (const [theme, qs] of THEMES) {
  const seen = new Set(), arts = [];
  for (const q of qs.split("|")) for (const it of await search(q)) {
    const url = it.originallink || it.link, t = new Date(it.pubDate).getTime();
    if (t < since || seen.has(url)) continue;
    seen.add(url);
    const title = clean(it.title);
    arts.push({ title, url, press: press(url), t, g: grams(title) });
  }
  // 비슷한 제목끼리 묶음 → 언론사 수 많은 묶음이 위
  const cl = [];
  for (const a of arts.sort((x, y) => x.t - y.t)) {
    const c = cl.find((c) => sim(c[0].g, a.g) >= 0.42);
    c ? c.push(a) : cl.push([a]);
  }
  const items = cl.map((c) => ({ c, n: new Set(c.map((x) => x.press)).size, last: Math.max(...c.map((x) => x.t)) }))
    .sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 3)
    .map(({ c, n }) => ({ title: c[0].title, url: c[0].url, press: c[0].press, n,
      date: new Date(c[0].t + 9 * 3600e3).toISOString().slice(5, 16).replace("T", " ") }));
  const h = (hist[theme] = hist[theme] || {});
  h[today] = arts.length;
  const prev = Object.entries(h).filter(([d]) => d < today).sort().slice(-7).map(([, v]) => v);
  const base = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
  const ratio = base ? arts.length / base : 1;
  res.push({ theme, count: arts.length, ratio, hot: ratio >= 1.5 && arts.length >= 10, items });
  for (const d of Object.keys(h)) if (d < new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10)) delete h[d];
}
res.sort((a, b) => b.hot - a.hot || b.count - a.count);
const out = { updated: kstStr(), themes: res };
if (TEST) console.log(JSON.stringify(out, null, 1).slice(0, 3000));
else pushFiles("news-data", { "news.json": out, "trend-hist.json": hist });
