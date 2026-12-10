// 텔레그램 공개 채널 속보 → tg-data/tg.json
// 공개 채널 웹 미리보기(t.me/s/채널)를 읽어 첫 줄(제목)·시각·원문 링크만 저장(본문 전체는 옮기지 않음)
// 최근 2일, 채널당 최대 300건 유지. --test : 출력만
import { pushFiles, readJson, kstNow, kstStr } from "./lib.mjs";
const CHANNELS = ["FastStockNews"];
const TEST = process.argv.includes("--test");
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept-Language": "ko" };

const ent = (s) => s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));

async function page(ch, before) {
  const r = await fetch(`https://t.me/s/${ch}${before ? "?before=" + before : ""}`, { headers: UA });
  if (!r.ok) { console.log(ch, "HTTP", r.status); return []; }
  const html = await r.text(), out = [];
  for (const blk of html.split('class="tgme_widget_message_wrap').slice(1)) {
    const id = blk.match(/data-post="[^"/]+\/(\d+)"/)?.[1];
    const tm = blk.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
    const tx = blk.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (!id || !tm || !tx) continue;
    const text = ent(tx).split("\n").map((x) => x.trim()).filter(Boolean);
    if (!text.length) continue;
    const kst = new Date(new Date(tm).getTime() + 9 * 3600e3).toISOString();
    const clean = (x) => x.replace(/^[\s✅☑️✔️🔥📌👉>»\-•]+/u, "").trim();
    let title = clean(text[0]);
    if (title.length < 12 && text[1] && !/^https?:/.test(text[1])) title += " " + clean(text[1]);          // [속보] 같은 짧은 머리말이면 다음 줄까지
    const link = ent(blk.match(/class="tgme_widget_message_text[\s\S]*?href="(https?:\/\/(?!t\.me)[^"]+)"/)?.[1] || "") || null;
    if (!link && title.length < 15) continue;                         // 링크 없는 짧은 잡담은 뺌
    out.push({ id: +id, ch, d: kst.slice(0, 10), t: kst.slice(11, 16), title: title.slice(0, 140), url: `https://t.me/${ch}/${id}`, src: link });
  }
  return out;
}

const old = TEST ? null : await readJson("tg-data", "tg.json");
const keep = new Date(kstNow().getTime() - 2 * 864e5).toISOString().slice(0, 10);
const byKey = new Map((old?.items || []).filter((x) => x.d >= keep).map((x) => [x.ch + "/" + x.id, x]));
for (const ch of CHANNELS) {
  const have = Math.max(0, ...[...byKey.values()].filter((x) => x.ch === ch).map((x) => x.id));
  let before = null, got = 0;
  for (let i = 0; i < 6; i++) {                       // 한 페이지 ≈ 20건. 새 글이 많으면 몇 페이지 더
    const L = await page(ch, before);
    if (!L.length) break;
    for (const x of L) if (!byKey.has(ch + "/" + x.id)) { byKey.set(ch + "/" + x.id, x); got++; }
    const minId = Math.min(...L.map((x) => x.id));
    if (minId <= have || L.some((x) => x.d < keep)) break;
    before = minId;
  }
  console.log(ch, "새 글", got);
}
const items = [...byKey.values()].filter((x) => x.d >= keep).sort((a, b) => b.d.localeCompare(a.d) || b.t.localeCompare(a.t) || b.id - a.id).slice(0, 300 * CHANNELS.length);
if (TEST) { for (const x of items.slice(0, 25)) console.log(x.d, x.t, x.id, x.title, x.src || ""); process.exit(0); }
pushFiles("tg-data", { "tg.json": { updated: kstStr(), channels: CHANNELS, items } });
