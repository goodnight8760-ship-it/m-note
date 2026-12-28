/* 화면 */
(() => {
  "use strict";
  const C = window.CFG, $ = (s) => document.querySelector(s), main = $("#main");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const won = (v) => v == null ? "-" : Math.abs(v) >= 10000 ? (v / 10000).toFixed(Math.abs(v) >= 100000 ? 1 : 2).replace(/\.?0+$/, "") + "조" : Math.round(v).toLocaleString() + "억";
  const sgn = (v) => v == null ? "-" : `<span class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${won(v)}</span>`;
  const pct = (v, d = 2) => v == null || isNaN(v) ? "-" : `<span class="num ${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${(+v).toFixed(d)}%</span>`;
  const arrow = (v, d = 2) => v == null ? "-" : `<span class="num ${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "▲" : v < 0 ? "▼" : ""}${Math.abs(v).toFixed(d)}%</span>`;
  const fx = (v, d = 2) => v == null ? "-" : (+v).toLocaleString(undefined, { maximumFractionDigits: d });
  const kst = () => new Date(Date.now() + 9 * 3600e3);
  const today = () => kst().toISOString().slice(0, 10);
  const nowHM = () => kst().toISOString().slice(11, 16);
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const WD = "일월화수목금토";
  const fmtD = (ds) => { if (!ds) return ""; const d = new Date(ds + "T00:00:00Z"); return `${+ds.slice(5, 7)}.${+ds.slice(8, 10)}(${WD[d.getUTCDay()]})`; };
  const ETF = /KODEX|TIGER|KBSTAR|RISE|ACE|SOL |HANARO|KOSEF|ARIRANG|PLUS|ETN|레버리지|인버스|선물|액티브/;
  const PAL = ["#14a0c4", "#5a9e2c", "#8b5cf6", "#e09a12", "#2f7be4", "#d6409f", "#ef6c35", "#0f9f6e", "#a16207", "#6366f1"];
  document.title = C.SITE_NAME; $("#siteName").textContent = C.SITE_NAME;

  // 이 기기에만 저장: 관심종목·종목 메모·날짜 메모·화면 설정
  const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 공간 없음 */ } } };
  let W = LS.get("sn.watch", {}), SM = LS.get("sn.smemo", {}), DM = LS.get("sn.dmemo", {});
  const saveAll = () => { LS.set("sn.watch", W); LS.set("sn.smemo", SM); LS.set("sn.dmemo", DM); };
  const naver = (code) => `https://finance.naver.com/item/main.naver?code=${encodeURIComponent(code)}`;
  const nlink = (code, name) => `<a class="stk${W[code] ? " w" : ""}" href="${naver(code)}" data-c="${esc(code)}" data-n="${esc(name)}">${esc(name)}</a>`;

  // ── 탭 ──
  const IC = {
    brief: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M10 2h4v2h-4zM12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm1 8.6V9h-2v6.4l4 2.3 1-1.7z"/></svg>',
    flow: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm2.3 13.7 4.2-4.2 3 3 5.2-5.2-1.4-1.4-3.8 3.8-3-3-5.6 5.6z"/></svg>',
    news: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h14a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm2 4v2h10V7zm0 4v2h10v-2zm0 4v2h6v-2z"/></svg>',
    radar: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="13" width="4" height="8" rx="1"/><rect x="10" y="8" width="4" height="13" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/></svg>',
    events: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zm-2 7v10h14V9zm5.6 7.4-2.8-2.8 1.4-1.4 1.4 1.4 4.2-4.2 1.4 1.4z"/></svg>',
  };
  IC.inv = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="7" r="3.2"/><circle cx="16.5" cy="8" r="2.7"/><path d="M2 19c0-3.3 2.7-6 6-6s6 2.7 6 6v1H2zM14.6 20v-1c0-1.9-.7-3.6-1.9-4.9A5 5 0 0 1 22 17v3z"/></svg>';
  const MAIN = [["brief", "1분시황"], ["flow", "지수·수급"], ["inv", "외인·기관"], ["news", "당일뉴스"], ["radar", "주도테마"], ["events", "일정이슈"]];
  // 휴대폰 하단 '더보기'에 들어가는 화면(PC는 위쪽 버튼)
  IC.pattern = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-6 4 3 8-9M15 5h5v5"/></svg>';
  IC.watch = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';
  IC.dart = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 2h8l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm7 1.8V8h4.2zM8 12v2h8v-2zm0 4v2h8v-2z"/></svg>';
  IC.more = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>';
  const MORE = [["pattern", "수급패턴"], ["watch", "관심종목"], ["dart", "주요 공시"]];
  const TABS = ["brief", "flow", "inv", "news", "radar", "events", "pattern", "watch", "dart"];
  const ALIAS = { home: "events" };
  const fromHash = () => { const h = location.hash.slice(1); return TABS.includes(h) ? h : ALIAS[h] || null; };
  const S = { tab: fromHash() || "brief", day: null, themes: {}, tIdx: null, follow: true, hist: null, news: null, dart: null, mkt: null,
    ym: today().slice(0, 7), sel: null, dartKind: "전체", dartMin: true, nLabel: [], nSort: "count", nOpen: {}, mk: "k", rkBy: "rate", rdBy: "sum", tkOpen: false, tkI: 0, macMore: false };
  $("#tabs").innerHTML = MAIN.map(([k, n]) => `<button data-tab="${k}">${IC[k]}${n}</button>`).join("");
  const big = (k) => IC[k].replace('width="18" height="18"', 'width="22" height="22"');
  $("#bn").innerHTML = MAIN.map(([k, n]) => `<button data-tab="${k}">${big(k)}${n}</button>`).join("") + `<button id="moreB" aria-expanded="false" aria-controls="more">${big("more")}더보기</button>`;
  $("#more").innerHTML = `<div class="ms">${MORE.map(([k, n]) => `<button data-tab="${k}">${big(k)}${n}</button>`).join("")}</div>`;
  const setMore = (open) => { $("#more").hidden = !open; $("#moreB").setAttribute("aria-expanded", open); };
  $("#moreB").onclick = () => setMore($("#more").hidden);
  $("#more").onclick = (e) => { if (e.target.id === "more") setMore(false); };
  const go = (t) => { setMore(false); S.tab = t; if (location.hash.slice(1) !== t) location.hash = t; render(); scrollTo(0, 0); };
  document.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => go(b.dataset.tab));
  window.addEventListener("hashchange", () => { const h = fromHash(); if (h && h !== S.tab) { setMore(false); S.tab = h; render(); } });
  $("#dark").onclick = () => { const d = document.documentElement, n = d.dataset.theme === "dark" ? "light" : "dark"; d.dataset.theme = n; LS.set("sn.theme", n); $("meta[name=theme-color]").content = n === "dark" ? "#0e1118" : "#f4f3ef"; };

  // ── 데이터 ──
  async function loadLive() {
    const lt = await Data.get("live-data", "live/latest.json");
    if (!lt) return;
    const [day, th] = await Promise.all([Data.get("live-data", `live/${lt.date}.json`), S.themesDate === lt.date ? null : Data.get("live-data", "live/themes.json")]);
    if (th) { S.themes = th.themes || {}; S.themesDate = th.date; }
    if (day) { S.day = day; S.alertCache = null; S._st = null; }
  }
  // 자체 테마 분류: data/sectors.js(사람 표) > theme-data/auto.json(기사 자동 분류) > 키움 테마
  const MANUAL = {}; for (const [t, l] of Object.entries(window.SECTORS || {})) for (const n of l) if (!MANUAL[n]) MANUAL[n] = t;
  Radar.setOwn(MANUAL);
  async function loadAuto() {
    if (S.autoAt && Date.now() - S.autoAt < 600e3) return;
    S.autoAt = Date.now();
    const a = await Data.get("theme-data", "auto.json");
    if (a?.names) { S.auto = a; Radar.setOwn(MANUAL, Object.fromEntries(Object.entries(a.names).map(([n, v]) => [n, v[0]]))); S.alertCache = null; }
  }
  // 텔레그램 속보(tg-data, PC 수집기가 2분마다) — 화면 새로고침(90초) 때마다 1분 넘었으면 다시 읽음
  async function loadTg() {
    if (S.tgAt && Date.now() - S.tgAt < 60e3) return;
    S.tgAt = Date.now();
    const v = await Data.get("tg-data", "tg.json");
    if (v?.items) S.tg = v;
  }
  async function loadMarket() { const m = await Data.get("market-data", "market.json"); if (m) S.mkt = m; }
  const ONCE = {};
  const once = (key, branch, path, empty) => {
    ONCE[key] = [branch, path];
    if (S[key] || S[key + "P"]) return;
    S[key + "P"] = Data.get(branch, path).then((v) => { S[key] = v || empty; S[key + "P"] = null; render(true); });
  };
  async function tick() {
    await Promise.all([loadLive(), loadMarket(), loadAuto(), loadTg()]);
    S.tickAt = Date.now();
    render(true);
  }
  // 앱(홈 화면 아이콘)으로 돌아왔을 때 바로 최신으로. 5분 넘게 떠나 있었으면 뉴스·공시 등 한 번만 받는 파일도 다시 받음
  let awayAt = 0, resuming = false;
  async function resume(retry = true) {
    if (resuming || document.hidden) return;
    const away = awayAt ? Date.now() - awayAt : 0, stale = Date.now() - (S.tickAt || 0) > 15e3;
    if (!stale) { awayAt = 0; return; }
    resuming = true;
    let ok = true;
    try {
      if (away > 300e3) await Promise.all(Object.entries(ONCE).map(async ([k, [b, p]]) => { const v = await Data.get(b, p); if (v) S[k] = v; }));
      if (S.follow) await tick(); else render(true);
      awayAt = 0;
    } catch { ok = false; }
    resuming = false;
    if (!ok && retry) setTimeout(() => resume(false), 3000); // 켜진 직후 통신이 아직 안 붙은 경우
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) awayAt = awayAt || Date.now(); else resume(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) resume(); });
  window.addEventListener("online", () => resume());
  setInterval(() => { S.tkI++; ticker(); }, 3500);

  // ── 공통 계산 ──
  const snaps = () => S.day?.snaps || [];
  const lastSnap = () => { const s = snaps(); return s[s.length - 1]; };
  const isLive = () => S.day?.date === today() && snaps().some((s) => s.t >= "09:00");
  const lastOf = (key) => [...snaps()].reverse().find((s) => s[key] && Object.keys(s[key]).length)?.[key] || null;
  const series = (key, pick) => snaps().filter((s) => s[key] && s.t >= "09:00" && s.t <= "15:35").map((s) => [toMin(s.t), pick(s[key])]).filter((p) => p[1] != null && !isNaN(p[1]));
  const histDays = () => Object.keys(S.hist?.days || {}).sort();
  const prevDay = (before) => { const d = histDays().filter((x) => x < before); return d.length ? [d[d.length - 1], S.hist.days[d[d.length - 1]]] : [null, null]; };
  // 종목별 장중 시가·고가·저가·전일종가(1분 기록으로 근사)
  function stats() {
    if (S._st) return S._st;
    const m = new Map();
    for (const s of snaps()) {
      if (s.t < "09:00" || s.t > "15:35") continue;
      for (const r of s.s.concat(s.up || [])) {
        if (!r[4]) continue;
        let x = m.get(r[0]);
        if (!x) { x = { open: r[4], hi: r[4], lo: r[4], hiR: r[2], lim: null }; m.set(r[0], x); }
        x.hi = Math.max(x.hi, r[4]); x.lo = Math.min(x.lo, r[4]); x.hiR = Math.max(x.hiR, r[2]); x.prev = r[4] / (1 + r[2] / 100);
        if (r[2] >= 29.5 && !x.lim) x.lim = s.t;
      }
    }
    return (S._st = m);
  }
  function rangeBar(code, rate) {
    const st = stats().get(code); if (!st || !st.prev) return '<div class="rb"></div>';
    const R = (p) => (p / st.prev - 1) * 100, X = (r) => 50 + Math.max(-30, Math.min(30, r)) / 30 * 50;
    const o = R(st.open), h = R(st.hi), l = R(st.lo), c = rate, d = c < o ? " d" : "";
    return `<div class="rb"><i class="hl${d}" style="left:${X(l)}%;width:${Math.max(0, X(h) - X(l))}%"></i><i class="oc${d}" style="left:${X(Math.min(o, c))}%;width:${Math.max(1.2, Math.abs(X(c) - X(o)))}%"></i><i class="z" style="left:50%"></i></div>`;
  }
  function newsIcon(name) {
    const F = S.news?.feat; if (!F || !name) return "";
    const n = F.find((a) => a.title.includes(name));
    return n ? ` <a class="nw" href="${esc(n.url)}" target="_blank" rel="noopener" title="${esc(n.title)}">기사</a>` : "";
  }
  function newsFor(names) {
    const all = [...(S.news?.feat || []), ...(S.news?.themes || []).flatMap((t) => t.items)];
    for (const n of names) { const a = all.find((x) => x.title.includes(n)); if (a) return a; }
    const tg = (S.tg?.items || []).filter((x) => x.d === today());
    for (const n of names) { const a = tg.find((x) => x.title.includes(n)); if (a) return { title: a.title, url: a.src || a.url }; }
    return null;
  }
  function alertsNow() {
    if (!snaps().length) return [];
    if (!S.alertCache) S.alertCache = Radar.alerts(S.day, S.themes);
    return S.alertCache;
  }
  const KIND = { top: "1위", second: "2위", in: "유입", up: "상한가" };
  const alertList = (A, n) => A.length ? `<ul class="al">${A.slice(-n).reverse().map((a) => `<li><b class="num">${esc(a.t)}</b> <span class="pill k-${a.kind}">${KIND[a.kind]}</span> ${esc(a.text)}</li>`).join("")}</ul>` : '<div class="mu">아직 알림이 없습니다</div>';
  const loading = '<div class="empty">불러오는 중…</div>';
  const noData = () => `<div class="empty">아직 장중 데이터가 없습니다.<br>PC 수집기(run.bat)가 켜져 있는지 확인하세요.</div>`;

  // ── 머리: 상태·거래대금 띠 ──
  function status() {
    const el = $("#st"); if (!el) return;
    const ls = lastSnap(), live = isLive() && ls && nowHM() <= "15:40" && toMin(nowHM()) - toMin(ls.t) < 10;
    const hd = histDays();
    el.className = "st" + (live ? " live" : "");
    el.lastElementChild.textContent = live ? `장중 ${ls.t}` : hd.length ? `${fmtD(hd[hd.length - 1])} 장마감 반영` : ls ? `${fmtD(S.day.date)} ${ls.t}` : "데이터 대기";
    document.querySelectorAll(".hb").forEach((b) => b.classList.toggle("on", b.dataset.p === S.tab));
  }
  function topAmt() { const l = lastSnap(); return l ? l.s.filter((r) => !ETF.test(r[1])).sort((a, b) => b[3] - a[3]).slice(0, 10) : []; }
  function ticker() {
    const T = topAmt(), el = $("#tk"); if (!el) return;
    if (!T.length) { el.innerHTML = ""; return; }
    const i = S.tkI % T.length, r = T[i];
    el.innerHTML = `<div class="tkb" id="tkb"><span class="lb">거래대금</span><span class="rk">${i + 1}</span><span class="nm">${esc(r[1])}</span><span class="r"><span class="mu num">${won(r[3])}</span>${pct(r[2], 1)}<span class="mu">${S.tkOpen ? "▴" : "▾"}</span></span></div>`
      + (S.tkOpen ? `<div class="tkl">${T.map((x, j) => `<div><b>${j + 1}</b>${nlink(x[0], x[1])}<span class="r"><span class="mu num">${won(x[3])}</span>${pct(x[2], 1)}</span></div>`).join("")}</div>` : "");
    $("#tkb").onclick = () => { S.tkOpen = !S.tkOpen; ticker(); };
  }

  // ── 그래프 ──
  // lines: [{pts:[[분,값]], color, name, dash, label}], opt: {h, zero, zeroLabel, area:{pts,color}}
  function bigChart(lines, opt = {}) {
    const W = 600, H = opt.h || 260, m0 = opt.m0 ?? 540, m1 = opt.m1 ?? 930, pad = 12, TK = opt.ticks || [540, 630, 720, 810, 930];
    const all = lines.flatMap((l) => l.pts.map((p) => p[1]));
    if (!all.length) return '<div class="empty">데이터 없음</div>';
    let lo = Math.min(...all), hi = Math.max(...all);
    if (opt.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const sp = (hi - lo) || 1; lo -= sp * 0.08; hi += sp * 0.08;
    const X = (m) => ((Math.max(m0, Math.min(m1, m)) - m0) / (m1 - m0)) * W, Y = (v) => pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad);
    const grid = TK.map((m) => `<line x1="${X(m)}" x2="${X(m)}" y1="0" y2="${H}" class="gl" vector-effect="non-scaling-stroke"/>`).join("");
    let area = "";
    if (opt.area?.pts?.length > 1) {
      const a = opt.area.pts, alo = Math.min(...a.map((p) => p[1])), ahi = Math.max(...a.map((p) => p[1])), as = (ahi - alo) || 1;
      const AY = (v) => H - 4 - ((v - alo) / as) * (H * 0.45);
      area = `<path d="M${X(a[0][0])},${H} ${a.map((p) => `L${X(p[0]).toFixed(1)},${AY(p[1]).toFixed(1)}`).join(" ")} L${X(a[a.length - 1][0])},${H}Z" fill="${opt.area.color}" opacity=".16"/>`;
    }
    const zero = opt.zero ? `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="zl" vector-effect="non-scaling-stroke"/>` : "";
    const ls = lines.filter((l) => l.pts.length).map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="${l.w || 3}" ${l.dash ? 'stroke-dasharray="7 6"' : ""} stroke-linejoin="round" vector-effect="non-scaling-stroke" points="${l.pts.map((p) => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ")}"/>`).join("");
    const tags = lines.filter((l) => l.pts.length && l.label != null).map((l) => ({ y: Y(l.pts[l.pts.length - 1][1]) / H * 100, l })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 12) tags[i].y = tags[i - 1].y + 12;
    const dots = lines.filter((l) => l.pts.length).map((l) => { const p = l.pts[l.pts.length - 1]; return `<div style="position:absolute;left:${X(p[0]) / W * 100}%;top:${Y(p[1]) / H * 100}%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:${l.color}"></div>`; }).join("");
    const zl = opt.zero && opt.zeroLabel ? `<div class="el mu" style="top:${Y(0) / H * 100}%;font-size:15px">${opt.zeroLabel}</div>` : "";
    return `<div class="ch" style="height:${H}px"><div style="position:relative;height:100%"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">${grid}${area}${zero}${ls}</svg>${dots}</div>
      ${tags.map((t) => `<div class="el" style="top:${t.y}%;color:${t.l.color}">${t.l.label}</div>`).join("")}${zl}</div>
      <div class="ax">${TK.map((m) => `<span>${Radar.minToT(m)}</span>`).join("")}</div>`;
  }
  function spark(pts, color, w = 150, h = 24) {
    if (!pts || pts.length < 2) return "";
    const v = pts.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v), sp = (hi - lo) || 1;
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline fill="none" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${pts.map((p, i) => (i / (pts.length - 1) * w).toFixed(1) + "," + (h - 2 - (p[1] - lo) / sp * (h - 4)).toFixed(1)).join(" ")}"/></svg>`;
  }
  function lineChart(lines, opt = {}) {
    const W = 600, H = opt.h || 150, m0 = 540, m1 = 930, pad = 4;
    const all = lines.flatMap((l) => l.pts.map((p) => p[1]));
    if (!all.length) return '<div class="mu">데이터 없음</div>';
    let lo = Math.min(...all), hi = Math.max(...all);
    if (opt.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const sp = hi - lo || 1;
    const X = (m) => ((Math.max(m0, Math.min(m1, m)) - m0) / (m1 - m0)) * W, Y = (v) => H - pad - ((v - lo) / sp) * (H - 2 * pad);
    const grid = [600, 660, 720, 780, 840, 900].map((m) => `<line x1="${X(m)}" x2="${X(m)}" y1="0" y2="${H}" class="gl" vector-effect="non-scaling-stroke"/>`).join("");
    const zero = opt.zero ? `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="zl" vector-effect="non-scaling-stroke"/>` : "";
    const ls = lines.map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="2" vector-effect="non-scaling-stroke" points="${l.pts.map((p) => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ")}"/>`).join("");
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">${grid}${zero}${ls}</svg><div class="axis"><span>9시</span><span>10</span><span>11</span><span>12</span><span>13</span><span>14</span><span>15</span></div>`;
  }

  // ── 오늘 기록(장중엔 실시간 계산) ──
  function liveEntry() {
    if (!snaps().length) return null;
    const R = Radar.build(S.day, S.themes, {});
    if (!R) return null;
    const last = lastSnap(), seen = new Set(), feats = [];
    const amtOf = new Map(last.s.concat(last.up || []).map((r) => [r[0], r[3]]));
    for (const r of [...(S.day.limits || []), ...last.s, ...(last.up || [])]) {
      if (seen.has(r[0]) || ETF.test(r[1])) continue;
      const amt = amtOf.get(r[0]);
      if (r[2] >= 29.5 || (r[2] >= 15 && amt >= 300)) { seen.add(r[0]); feats.push([r[0], r[1], r[2], amt ?? null]); }
    }
    feats.sort((a, b) => b[2] - a[2]);
    return { live: true, t: R.t,
      themes: R.themes.slice(0, 6).map((g) => [g.name, g.sum, g.stocks.slice(0, 6).map((s) => [s.code, s.name, s.rate, s.amt])]),
      patterns: Object.fromEntries(Object.entries(R.patterns).map(([k, v]) => [k, v.map((x) => [x.code, x.name, x.rate, x.amt])])),
      pmIn: R.pmIn.slice(0, 10).map((s) => [s.code, s.name, s.rate, s.aft]),
      feats, highs: (S.day.highs || []).map((h) => [h[0], h[1], h[2], amtOf.get(h[0]) ?? null]),
      idx: lastOf("idx"), inv: lastOf("inv"), alerts: alertsNow() };
  }
  function dayEntry(ds) {
    if (S.day && S.day.date === ds && snaps().some((s) => s.t >= "09:00")) return liveEntry() || S.hist?.days?.[ds];
    return S.hist?.days?.[ds] || null;
  }

  // ══ 일정: 직접 넣은 것(data/events.js) + 자동 수집(event-data) + 옵션만기일 계산 ══
  function expiries(y) {
    const out = [];
    for (let m = 0; m < 12; m++) {
      const q = m % 3 === 2, ym = `${y}-${String(m + 1).padStart(2, "0")}`;
      const nth = (wd, n) => { const d = new Date(Date.UTC(y, m, 1)); const off = (wd - d.getUTCDay() + 7) % 7; return `${ym}-${String(1 + off + (n - 1) * 7).padStart(2, "0")}`; };
      out.push({ date: nth(4, 2), time: "15:20", title: q ? "선물·옵션 동시만기(네 마녀의 날)" : "코스피200 옵션만기", cat: "index", hot: q });
      out.push({ date: nth(5, 3), title: q ? "미국 쿼드러플 위칭(선물·옵션 동시만기)" : "미국 옵션만기", cat: "index", hot: q });
    }
    return out;
  }
  let _evKey = "", _ev = [];
  function allEvents() {
    const auto = S.evAuto?.items || [], k = auto.length + "|" + (window.EVENTS || []).length;
    if (k === _evKey) return _ev;
    const y = +today().slice(0, 4), seen = new Set();
    _ev = [...(window.EVENTS || []), ...auto, ...expiries(y - 1), ...expiries(y), ...expiries(y + 1)]
      .filter((e) => { const id = e.date + "|" + e.title; return !seen.has(id) && seen.add(id); })
      .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
    _evKey = k;
    return _ev;
  }

  // ══ 1분시황 ══
  function compress() {
    // 12시 이전 거래대금 1,500억↑ + 장중 고가 +15%↑
    const sn = snaps().filter((s) => s.t >= "09:00" && s.t <= "12:00"), noon = sn[sn.length - 1];
    if (!noon) return "";
    const st = stats(), last = lastSnap(), now = new Map(last.s.concat(last.up || []).map((r) => [r[0], r]));
    const R = Radar.build(S.day, S.themes, {}), thOf = new Map();
    for (const g of R?.themes || []) for (const x of g.stocks) thOf.set(x.code, g.name);
    const rows = noon.s.concat(noon.up || []).filter((r) => r[3] >= 1500 && !ETF.test(r[1]) && (st.get(r[0])?.hiR || 0) >= 15)
      .map((r) => ({ r: now.get(r[0]) || r, hi: st.get(r[0]).hiR, th: thOf.get(r[0]) || "개별" })).sort((a, b) => b.r[3] - a.r[3]);
    const seen = new Set(), U = rows.filter((x) => !seen.has(x.r[0]) && seen.add(x.r[0]));
    return `<div class="sh"><h2>1초 종목압축</h2>${isLive() ? '<span class="pill hot">장중</span>' : ""}<span class="mu num">${esc(last.t)}</span></div>
      <div class="card cmp"><span class="rule">12시 이전 거래대금 1,500억↑ + 고가 +15%↑</span>
      ${U.map((x) => `<div class="row"><b class="th">${esc(x.th)}</b><span>${nlink(x.r[0], x.r[1])}${newsIcon(x.r[1])}</span>${pct(x.r[2], 1)}<span class="sub hi">고가 +${x.hi.toFixed(1)}%</span><span class="num">${won(x.r[3])}</span></div>`).join("") || '<div class="row mu">조건에 맞는 종목이 아직 없습니다</div>'}
      <div class="sub" style="margin-top:6px">1분마다 갱신 · 키움 시세 기준 · 참고용이며 투자 권유가 아닙니다</div></div>`;
  }
  function briefCards(E, ds, live) {
    const I = E?.idx, V = E?.inv, cards = [];
    const when = live ? `${fmtD(ds)} 장중 ${E.t}` : `${fmtD(ds)} 장마감`;
    if (I) cards.push(`<div class="bc c0"><span class="k">${when}</span><h4>${["k", "q"].filter((k) => I[k]).map((k) => `${k === "k" ? "코스피" : "코스닥"} ${I[k][1] > 0 ? "+" : ""}${I[k][1].toFixed(2)}%`).join(", ")}</h4>
      ${["k", "q"].filter((k) => I[k]).map((k) => `<div class="l"><span>${k === "k" ? "코스피" : "코스닥"} ${fx(I[k][0])}</span><span>대금 ${won(I[k][2])}</span></div><div class="l"><span>상승 ${I[k][3]} · 하락 ${I[k][4]}</span><span>상한가 ${I[k][5]}</span></div>`).join("")}<span class="ft">수급노트 1분 시황</span></div>`);
    if (V?.k) cards.push(`<div class="bc c1"><span class="k">투자자 수급 · 억원</span><h4>${V.k.f > 0 && V.k.o > 0 ? "외국인·기관 동반 순매수" : V.k.f < 0 && V.k.o < 0 ? "외국인·기관 동반 순매도" : V.k.f > 0 ? "외국인 순매수, 기관 순매도" : "기관 순매수, 외국인 순매도"}</h4>
      ${["k", "q"].filter((k) => V[k]).map((k) => `<div class="l"><span>${k === "k" ? "코스피" : "코스닥"}</span><span>외 ${won(V[k].f)} · 기 ${won(V[k].o)} · 개 ${won(V[k].i)}</span></div>`).join("")}<span class="ft">장중 잠정치</span></div>`);
    const T = E?.themes || [];
    if (T.length) cards.push(`<div class="bc c2"><span class="k">돈 몰린 테마</span><h4>${esc(T[0][0])}${T[1] ? ", " + esc(T[1][0]) : ""}에 돈이 몰렸다</h4>
      ${T.slice(0, 4).map((t) => `<div class="l"><span>${esc(t[0])} · ${esc(t[2][0]?.[1] || "")} ${t[2][0] ? (t[2][0][2] > 0 ? "+" : "") + t[2][0][2].toFixed(1) + "%" : ""}</span><span>${won(t[1])}</span></div>`).join("")}<span class="ft">테마 대금 = 2%↑ 종목 거래대금 합</span></div>`);
    const F = E?.feats || [];
    if (F.length) cards.push(`<div class="bc c3"><span class="k">특징주</span><h4>상한가·급등 ${F.length}종목</h4>
      ${F.slice(0, 6).map((f) => `<div class="l"><span>${esc(f[1])}</span><span>${f[2] >= 29.5 ? "상한가" : "+" + f[2].toFixed(1) + "%"}${f[3] ? " · " + won(f[3]) : ""}</span></div>`).join("")}<span class="ft">상한가 · 15%↑ & 대금 300억↑</span></div>`);
    const P = E?.patterns || {};
    const pn = [1, 2, 3, 4].filter((k) => (P[k] || []).length);
    if (pn.length) cards.push(`<div class="bc c4"><span class="k">수급 패턴</span><h4>${Radar.NAMES[pn[0]]} ${P[pn[0]].length}종목</h4>
      ${pn.map((k) => `<div class="l"><span>${k}. ${Radar.NAMES[k]}</span><span>${(P[k] || []).slice(0, 2).map((x) => esc(Array.isArray(x) ? x[1] : x)).join(", ")}</span></div>`).join("")}<span class="ft">거래대금 증가분 × 가격 방향 추정</span></div>`);
    const ev = allEvents().filter((e) => e.date === today() || (e.until && e.date <= today() && today() <= e.until));
    if (ev.length) cards.push(`<div class="bc c5"><span class="k">${fmtD(today())} 일정</span><h4>${esc(ev[0].title)}</h4>${ev.slice(1, 6).map((e) => `<div class="l"><span>${esc(e.title)}</span><span>${esc(e.time || "")}</span></div>`).join("")}<span class="ft">일정이슈 탭에서 전체 보기</span></div>`);
    return cards.length ? `<div class="cards">${cards.join("")}</div>` : '<div class="card mu">장이 열리거나 장 마감 기록이 쌓이면 자동으로 만들어집니다.</div>';
  }
  function mktCards() {
    const M = S.mkt?.items || [], I = lastOf("idx");
    const kq = (k, n, sym) => {
      const it = M.find((x) => x.sym === sym);
      if (I?.[k] && isLive()) return { n, v: I[k][0], c: I[k][1], d: I[k][0] - I[k][0] / (1 + I[k][1] / 100), pts: series("idx", (x) => x[k]?.[0]) };
      return it ? { n, v: it.price, c: it.chg, d: it.prev ? it.price - it.prev : null, pts: it.pts } : null;
    };
    const L = [kq("k", "코스피", "^KS11"), kq("q", "코스닥", "^KQ11"), ...M.filter((x) => !["^KS11", "^KQ11"].includes(x.sym)).map((x) => ({ n: x.name, v: x.price, c: x.chg, d: x.prev ? x.price - x.prev : null, pts: x.pts }))].filter(Boolean);
    if (!L.length) return "";
    return `<div class="sh"><h2>시장 지표</h2><span class="r">${esc(S.mkt?.updated || "")} 기준 · 지연 시세</span></div>
      <div class="mks">${L.map((x) => `<div class="mkc"><div class="n">${esc(x.n)}</div><div class="v num">${fx(x.v)}</div><div class="c">${arrow(x.c)} <span class="mu num">${x.d != null ? (x.d > 0 ? "+" : "") + fx(x.d) : ""}</span></div>${spark(x.pts, x.c >= 0 ? "var(--up)" : "var(--dn)")}</div>`).join("")}</div>`;
  }
  function moneyFlow(E, ds, live) {
    const F = S.mkt?.filter || [], I = E?.idx;
    const past = Object.entries(S.hist?.days || {}).filter(([d, x]) => d < ds && x.idx).slice(-20).map(([, x]) => x);
    const el = live ? Math.max(0.05, Math.min(1, (toMin(E.t) - 540) / 390)) : 1;
    const amt = (k) => {
      if (!I?.[k]) return "";
      const n = k === "k" ? "코스피" : "코스닥";
      if (past.length < 3) return `<div>${n} <b>${won(I[k][2])}</b></div>`;
      const r = I[k][2] / (past.reduce((s, x) => s + (x.idx[k]?.[2] || 0), 0) / past.length * el);
      return `<div>${n} <b>${won(I[k][2])}</b> <span class="mu">평소 ${r.toFixed(1)}배</span> <span class="pill ${r >= 1.2 ? "hot" : r < 0.8 ? "br" : "ok"}">${r >= 1.2 ? "많음" : r < 0.8 ? "적음" : "보통"}</span></div>`;
    };
    const last = live ? lastSnap() : null, big5 = last ? last.s.filter((r) => r[3] >= 5000 && !ETF.test(r[1])).length : null;
    const T = (E?.themes || []).slice(0, 3);
    const fg = (S.mkt?.macro || []).find((m) => m.name === "공포탐욕지수");
    const feat = S.news?.feat?.[0];
    const g = (n) => F.find((x) => x.name === n), gs = (n) => g(n) ? `${n} <b class="${g(n).gap >= 0 ? "up" : "dn"}">${g(n).gap >= 0 ? "+" : ""}${g(n).gap.toFixed(1)}%</b>` : "";
    const below = ["나스닥", "S&P500", "코스피", "코스닥"].filter((n) => g(n) && g(n).gap < 0);
    return `<div class="sh"><h2>돈의 흐름</h2><span class="r">${fmtD(ds)}${live ? " " + E.t : ""}</span></div>
      <div class="card flow">
        ${F.length ? `<div class="it"><b>시장 필터 <span class="sub">20일선 대비</span></b><div><span>${[gs("코스피"), gs("코스닥")].filter(Boolean).join(", ")}</span><span>${[gs("나스닥"), gs("S&P500")].filter(Boolean).join(", ")}</span>${below.length ? `<span class="warn">⚠ ${below.join("·")} 20일선 이탈 주의</span>` : '<span style="color:var(--ok);font-weight:700">주요 지수 모두 20일선 위</span>'}</div></div>` : ""}
        ${I ? `<div class="it"><b>돈의 양</b><div>${amt("k")}${amt("q")}${big5 != null ? `<div class="mu">5000억↑ 종목 ${big5}개</div>` : ""}${past.length < 3 ? '<div class="sub">장 마감 기록이 3일 쌓이면 평소 대비 배수를 표시합니다</div>' : ""}</div></div>` : ""}
        ${T.length ? `<div class="it"><b>돈의 방향</b><div>${T.map((t, i) => `<div><span style="color:${PAL[i]}">●</span> ${esc(t[0])} → ${t[2][0] ? nlink(t[2][0][0], t[2][0][1]) + " " + pct(t[2][0][2], 1) : ""} <span class="mu">${won(t[1])}</span></div>`).join("")}</div></div>` : ""}
        <div class="it"><b>돈의 심리</b><div>${feat ? `<div><a href="${esc(feat.url)}" target="_blank" rel="noopener">${esc(feat.title)}</a> <span class="pill">자동</span></div>` : ""}${fg ? `<div>미국 공포탐욕 <b class="${fg.value < 45 ? "dn" : fg.value > 55 ? "up" : ""}">${fg.value} ${fg.value < 25 ? "극단적 공포" : fg.value < 45 ? "공포" : fg.value <= 55 ? "중립" : fg.value <= 75 ? "탐욕" : "극단적 탐욕"}</b></div>` : '<div class="mu">지표 대기</div>'}</div></div>
      </div>`;
  }
  // 오늘 밤 미국장(프리·본장·애프터, 시간외 포함 현재가) — market.json night
  function nightUS() {
    const N = S.mkt?.night;
    if (!N?.items?.length) return "";
    const kh = +new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 13);
    if (kh >= 10 && kh < 17) return ""; // 한국 장중엔 숨김(전일 미장 카드가 대신)
    const ewy = N.items.find((x) => x.sym === "EWY");
    const row = (x) => `<div class="row"><span>${esc(x.name)} <span class="mu" style="font-size:12px">${esc(x.sym)}</span></span><span class="r">${x.pts?.length > 2 ? `<span style="display:inline-block;width:70px;height:20px;vertical-align:middle">${spark(x.pts.map((p, i) => [i, p[1]]), x.chg >= 0 ? "var(--up)" : "var(--dn)", 70, 20)}</span>` : ""}<span class="mu num">${fx(x.price, 2)}</span>${pct(x.chg)}</span></div>`;
    return `<div class="sh"><h2>오늘 밤 미국장</h2><span class="pill ${N.ses === "정규장" ? "hot" : ""}">${esc(N.ses)}</span><span class="r mu" style="font-size:12px">${esc(S.mkt.updated || "")} 갱신 · 전일 종가 대비(시간외 포함)</span></div>
      <div class="card">${ewy ? `<div class="mu" style="font-size:13px;margin-bottom:6px">한국 ETF(EWY)는 미국에서 거래되는 한국 대형주 묶음이라 내일 코스피 방향을 가늠하는 데 씁니다: <b>${pct(ewy.chg)}</b></div>` : ""}
      <div class="g2"><div>${N.items.slice(0, 4).map(row).join("")}</div><div>${N.items.slice(4).map(row).join("")}</div></div></div>`;
  }
  function brief() {
    once("hist", "history-data", "history.json", { days: {} });
    once("news", "news-data", "news.json", { themes: [] });
    once("dart", "dart-data", "dart.json", { items: [] });
    once("evAuto", "event-data", "events.json", { items: [] });
    const live = isLive(), [pd, P] = prevDay(live ? S.day.date : today() + "z");
    const E = live ? liveEntry() : P, ds = live ? S.day.date : pd;
    const N = S.news, mats = (N?.themes || []).flatMap((t) => t.items).filter((x) => (x.labels || []).length).sort((a, b) => b.labels.length - a.labels.length || (b.n || 1) - (a.n || 1)).slice(0, 5);
    const [yd, Y] = live ? prevDay(S.day.date) : [pd, P];
    const ev = allEvents().filter((e) => e.date === today() || (e.until && e.date <= today() && today() <= e.until));
    const us = S.mkt?.us, mac = S.mkt?.macro || [];
    const D = (S.dart?.items || []).filter((x) => x.date === today() && x.kind === "수주");
    let h = live ? compress() : "";
    h += `<div class="sh"><h2>오늘의 1분 시황</h2><span class="pill br">${E ? (live ? `${fmtD(ds)} 장중` : `${fmtD(ds)} 장마감`) : "대기"}</span>${D.length ? `<a class="pill hot" href="#dart">오늘 수주 공시 ${D.length}건</a>` : ""}</div>${briefCards(E, ds, live)}`;
    h += mktCards();
    if (E) h += moneyFlow(E, ds, live);
    h += `<div class="g2">
      <div><div class="sh"><h2>오늘의 재료</h2><a class="r" href="#news">전체 보기 ›</a></div><div class="card news2"><ul>${mats.map((n) => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${n.labels.map((l) => `<span class="lb lb-${l}">${l}</span>`).join("")}<span>${esc(n.press || "")}</span></div></li>`).join("") || '<li class="mu">재료 라벨이 붙은 기사가 아직 없습니다(기록이 하루 이상 쌓이면 붙습니다)</li>'}</ul></div></div>
      <div><div class="sh"><h2>전일 주도테마·주도주</h2><span class="r">${yd ? fmtD(yd) : ""}</span></div><div class="card">${(Y?.themes || []).slice(0, 4).map((t, i) => `<div class="row"><span style="color:${PAL[i]}">●</span> ${esc(t[0])} <span class="pill y">주도${i + 1}</span> ${t[2][0] ? nlink(t[2][0][0], t[2][0][1]) + " " + pct(t[2][0][2], 1) : ""}<span class="r num">${won(t[2][0]?.[3])}</span></div>`).join("") || '<span class="mu">장 마감 기록 대기</span>'}</div>
        <div class="card" style="margin-top:12px">${ev.map((e) => `<div class="row"><span class="mu">오늘</span> <b>${esc(e.title)}</b><span class="r mu">${esc(e.time || "")}</span></div>`).join("") || '<span class="mu">오늘 등록된 일정이 없습니다</span>'}</div></div></div>`;
    h += nightUS();
    if (us?.sect?.length) {
      const krw = (S.mkt.items || []).find((x) => x.sym === "KRW=X")?.price || 1400;
      h += `<div class="sh"><h2>전일 미장</h2><span class="r">${us.day ? fmtD(us.day) + " 마감" : ""}</span></div>
      <div class="card"><div class="g2"><div><h3>강한 섹터</h3>${us.sect.slice(0, 3).map((s) => `<div class="row">${esc(s.name)}<span class="r"><span class="mu">${esc(s.sym)}</span>${pct(s.chg)}</span></div>`).join("")}
        <h3 style="margin-top:12px">약한 섹터</h3>${us.sect.slice(-2).reverse().map((s) => `<div class="row">${esc(s.name)}<span class="r"><span class="mu">${esc(s.sym)}</span>${pct(s.chg)}</span></div>`).join("")}</div>
        <div><h3>특징 종목 <span class="sub">+7%↑ · 거래대금순</span></h3>${(us.movers || []).slice(0, 6).map((m) => `<div class="row"><b>${esc(m.sym)}</b> <span class="pill">${esc(m.sec)}</span> <span class="mu" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:140px">${esc(m.name)}</span><span class="r"><span class="mu num">${(m.value * krw / 1e12).toFixed(1)}조</span>${pct(m.chg)}</span></div>`).join("") || '<span class="mu">+7% 넘게 오른 종목 없음</span>'}</div></div></div>`;
    }
    if (mac.length) h += `<div class="sh"><h2>매크로 한눈에</h2><span class="r">${esc(S.mkt.updated)} 기준</span></div><div class="card"><h3>위험 지표</h3><div class="mac">${mac.slice(0, S.macMore ? 99 : 4).map((m) => `<div><div class="n">${esc(m.name)}</div><div class="v num">${m.name === "공포탐욕지수" ? m.value + '<span class="mu" style="font-size:12px">/100점</span>' : fx(m.value, m.value > 1000 ? 0 : 2) + (m.unit === "%" ? "%" : "")}</div><div class="c">${m.rating ? `<b class="${m.value < 45 ? "dn" : "up"}">${esc(m.rating.toUpperCase())}</b>` : m.diff != null ? `<span class="mu">${m.diff > 0 ? "▲" : "▼"}${Math.abs(m.diff)}bp · ${esc(m.date || "")}</span>` : arrow(m.chg)}</div></div>`).join("")}</div>
      ${mac.length > 4 ? `<button class="more" id="macm">${S.macMore ? "접기 ▴" : mac.length - 4 + "개 더보기 ▾"}</button>` : ""}</div>`;
    if (live) h += `<div class="sh"><h2>레이더 알림</h2><a class="r" href="#radar">주도테마 ›</a></div><div class="card">${alertList(alertsNow(), 10)}</div>`;
    setTimeout(() => { const b = $("#macm"); if (b) b.onclick = () => { S.macMore = !S.macMore; render(); }; });
    return h;
  }

  // ══ 지수·수급 ══
  const INV = [["f", "외국인"], ["o", "기관계"], ["i", "개인"], ["e", "기타법인"], ["sc", "금융투자"], ["iv", "투신"], ["pn", "연기금"], ["pe", "사모펀드"], ["ins", "보험"], ["bk", "은행"], ["jn", "기타금융"], ["na", "국가"]];
  function flow() {
    if (!snaps().length) return noData();
    const ses = S.ses || (snaps().slice(-1)[0].nx && snaps().slice(-1)[0].t >= "15:30" ? "nxt" : "krx");
    setTimeout(() => document.querySelectorAll("[data-ses]").forEach((b) => b.onclick = () => { S.ses = b.dataset.ses; render(); }));
    const sesBar = `<div class="sesb"><span class="seg"><button data-ses="krx" class="${ses === "krx" ? "on" : ""}">정규장 (KRX+NXT)</button><button data-ses="nxt" class="${ses === "nxt" ? "on" : ""}">넥스트 프리·애프터</button></span></div>`;
    if (ses === "nxt") return sesBar + nxtView();
    return sesBar + flowKrx();
  }
  // 넥스트레이드 프리(08:00~08:50)·애프터(15:30~20:00). 값은 NXT 하루 누적 → 애프터는 15:30 값을 빼서 그 시간대만
  function nxtView() {
    const all = snaps().filter((s) => s.nx), k = S.mk, n = k === "k" ? "코스피" : "코스닥";
    setTimeout(() => document.querySelectorAll("[data-mk]").forEach((b) => b.onclick = () => { S.mk = b.dataset.mk; render(); }));
    const mkBar = `<span class="seg red"><button data-mk="k" class="${k === "k" ? "on" : ""}">코스피</button><button data-mk="q" class="${k === "q" ? "on" : ""}">코스닥</button></span>`;
    if (!all.length) return `<div class="card mu">넥스트레이드 기록이 아직 없습니다. 프리마켓(08:00~08:50)과 애프터마켓(15:30~20:00)에 PC 수집기가 1분마다 받습니다.</div>`;
    const aft = all.filter((s) => s.t >= "15:30"), pre = all.filter((s) => s.t < "09:00");
    const which = S.nxS || (aft.length ? "aft" : "pre"), L = which === "aft" ? aft : pre;
    setTimeout(() => document.querySelectorAll("[data-nxs]").forEach((b) => b.onclick = () => { S.nxS = b.dataset.nxs; render(); }));
    const sBar = `<span class="seg"><button data-nxs="pre" class="${which === "pre" ? "on" : ""}">프리 08:00~08:50</button><button data-nxs="aft" class="${which === "aft" ? "on" : ""}">애프터 15:30~20:00</button></span>`;
    if (!L.length) return `<div class="sh"><h2 style="font-size:16px">${fmtD(S.day.date)} 넥스트레이드</h2><span class="r">${sBar}</span></div><div class="card mu">이 시간대 기록이 아직 없습니다.</div>`;
    const base = which === "aft" ? L[0] : null, last = L[L.length - 1];
    const bAmt = new Map((base?.nx.s || []).map((r) => [r[0], r[3]]));
    const rows = (last.nx.s || []).map((r) => ({ r, a: which === "aft" ? r[3] - (bAmt.get(r[0]) ?? 0) : r[3] })).filter((x) => x.a > 0.5).sort((a, b) => b.a - a.a).slice(0, 20);
    const invAt = (s) => s.nx.inv?.[k], b0 = base ? invAt(base) : null, cur = invAt(last);
    const dv = (v, c) => v ? v[c] - (b0?.[c] ?? 0) : null;
    const IC2 = [["i", "개인", "#f06a1d"], ["f", "외국인", "#2a6de0"], ["o", "기관", "#10a37f"]];
    const lines = IC2.map(([c, nm, col]) => ({ name: nm, color: col, pts: L.filter((s) => invAt(s)).map((s) => [toMin(s.t), dv(invAt(s), c)]), label: cur ? sgn(dv(cur, c)) : null }));
    const rng = which === "aft" ? { m0: 930, m1: 1200, ticks: [930, 1020, 1110, 1200] } : { m0: 480, m1: 530, ticks: [480, 505, 530] };
    return `<div class="sh"><h2 style="font-size:16px">${fmtD(S.day.date)} 넥스트레이드 <span class="mu" style="font-size:12px">${esc(last.t)} 기준</span></h2><span class="r">${sBar} ${mkBar}</span></div>
      <div class="sh"><h2>${n} 투자자 순매수 (${which === "aft" ? "애프터마켓" : "프리마켓"})</h2><span class="sub">NXT만 · 누적 · 억원${which === "aft" ? ` · ${esc(base.t)} 기준 증가분` : ""}</span></div>
      ${which === "aft" && base.t > "15:35" ? `<div class="card mu" style="font-size:13px">오늘은 ${esc(base.t)}부터 기록돼 그 이후 증가분만 보입니다. 15:30부터 수집기가 켜져 있으면 애프터 전체가 잡힙니다.</div>` : ""}
      <div class="card">${cur ? `<div class="lg">${lines.map((l) => `<span><i style="background:${l.color}"></i>${l.name}</span>`).join("")}</div>${bigChart(lines, { zero: true, zeroLabel: "0", h: 240, ...rng })}` : '<div class="mu">NXT 투자자 순매수를 받지 못했습니다(키움이 이 시간대 NXT 투자자 집계를 안 줄 수 있음).</div>'}</div>
      <div class="sh"><h2>NXT 거래대금 상위</h2><span class="sub">${which === "aft" ? "15:30 이후 거래대금" : "프리마켓 거래대금"} · 등락률은 전일 종가 대비</span></div>
      <div class="card">${rows.map((x, i) => `<div class="row"><b class="mu num" style="width:22px">${i + 1}</b>${nlink(x.r[0], x.r[1])}${newsIcon(x.r[1])}<span class="r">${pct(x.r[2])}<span class="mu num">${fx(x.r[4], 0)}</span><span class="num">${won(x.a)}</span></span></div>`).join("") || '<div class="mu">거래 없음</div>'}</div>
      <p class="desc">지수는 정규장(KRX)에서만 계산돼 넥스트 프리·애프터마켓에는 없습니다. 투자자 순매수는 키움 업종별 투자자(NXT) 잠정치입니다.</p>`;
  }
  function flowKrx() {
    const k = S.mk, n = k === "k" ? "코스피" : "코스닥", I = lastOf("idx"), V = lastOf("inv"), last = lastSnap();
    const nq = (S.mkt?.items || []).find((x) => x.sym === "NQ=F");
    const nqPts = nq?.prev && nq.pts ? nq.pts.map(([em, v]) => { const d = new Date((em + 540) * 60000); return [d.toISOString().slice(0, 10), d.getUTCHours() * 60 + d.getUTCMinutes(), v]; }).filter((p) => p[0] === S.day.date && p[1] >= 540 && p[1] <= 935).map((p) => [p[1], (p[2] / nq.prev - 1) * 100]) : [];
    const idxP = series("idx", (x) => x[k]?.[1]);
    const cur = I?.[k], diff = cur ? cur[0] - cur[0] / (1 + cur[1] / 100) : null;
    const lines = [{ name: n, color: "var(--up)", pts: idxP, label: cur ? `${cur[1] > 0 ? "+" : ""}${cur[1].toFixed(2)}%` : null }];
    if (nqPts.length > 1) lines.push({ name: "나스닥선물", color: "#9aa0ab", dash: true, w: 2.5, pts: nqPts, label: `${nqPts[nqPts.length - 1][1] > 0 ? "+" : ""}${nqPts[nqPts.length - 1][1].toFixed(2)}%` });
    const IC2 = [["i", "개인", "#f06a1d"], ["f", "외국인", "#2a6de0"], ["o", "기관", "#10a37f"]];
    const inv = IC2.map(([c, nm, col]) => ({ name: nm, color: col, pts: series("inv", (x) => x[k]?.[c]), label: V?.[k] ? (V[k][c] > 0 ? "+" : "") + Math.round(V[k][c]).toLocaleString() : null }));
    setTimeout(() => document.querySelectorAll("[data-mk]").forEach((b) => b.onclick = () => { S.mk = b.dataset.mk; render(); }));
    return `<div class="sh"><h2 style="font-size:16px">${fmtD(S.day.date)} <span class="mu" style="font-size:12px">${esc(last.t)} 기준</span></h2><span class="r"><span class="seg red"><button data-mk="k" class="${k === "k" ? "on" : ""}">코스피</button><button data-mk="q" class="${k === "q" ? "on" : ""}">코스닥</button></span></span></div>
      <div class="sh" style="margin-top:6px"><h2>${n} 지수</h2>${cur ? `<span class="big num">${fx(cur[0])}</span> <b>${arrow(cur[1])} <span class="${diff > 0 ? "up" : "dn"} num">${diff > 0 ? "+" : ""}${fx(diff)}</span></b>` : ""}</div>
      <div class="card">${nq ? `<div class="sub" style="margin-bottom:4px">나스닥선물 ${arrow(nq.chg)}</div>` : ""}<div class="lg">${lines.map((l) => `<span><i style="background:${l.color}"></i>${esc(l.name)}</span>`).join("")}<span style="margin-left:auto">전일 대비 %</span></div>
        ${bigChart(lines, { zero: true, zeroLabel: "전일", h: 280 })}
        ${cur ? `<div class="sub" style="margin-top:8px">상승 ${cur[3]} · 하락 ${cur[4]} · 상한가 ${cur[5]} · 하한가 ${cur[6]} · 거래대금 ${won(cur[2])}</div>` : ""}</div>
      <div class="sh"><h2>투자자별 순매수 흐름</h2><span class="sub">누적 · 단위 억원</span></div>
      <div class="card"><div class="lg">${inv.map((l) => `<span><i style="background:${l.color}"></i>${l.name}</span>`).join("")}<span><i style="background:#bbb;height:8px"></i>${n}</span></div>
        ${bigChart(inv, { zero: true, zeroLabel: "0", h: 280, area: { pts: series("idx", (x) => x[k]?.[0]), color: "#8d8d8d" } })}</div>
      <div class="sh"><h2>투자자 12종</h2><span class="sub">${n} · 억원 · 장중 잠정치</span></div>
      <div class="card">${V?.[k] ? `<div class="g2"><table>${INV.slice(0, 6).filter(([c]) => V[k][c] != null).map(([c, nm]) => `<tr><td>${nm}</td><td class="r">${sgn(V[k][c])}</td></tr>`).join("")}</table><table>${INV.slice(6).filter(([c]) => V[k][c] != null).map(([c, nm]) => `<tr><td>${nm}</td><td class="r">${sgn(V[k][c])}</td></tr>`).join("")}</table></div>` : '<span class="mu">수급 데이터 없음</span>'}</div>
      <p class="desc">키움 업종별 투자자 순매수(장중 잠정치). 장 마감 뒤 확정치와 다를 수 있습니다. 나스닥선물은 Yahoo 지연 시세.</p>`;
  }

  // ══ 주도테마 ══
  function themeHist(codes, upto) {
    const B = Math.floor((toMin("15:30") - 540) / 30) + 1, last = new Array(B).fill(null), amt = new Map();
    for (const s of snaps()) {
      if (s.t < "09:00" || s.t > upto) continue;
      for (const r of s.s.concat(s.up || [])) if (codes.has(r[0])) amt.set(r[0], r[3]);
      let tot = 0; for (const v of amt.values()) tot += v;
      last[Math.min(B - 1, Math.floor((toMin(s.t) - 540) / 30))] = tot;
    }
    let prev = 0; const out = [];
    for (let i = 0; i < B; i++) { if (last[i] == null) { out.push(null); continue; } out.push(Math.max(0, last[i] - prev)); prev = last[i]; }
    return out;
  }
  function histSvg(v, color) {
    const W = 130, H = 22, n = v.length, bw = W / n, hi = Math.max(1, ...v.filter((x) => x != null));
    let lastI = -1; v.forEach((x, i) => { if (x != null) lastI = i; });
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${v.map((x, i) => x == null ? `<rect x="${i * bw + 1}" y="${H - 1.5}" width="${bw - 2}" height="1.5" fill="${color}" opacity=".25"/>` : `<rect x="${i * bw + 1}" y="${H - Math.max(1.5, x / hi * H)}" width="${bw - 2}" height="${Math.max(1.5, x / hi * H)}" fill="${color}" opacity="${i === lastI ? 1 : 0.35}"/>`).join("")}</svg>`;
  }
  function streak(name, ds) {
    let n = 1;
    for (const d of histDays().filter((x) => x < ds).reverse()) { if ((S.hist.days[d].themes || []).some((t) => t[0] === name)) n++; else break; }
    return n;
  }
  // 테마 간 자금 이동: ① 최근 30분 들어오는/빠지는 테마 막대 ② 테마별 누적 순유입 선 ③ 이동 신호 ④ (접힘) 30분 표
  function rotationView(t) {
    const R = Radar.rotation(S.day, S.themes, { t }), F = Radar.rotation(S.day, S.themes, { t, step: 10 });
    if (!R || !R.themes.length || !F) return "";
    const fmt = (v) => (v > 0 ? "+" : "") + Math.round(v).toLocaleString() + "억";
    // ① 최근 30분(10분 구간 3개)
    const rec = F.themes.map((g) => ({ name: g.name, v: g.net.slice(-3).reduce((a, b) => a + b, 0) }));
    const ins = rec.filter((x) => x.v >= 30).sort((a, b) => b.v - a.v).slice(0, 5), outs = rec.filter((x) => x.v <= -30).sort((a, b) => a.v - b.v).slice(0, 5);
    const bm = Math.max(1, ...ins.map((x) => x.v), ...outs.map((x) => -x.v));
    const bars = (L, up) => L.map((x) => `<div class="rb2"><span class="n">${esc(x.name)}</span><span class="b"><i style="width:${Math.max(4, Math.abs(x.v) / bm * 100)}%;background:var(${up ? "--up" : "--dn"})"></i></span><b class="${up ? "up" : "dn"} num">${fmt(x.v)}</b></div>`).join("") || '<div class="mu" style="padding:8px 0">뚜렷한 곳 없음</div>';
    // ② 테마별 누적 순유입 작은 그래프(테마마다 자기 크기에 맞춤). 0선 위는 빨강, 아래는 파랑
    const TL = F.themes.slice(0, 8);
    const mini = (g) => {
      let c = 0; const cv = g.net.map((v) => (c += v));
      const W = 300, H = 44, lo = Math.min(0, ...cv), hi = Math.max(0, ...cv), sp = hi - lo || 1;
      const X = (k) => (k + 1) / 39 * W, Y = (v) => 2 + (hi - v) / sp * (H - 4), z = Y(0);
      const pts = cv.map((v, k) => X(k).toFixed(1) + "," + Y(v).toFixed(1)).join(" ");
      const area = `M${X(0)},${z} L${pts.replace(/ /g, " L")} L${X(cv.length - 1)},${z} Z`;
      const id = "rc" + Math.abs([...g.name].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7));
      const grid = [60, 120, 180, 240, 300, 360].map((m) => `<line x1="${m / 10 / 39 * W}" x2="${m / 10 / 39 * W}" y1="0" y2="${H}" class="gl"/>`).join("");
      return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="rmini"><defs><clipPath id="${id}u"><rect x="0" y="0" width="${W}" height="${z}"/></clipPath><clipPath id="${id}d"><rect x="0" y="${z}" width="${W}" height="${H - z}"/></clipPath></defs>${grid}
        <path d="${area}" fill="var(--up)" opacity=".18" clip-path="url(#${id}u)"/><path d="${area}" fill="var(--dn)" opacity=".18" clip-path="url(#${id}d)"/>
        <line x1="0" x2="${W}" y1="${z}" y2="${z}" stroke="var(--mu)" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>
        <polyline points="${pts}" fill="none" stroke="${cv[cv.length - 1] >= 0 ? "var(--up)" : "var(--dn)"}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
    };
    const svg = `<div class="rrow rh"><span></span><span class="tx">${[9, 10, 11, 12, 13, 14, 15].map((h) => `<em style="position:absolute;left:${((h - 9) * 60 / 390 * 100).toFixed(1)}%;${h > 9 ? "transform:translateX(-50%);" : ""}font-style:normal;font-size:11px;color:var(--mu);white-space:nowrap">${h}시</em>`).join("")}</span><span class="r">누적</span></div>` +
      TL.map((g) => { const tot = g.net.reduce((a, b) => a + b, 0); return `<div class="rrow"><b>${esc(g.name)}</b>${mini(g)}<span class="r num ${tot >= 0 ? "up" : "dn"}">${fmt(tot)}</span></div>`; }).join("");
    // ③ 이동 신호
    const mv = R.moves.slice().reverse().map((m) => `<div class="mvc"><span class="tm num">${Radar.minToT(m.b)}</span><b class="dn">${esc(m.from.name)}</b><span class="ar">➜</span><b class="up">${esc(m.to.name)}</b></div>`).join("");
    // ④ 30분 표
    const TH = R.themes.slice(0, 10), mx = Math.max(1, ...TH.flatMap((g) => g.net.map(Math.abs)));
    const cell = (v) => { const a = Math.min(1, Math.abs(v) / mx) * 0.85 + (Math.abs(v) >= 50 ? 0.08 : 0);
      return `<td class="num" style="background:${v > 0 ? `rgba(224,40,58,${a.toFixed(2)})` : `rgba(42,109,224,${a.toFixed(2)})`};color:${a > 0.5 ? "#fff" : "var(--tx)"}">${Math.abs(v) >= 50 ? (v > 0 ? "+" : "") + Math.round(v).toLocaleString() : ""}</td>`; };
    const tbl = `<table class="hm"><tr><th></th>${R.bins.map((m) => `<th>${Radar.minToT(m)}</th>`).join("")}<th>합계</th></tr>${TH.map((g) => `<tr><th class="nm">${esc(g.name)}</th>${g.net.map(cell).join("")}<td class="num tot ${g.sum > 0 ? "up" : "dn"}">${g.sum > 0 ? "+" : ""}${Math.round(g.sum).toLocaleString()}</td></tr>`).join("")}</table>`;
    return `<div class="sh" style="margin-top:26px"><h2>테마 간 자금 이동</h2><span class="r sub">${esc(t)} 기준 · 순유입 추정</span></div>
      <div class="card">
        <h3>최근 30분, 돈이 어디로?</h3>
        <div class="g2 rio"><div><div class="sub up" style="font-weight:700;margin-bottom:4px">▲ 들어오는 테마</div>${bars(ins, true)}</div><div><div class="sub dn" style="font-weight:700;margin-bottom:4px">▼ 빠지는 테마</div>${bars(outs, false)}</div></div>
        ${mv ? `<h3 style="margin-top:16px">오늘의 자금 이동</h3><div class="mvl">${mv}</div>` : ""}
        <h3 style="margin-top:16px">테마별 하루 흐름 <span class="sub">선이 오르는 구간 = 돈이 들어온 시간, 내리는 구간 = 빠진 시간 (테마마다 크기 따로 맞춤)</span></h3>
        <div class="rrows">${svg}</div>
        <details style="margin-top:10px"><summary class="sub">30분 구간별 숫자표 보기</summary><div class="hmw" style="margin-top:8px">${tbl}</div></details>
        <div class="sub" style="margin-top:8px">오르며 거래된 대금은 유입, 내리며 거래된 대금은 이탈로 센 추정치입니다. 실제로 A테마를 판 돈이 B테마로 갔는지는 알 수 없습니다.</div>
      </div>`;
  }
  // ══ 일별 테마 순환(12월~, rotation-data) ══
  function dayRotation() {
    once("rot", "rotation-data", "rotation.json", { days: {} });
    const D0 = Object.entries(S.rot?.days || {}).sort((a, b) => a[0].localeCompare(b[0]));
    const head = `<div class="sh rdh" style="margin-top:30px"><div><small>DAILY ROTATION</small><h2>일별 테마 순환</h2></div><span class="r mu" style="font-size:12px">장 마감 기준 · 테마 안 거래대금 가중 등락률</span></div>`;
    if (!D0.length) return head + '<div class="card mu">일별 테마 기록을 불러오는 중이거나 아직 없습니다. 매일 장 마감 뒤(15:45·18:15) 갱신됩니다.</div>';
    // 기간 전체 대금 순으로 테마 색 고정 → 날짜가 바뀌어도 같은 테마는 같은 색
    const tot = new Map(); for (const [, d] of D0) for (const t of d.th) tot.set(t[0], (tot.get(t[0]) || 0) + t[1]);
    const ord = [...tot].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    const tc = (nm) => { const i = ord.indexOf(nm); return i < PAL.length ? PAL[i] : `hsl(${(i * 47) % 360} 45% 50%)`; };
    const ok = (t) => t[1] >= 300 && t[4] >= 3; // 대금 300억↑ · 3종목↑ 테마만 강약 비교
    const strong = (d) => d.th.filter(ok).sort((a, b) => b[2] - a[2]);
    const chip = (t) => `<span class="rt" style="--c:${tc(t[0])}"><i></i>${esc(t[0])} ${pct(t[2], 1)}</span>`;
    const ixs = (d) => d.idx?.k ? `<span class="ix ${d.idx.k[1] >= 1 ? "u" : d.idx.k[1] <= -1 ? "d" : ""}">코스피 ${pct(d.idx.k[1], 1)} · 코스닥 ${pct(d.idx.q?.[1], 1)}</span>` : "";
    setTimeout(() => document.querySelectorAll("[data-rotd]").forEach((b) => b.onclick = () => { S.rotD = S.rotD === b.dataset.rotd ? null : b.dataset.rotd; render(); }));
    const days = D0.slice().reverse().slice(0, 20).map(([D, d]) => {
      const L = strong(d), open = S.rotD === D;
      const det = open ? `<div class="rdet">${L.slice(0, 5).map((t) => `<div class="rdt"><b style="color:${tc(t[0])}">${esc(t[0])}</b> <span class="mu">${pct(t[2], 1)} · 상승 ${t[3]}/${t[4]} · ${won(t[1])}</span><div>${t[5].slice(0, 5).map((x) => `${nlink(x[0], x[1])} ${pct(x[2], 1)}`).join(" · ")}</div></div>`).join("")}
        ${L.length > 5 ? `<div class="rdt"><b class="mu">약세</b> ${L.slice(-3).reverse().map((t) => `${esc(t[0])} ${pct(t[2], 1)}`).join(" · ")}</div>` : ""}</div>` : "";
      return `<div class="rday${open ? " on" : ""}" data-rotd="${D}"><div class="rdh2"><b>${fmtD(D)}</b>${ixs(d)}${(S.rot.updated || "").slice(0, 10) === D && (S.rot.updated || "").slice(11) < "18:00" ? `<span class="pill">${esc(S.rot.updated.slice(11))} 잠정</span>` : ""}<span class="r mu">${open ? "접기" : "종목 보기"}</span></div><div class="rchips">${L.slice(0, 5).map(chip).join("")}${L.length > 5 ? `<span class="mu" style="font-size:12px;align-self:center">약세 ${L.slice(-2).reverse().map((t) => `${esc(t[0])} ${pct(t[2], 1)}`).join(", ")}</span>` : ""}</div>${det}</div>`;
    }).join("");
    // 국면별: 코스피 +1%↑ 상승일 / −1%↓ 하락일에 테마 평균 등락
    const ph = (f) => { const ds = D0.filter(([, d]) => d.idx?.k && f(d.idx.k[1])), m = new Map(); for (const [, d] of ds) for (const t of d.th.filter(ok)) (m.get(t[0]) || m.set(t[0], []).get(t[0])).push(t[2]); return { n: ds.length, L: [...m].filter(([, v]) => v.length >= Math.max(1, Math.ceil(ds.length / 2))).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]).sort((a, b) => b[1] - a[1]) }; };
    const up = ph((r) => r >= 1), dn = ph((r) => r <= -1);
    const phCard = (nm, P) => `<div class="card"><h3>${nm} <span class="mu" style="font-weight:400">${P.n}일</span></h3>${P.n ? `<div class="mu" style="font-size:12px;margin:4px 0">강한 테마</div>${P.L.slice(0, 5).map(([k, v]) => `<div class="row"><span class="rt" style="--c:${tc(k)}"><i></i>${esc(k)}</span><span class="r">${pct(v, 1)}</span></div>`).join("")}<div class="mu" style="font-size:12px;margin:8px 0 4px">약한 테마</div>${P.L.slice(-4).reverse().map(([k, v]) => `<div class="row"><span class="rt" style="--c:${tc(k)}"><i></i>${esc(k)}</span><span class="r">${pct(v, 1)}</span></div>`).join("")}` : '<div class="mu">해당하는 날이 아직 없습니다</div>'}</div>`;
    // 한눈에: 테마 × 날짜 (최근 12거래일)
    const cols = D0.slice(-12), rows = ord.filter((nm) => cols.some(([, d]) => d.th.some((t) => t[0] === nm && ok(t)))).slice(0, 14);
    const cell = (v) => v == null ? '<td class="hc"></td>' : `<td class="hc" style="background:${v > 0 ? `rgba(229,57,53,${Math.min(.85, v / 12 + .08)})` : `rgba(30,111,230,${Math.min(.85, -v / 12 + .08)})`};color:${Math.abs(v) > 6 ? "#fff" : "inherit"}">${v > 0 ? "+" : ""}${v.toFixed(0)}</td>`;
    const grid = `<div style="overflow-x:auto"><table class="hm2"><tr><td></td>${cols.map(([D, d]) => `<td class="hd2 ${d.idx?.k?.[1] >= 1 ? "up" : d.idx?.k?.[1] <= -1 ? "dn" : ""}">${+D.slice(8)}<br><small>${d.idx?.k ? (d.idx.k[1] > 0 ? "+" : "") + d.idx.k[1].toFixed(1) : ""}</small></td>`).join("")}</tr>
      ${rows.map((nm) => `<tr><td class="hn"><i style="background:${tc(nm)}"></i>${esc(nm)}</td>${cols.map(([, d]) => { const t = d.th.find((x) => x[0] === nm); return cell(t && ok(t) ? t[2] : null); }).join("")}</tr>`).join("")}</table></div>`;
    return head + `<div class="card rlist">${days}</div>
      <div class="g2" style="margin-top:12px">${phCard("코스피 +1% 이상 오른 날", up)}${phCard("코스피 −1% 이상 빠진 날", dn)}</div>
      <details class="card" style="margin-top:12px" open><summary>테마 × 날짜 한눈에 <span class="mu" style="font-weight:400">빨강 상승 · 파랑 하락 · 날짜 아래는 코스피 등락</span></summary>${grid}</details>
      <p class="desc">자체 테마표 종목을 Yahoo 일봉으로 집계(대금 300억·3종목 이상 테마만 비교). 같은 테마는 날짜가 바뀌어도 같은 색입니다. 날짜를 누르면 그날 테마 안에서 오른 종목이 나옵니다.</p>`;
  }
  function radar() {
    once("news", "news-data", "news.json", { themes: [] });
    once("hist", "history-data", "history.json", { days: {} });
    if (!snaps().length) return noData();
    const sn = snaps(), i = S.follow ? sn.length - 1 : Math.min(S.tIdx ?? sn.length - 1, sn.length - 1), t = sn[i].t;
    const R = Radar.build(S.day, S.themes, { t }), cur = sn[i];
    const col = new Map(R.themes.slice(0, 10).map((g, j) => [g.name, PAL[j]]));
    const thOf = new Map(); for (const g of R.themes) for (const x of g.stocks) thOf.set(x.code, g.name);
    const pool = new Map(); for (const r of cur.s.concat(cur.up || [])) if (!ETF.test(r[1]) && !pool.has(r[0])) pool.set(r[0], r);
    const top = [...pool.values()].filter((r) => S.rkBy === "amt" || r[3] >= 100).sort((a, b) => S.rkBy === "amt" ? b[3] - a[3] : b[2] - a[2]).slice(0, 20);
    // 순위표는 덜 오른 대형주도 자기 테마를 보여 줌(주도테마 배정 > 자체 분류 > 키움 테마)
    const fm = Radar.fixMap(S.themes);
    for (const r of top) if (!thOf.has(r[0])) { const th = Radar.themeOf(r[0], r[1], fm); if (th) thOf.set(r[0], th); }
    const cnt = new Map(); for (const r of top) { const th = thOf.get(r[0]); if (th) cnt.set(th, (cnt.get(th) || 0) + 1); }
    const cntL = [...cnt].sort((a, b) => b[1] - a[1]);
    const rcol = new Map(col); let pj = col.size;
    for (const [nm] of cntL) if (!rcol.has(nm)) rcol.set(nm, PAL[pj++ % PAL.length]);
    const chipC = (code) => { const c = rcol.get(thOf.get(code)); return c ? `background:color-mix(in srgb,${c} 16%,transparent)` : ""; };
    const key = S.rdBy === "in" ? "inflow" : S.rdBy === "pm" ? "aft" : "sum";
    const TH = R.themes.slice().sort((a, b) => (b[key] || 0) - (a[key] || 0)).slice(0, 16);
    const tot = R.themes.reduce((s, g) => s + g.sum, 0) || 1;
    const st = stats();
    const card = (g) => {
      const c = col.get(g.name) || "#8a8f99", rank = R.themes.indexOf(g);
      const n = newsFor(g.stocks.slice(0, 3).map((x) => x.name));
      const hv = themeHist(new Set(g.stocks.map((x) => x.code)), t), dd = streak(g.name, S.day.date);
      const rows = g.stocks.slice(0, 4).map((x) => { const s2 = st.get(x.code), lim = x.rate >= 29.5; return `<div class="ts${lim ? " lim" : ""}"><div class="a"><span>${nlink(x.code, x.name)}</span><span class="${x.rate > 0 ? "up" : "dn"} num">${lim ? "↑" : x.rate > 0 ? "+" : ""}${x.rate.toFixed(2)}%</span></div>
        <div class="b"><span class="${x.rate > 0 ? "up" : "dn"}">${lim && s2?.lim ? `<span class="mu">${s2.lim}</span>` : x.price ? fx(x.price, 0) : ""}</span><span class="num">${won(x.amt)}</span></div>${rangeBar(x.code, x.rate)}</div>`; }).join("");
      return `<div class="tc" style="--c:${c}"><div class="h">${rank < 10 ? `<span class="no">${String(rank + 1).padStart(2, "0")}</span>` : ""}<b>${esc(g.name)}</b>${rank === 0 ? '<span class="pill" style="background:var(--up);color:#fff">1위</span>' : ""}<span class="amt num">${won(g.sum)}</span></div>
        <div class="hs">${histSvg(hv, c)}${dd > 1 ? `<span class="dd">${dd}일째</span>` : ""}<span class="mu">30분 ${g.inflow != null ? "+" + won(g.inflow) : "-"}</span></div>
        ${n ? `<a class="nl" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : ""}${rows}${g.stocks.length > 4 ? `<div class="mo">+${g.stocks.length - 4}종목</div>` : ""}</div>`;
    };
    const A = alertsNow().filter((a) => a.t <= t);
    setTimeout(() => {
      document.querySelectorAll("[data-rk]").forEach((b) => b.onclick = () => { S.rkBy = b.dataset.rk; render(); });
      document.querySelectorAll("[data-rd]").forEach((b) => b.onclick = () => { S.rdBy = b.dataset.rd; render(); });
    });
    return `<div class="rkh">테마별 실시간 순위 <span class="num" style="font-weight:600;opacity:.8;font-size:13px">${esc(t)}</span><span class="seg"><button data-rk="rate" class="${S.rkBy === "rate" ? "on" : ""}">등락률</button><button data-rk="amt" class="${S.rkBy === "amt" ? "on" : ""}">거래대금</button></span></div>
      <div class="card" style="margin-top:8px"><div class="rkl">${top.map((r, j) => `<div><b>${j + 1}</b><span class="tg" style="${chipC(r[0])}">${nlink(r[0], r[1])}</span>${thOf.get(r[0]) ? `<small class="tgn">${esc(thOf.get(r[0]))}</small>` : ""}<span class="r">${S.rkBy === "amt" ? `<span class="mu num">${won(r[3])}</span> ` : ""}${pct(r[2], 1)}</span></div>`).join("")}</div>
        <div class="share">${cntL.map(([nm, v]) => `<i style="width:${v / top.length * 100}%;background:${rcol.get(nm)}"></i>`).join("")}</div>
        <div class="lgd">${cntL.map(([nm, v]) => `<span><i style="background:${rcol.get(nm)}"></i>${esc(nm)} ${v}</span>`).join("")}</div></div>
      <div class="sh rdh" style="margin-top:30px"><div><small>THEME RADAR</small><h2>실시간 주도테마</h2></div>${S.day.sample ? '<span class="pill">예시 데이터</span>' : ""}
        <span class="r"><span class="seg"><button data-rd="sum" class="${S.rdBy === "sum" ? "on" : ""}">누적 대금</button><button data-rd="in" class="${S.rdBy === "in" ? "on" : ""}">최근 30분</button><button data-rd="pm" class="${S.rdBy === "pm" ? "on" : ""}">14시 이후</button></span></span></div>
      <div class="tl"><input type="range" id="tr" min="0" max="${sn.length - 1}" value="${i}" aria-label="시각"><span class="t" id="tl">${esc(t)}</span>${S.follow ? '<span class="st live" style="padding:2px 8px"><i></i><span>실시간</span></span>' : '<span class="pill">다시보기</span>'}</div>
      <div class="share" style="height:10px">${R.themes.slice(0, 10).map((g) => `<i style="width:${g.sum / tot * 100}%;background:${col.get(g.name)}"></i>`).join("")}</div>
      <div class="lgd" style="margin-bottom:14px">${R.themes.slice(0, 6).map((g) => `<span><i style="background:${col.get(g.name)}"></i><b style="color:var(--tx)">${esc(g.name)}</b> ${(g.sum / tot * 100).toFixed(0)}%</span>`).join("")}</div>
      <div class="tgrid">${TH.map(card).join("") || '<div class="empty">2% 넘게 오른 테마가 아직 없습니다</div>'}</div>
      ${rotationView(t)}
      ${dayRotation()}
      <div class="g2" style="margin-top:6px">
        <div><div class="sh"><h2>레이더 알림</h2><span class="r">${A.length}건</span></div><div class="card">${alertList(A, 12)}</div></div>
        <div>${R.pmIn.length ? `<div class="sh"><h2>오후 유입</h2><span class="r">14:00 이후 대금 ${Radar.C.PM_IN}억↑</span></div><div class="card">${R.pmIn.slice(0, 10).map((x) => `<div class="row">${nlink(x.code, x.name)}${newsIcon(x.name)}<span class="r">${pct(x.rate)}<span class="num">+${won(x.aft)}</span></span></div>`).join("")}</div>` : ""}
          ${R.solo.length ? `<div class="sh"><h2>개별 이슈</h2></div><div class="card">${R.solo.slice(0, 10).map((x) => `<div class="row">${nlink(x.code, x.name)}${newsIcon(x.name)}<span class="r">${pct(x.rate)}<span class="mu num">${won(x.amt)}</span></span></div>`).join("")}</div>` : ""}
          ${R.big.length ? `<div class="sh"><h2>대형주</h2><span class="r">5% 미만 고대금</span></div><div class="card">${R.big.slice(0, 8).map((x) => `<div class="row">${nlink(x.code, x.name)}<span class="r">${pct(x.rate)}<span class="mu num">${won(x.amt)}</span></span></div>`).join("")}</div>` : ""}</div>
      </div>`;
  }
  function bindTime() {
    const r = $("#tr"); if (!r) return;
    r.oninput = () => { $("#tl").textContent = S.day.snaps[+r.value].t; };
    r.onchange = () => { S.tIdx = +r.value; S.follow = S.tIdx === S.day.snaps.length - 1; r.blur(); render(); };
  }

  // ══ 수급패턴 ══
  const DESC = {
    1: "10:30까지 들어온 돈(가격 오르며 붙은 대금)이 이후에도 70% 이상 남아 있음",
    2: "오전에 들어온 돈이 오후에 30% 넘게 빠졌다가 14:50 이후 다시 들어오며 끌어올림",
    3: "조용하던 종목에 13:00~14:50 돈이 들어왔다가 14:50 이후 던지는 물량이 나옴",
    4: "13:00 이후 가격이 직선에 가깝게 오르고, 오후 순유입이 쌓이며 고가 근처 유지",
  };
  function curve(cv) {
    if (!cv?.length) return "";
    const W = 300, H = 46, m0 = 540, m1 = 930;
    const ys = cv.map((p) => p.c), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), sp = hi - lo || 1;
    const X = (m) => ((m - m0) / (m1 - m0)) * W, Y = (v) => H - 3 - ((v - lo) / sp) * (H - 6);
    const marks = [630, 780, 890].map((m) => `<line x1="${X(m)}" x2="${X(m)}" y1="0" y2="${H}" class="gl" vector-effect="non-scaling-stroke"/>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${marks}<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="zl" vector-effect="non-scaling-stroke"/>
      <polyline fill="none" stroke="var(--br)" stroke-width="1.8" vector-effect="non-scaling-stroke" points="${cv.map((p) => X(p.m).toFixed(1) + "," + Y(p.c).toFixed(1)).join(" ")}"/></svg>`;
  }
  // 외국인·기관 장중 매매(키움 ka10063). fi[코드] = [외매수, 외매도, 외순, 기매수, 기매도, 기순, 외순금액억, 기순금액억]
  const qf = (n) => { const a = Math.abs(n); return (a >= 1e4 ? (a / 1e4).toFixed(a >= 1e5 ? 0 : 1) + "만" : a.toLocaleString()) + "주"; };
  function fiLine(code, full) {
    const v = S.day?.fi?.[code];
    if (!v) return "";
    const one = (lb, b, sl, n, amt) => `<div class="fi"><em>${lb}</em><b class="${n > 0 ? "up" : n < 0 ? "dn" : "mu"}">${n > 0 ? "+" : n < 0 ? "−" : ""}${qf(n)}</b>${amt ? `<span class="mu">${amt > 0 ? "+" : ""}${amt.toLocaleString()}억</span>` : ""}<span class="mu sm">매수 ${qf(b)} · 매도 ${qf(sl)}</span></div>`;
    return `<div class="fil">${one("외인", v[0], v[1], v[2], v[6])}${one("기관", v[3], v[4], v[5], v[7])}</div>`;
  }
  // ══ 외인·기관 순매수 상위 (키움 ka10063, 수집기가 5분마다) ══
  function inv() {
    if (!S.day) return noData();
    const V = S.day.ivr, mk = S.ivMk || "k", side = S.ivSide || "buy";
    setTimeout(() => {
      document.querySelectorAll("[data-ivm]").forEach((b) => b.onclick = () => { S.ivMk = b.dataset.ivm; render(); });
      document.querySelectorAll("[data-ivs]").forEach((b) => b.onclick = () => { S.ivSide = b.dataset.ivs; render(); });
    });
    const head = `<div class="sh rdh"><div><small>FOREIGN · INSTITUTION</small><h2>${fmtD(S.day.date)} 외인·기관 ${side === "buy" ? "순매수" : "순매도"} 상위</h2></div>
      <span class="r"><span class="seg"><button data-ivm="k" class="${mk === "k" ? "on" : ""}">코스피</button><button data-ivm="q" class="${mk === "q" ? "on" : ""}">코스닥</button></span>
      <span class="seg"><button data-ivs="buy" class="${side === "buy" ? "on" : ""}">순매수</button><button data-ivs="sell" class="${side === "sell" ? "on" : ""}">순매도</button></span></span></div>`;
    if (!V?.[mk]) return head + '<div class="card mu">아직 받은 외인·기관 매매가 없습니다. PC 수집기(run.bat)를 최신으로 다시 켜면 5분 안에 채워집니다.</div>';
    const F = V[mk].f?.[side] || [], O = V[mk].o?.[side] || [], BL = V[mk].both?.[side];
    const both = new Set(BL ? BL.map((x) => x[0]) : F.map((x) => x[0]).filter((c) => O.some((y) => y[0] === c)));
    const list = (L, who) => L.map((x, i) => `<div class="ivr${both.has(x[0]) ? " both" : ""}"><b class="no">${i + 1}</b>
        <div class="nm">${nlink(x[0], x[1])}${newsIcon(x[1])} ${pct(x[2], 1)}${both.has(x[0]) ? '<span class="pill hot">동반</span>' : ""}
          <div class="sub">매수 ${qf(x[5])} · 매도 ${qf(x[6])}</div></div>
        <div class="v"><b class="${x[4] > 0 ? "up" : "dn"} num">${x[4] > 0 ? "+" : ""}${Math.round(x[4]).toLocaleString()}억</b><div class="sub num">${x[3] > 0 ? "+" : "−"}${qf(x[3])}</div></div></div>`).join("") || '<div class="mu" style="padding:10px 0">없음</div>';
    const sg = (v) => `<b class="${v > 0 ? "up" : "dn"} num">${v > 0 ? "+" : ""}${r1(v)}억</b>`;
    const bothCard = BL ? `<div class="sh"><h2>외인·기관 동반 ${side === "buy" ? "순매수" : "순매도"}</h2><span class="r sub">시장 전체 · 두 금액 합 순 ${BL.length}종목</span></div>
      <div class="card" style="margin-bottom:14px">${BL.map((x, i) => `<div class="ivr bth"><b class="no">${i + 1}</b>
        <div class="nm">${nlink(x[0], x[1])}${newsIcon(x[1])} ${pct(x[2], 1)}</div>
        <div class="v2"><span><em>외인</em>${sg(x[4])}<span class="sub num">${x[3] > 0 ? "+" : "−"}${qf(x[3])}</span></span><span><em>기관</em>${sg(x[6])}<span class="sub num">${x[5] > 0 ? "+" : "−"}${qf(x[5])}</span></span></div></div>`).join("") || '<div class="mu" style="padding:10px 0">없음</div>'}</div>` : "";
    return head + bothCard + `
      <div class="g2"><div><div class="sh"><h2>외국인</h2><span class="r sub">순${side === "buy" ? "매수" : "매도"} 금액순</span></div><div class="card">${list(F)}</div></div>
      <div><div class="sh"><h2>기관</h2><span class="r sub">순${side === "buy" ? "매수" : "매도"} 금액순</span></div><div class="card">${list(O)}</div></div></div>
      <div class="sub" style="margin-top:8px">${esc(S.day.fiT || "")} 기준 · 키움 장중 투자자별 매매(ETF 제외). 외국인은 거래소 집계, 기관은 증권사 잠정 집계라 장 마감 뒤 확정치와 다를 수 있습니다.</div>`;
  }
  const JBN = { jbD: "탑다운 상위 3", jbR: "수급 잔류 상위 3", jbT: "대금 상위40 · 4항목 4점", jb: "종배 후보(새 점수 4점↑)", jbB: "외인·기관 동반 순매수", jbN: "고가 −1% 이내 마감(이전 묶음)", jbL: "주도테마 대장", jbO: "이전 방식 점수(3점↑)" };
  // 새 점수(v2) 이전 날짜의 jb 는 이전 방식 점수 → jbO 로 봄 (tools/score.mjs jbRows 와 같음)
  const jbRows = (d, k) => d.v === 2 ? d[k] || [] : k === "jb" ? [] : k === "jbO" ? (d.jbO?.length ? d.jbO : d.jb || []) : d[k] || [];
  const JBS = { jbD: "탑다운", jbR: "잔류", jbT: "상위40", jb: "종배", jbB: "동반", jbN: "고가", jbL: "대장", jbO: "이전" };
  const r1 = (v) => Math.abs(v) < 10 ? (+v).toFixed(1) : Math.round(v).toLocaleString();
  // 시장 판단: 나스닥 선물 −1% 이하 → 비중 절반 · 관심종목만 (1년: 선물 −1% 이하인 밤 → 다음날 코스피 시가 평균 −1.8%, 상관 0.61)
  function jbMarket() {
    const M = S.mkt?.items || [], nq = M.find((x) => x.sym === "NQ=F"), es = M.find((x) => x.sym === "ES=F");
    const bad = nq && nq.chg <= -1;
    const v = !nq ? ["pill", "선물 시세 대기"] : bad ? ["pill hot", "비중 절반 · 관심종목만"] : ["pill ok", "정상 진행"];
    return `<div class="jbm"><span class="${v[0]}">${v[1]}</span>
      ${nq ? `<span>나스닥 선물 ${pct(nq.chg)}</span>` : ""}${es ? `<span>S&amp;P 선물 ${pct(es.chg)}</span>` : ""}
      <span class="sub">${esc(S.mkt?.updated || "")} 지연 시세 · 나스닥 선물 −1% 이하면 종배 비중 절반 또는 관심종목만 걸고 다음날 눌림 매수</span></div>`;
  }
  // 장 분위기: 확정된 날의 종배 묶음(상위40 4점 → 없으면 종배 후보)을 규칙대로 팔았다면 날짜별 평균
  // 규칙 = 다음날 시가 +2%↑ 시가 매도 · 장중 +2% 찍으면 +2% · 못 찍으면 종가, 비용 0.25%
  function jbMood() {
    once("score", "history-data", "scores.json", { days: {} });
    const D = S.score?.days || {}, out = [];
    for (const d of Object.keys(D).sort()) {
      const L = (jbRows(D[d], "jbT").length ? jbRows(D[d], "jbT") : jbRows(D[d], "jb").length ? jbRows(D[d], "jb") : jbRows(D[d], "jbO")).filter((r) => r[2] && r[3] && r[7]);
      if (!L.length) continue;
      const pn = L.map((r) => { const o = (r[3] / r[2] - 1) * 100, h = (r[4] / r[2] - 1) * 100, c = (r[6] / r[2] - 1) * 100; return (o >= 2 ? o : h >= 2 ? 2 : c) - 0.25; });
      out.push([d, pn.reduce((a, b) => a + b, 0) / pn.length, L.filter((r) => r[4] / r[2] >= 1.02).length / L.length * 100]);
    }
    const W = out.slice(-20);
    if (!W.length) return "";
    const m = W.reduce((a, b) => a + b[1], 0) / W.length, hit = W.reduce((a, b) => a + b[2], 0) / W.length;
    return `<div class="jbmood"><div class="sub">장 분위기 · 최근 ${W.length}일 종배 성적 (빨강 = 다음날 번 날, 파랑 = 잃은 날)</div>
      <div class="bars">${W.map(([d, v]) => `<i class="${v > 0 ? "u" : "d"}" style="height:${Math.min(Math.abs(v) * 7, 22).toFixed(0)}px" title="${esc(fmtD(d))} ${v.toFixed(2)}%"></i>`).join("")}</div>
      <div class="sub">평균 규칙수익 ${pct(m)} · 다음날 +2% 터치 ${hit.toFixed(0)}%${W.length < 10 ? " · 아직 날짜가 적어 참고만" : ""}. 1년 검증에서 이 값으로 다음날을 맞히진 못했습니다(요즘 종배가 먹히는 장인지 보는 용도).</div></div>`;
  }
  // ══ 탑다운 종배(시장 → 섹터 → 종목, 상위 3) ══
  const TOPIT = [["kUp", "코스피 종가≥시가"], ["dual", "시장 쌍끌이"], ["us", "美 선물 양호"], ["lead1", "상위 2 테마"], ["rk", "테마 안 1~2위·대장"], ["inst", "기관 순매수"], ["strong", "+5%↑"], ["near", "강한 마감"], ["am", "장초반 유입"]];
  const TOPBD = [["wick", "윗꼬리"], ["hot", "과열"], ["vr10", "대금 10배↑"]];
  const GRADE = { "최우선": "g1", "후보": "g2", "약함": "g3" };
  // 비중 안내(참고 페이지 운영 원칙 12/19): 시장 좋고 대형주면 크게 · 시장 나쁘거나 헷지 섹터면 적게 · 손절은 보통 −3~4%
  // 헷지 섹터 = 12월 하락일에도 버틴 테마(notes/rotation.md): 지수와 따로 움직이지만 아침 단기 변동성이 커서 비중을 싣지 않음
  const HEDGE = /가상자산|초전도|핵융합|보안|양자/;
  const BIG = 10000; // 시가총액 1조(억 단위)↑ = 대형주
  function sizing(x, bad) {
    const cap = S.ref?.r?.[x.code]?.[7], big = cap != null ? cap >= BIG : null, hedge = HEDGE.test(x.th || "");
    const [cls, txt, why] = bad ? ["off", "비중 적게", "시장 약세 → 관심종목·다음날 눌림"] : hedge ? ["off", "비중 적게", "헷지 섹터 · 아침 변동 큼"]
      : big ? ["g1", "비중 크게", "시장 양호 + 대형주"] : ["g2", "비중 보통", big == null ? "시총 정보 없음" : "중소형주"];
    return `<span class="pill ${cls}" title="${esc(why)}">${txt}</span> <span class="sub">${esc(why)}${cap != null ? ` · 시총 ${won(cap)}` : ""} · 손절 ${big && !bad ? "−4%" : "−3%"}</span>`;
  }
  const RULEBOX = `<details class="card tpd"><summary><b>운영 원칙</b> <span class="sub">참고 페이지 12/19 수정판 요약</span></summary><div class="sub" style="line-height:1.7">
    · <b>순서</b>: 시장 → 섹터 → 종목. 종목·차트만 보지 않음<br>
    · <b>시장이 나쁠 때</b>(미국 선물 하락·국내 지수 약세): 종가베팅 대신 관심종목만 등록하고 다음날 눌림에서 잡기. 개별주·헷지 섹터는 지수와 따로 갈 수 있지만 시장 관심을 온몸으로 받을 때만<br>
    · <b>손절</b>: 보통 −3~4% 빠지면 비중을 줄이거나 정리. 종가베팅은 확률로 먹는 매매<br>
    · <b>비중</b>: 시장 좋고 대형주일 때 크게, 시장 나쁘고 헷지주가 대세일 때 적게. 헷지 섹터엔 강하게 싣지 않음(아침 변동성)<br>
    · 아래 '매도 규칙 시뮬레이션'에 −3%·−4% 손절 규칙 성적이 쌓입니다.</div></details>`;
  // NXT 애프터: 15:30 정규장 종가 대비 넥스트 최신가 (%)
  function nxAft(code) {
    const sn = snaps(); let close = null, nx = null, t = null;
    for (const x of sn) {
      if (x.t <= "15:30") { const r = x.s.concat(x.up || []).find((y) => y[0] === code); if (r?.[4]) close = r[4]; }
      else if (x.nx?.s) { const r = x.nx.s.find((y) => y[0] === code); if (r?.[4]) { nx = r[4]; t = x.t; } }
    }
    return close && nx ? { r: (nx / close - 1) * 100, t } : null;
  }
  // 🚨 시장경보 상자(투자경고·위험·단기과열 지정/예고, 매매정지 예고, 투자주의)
  const alBox = (al, zero) => al ? `<div class="alb${al.heavy ? "" : " lt"}">🚨 ${esc(al.label)}${zero && al.heavy ? " · 탑다운 0점" : ""}</div>` : "";
  const alNow = (code) => { once("alert", "alert-data", "alert.json", { a: {} }); return S.alert && S.day ? Radar.alertOf(S.alert, code, S.day.date) : null; };
  function topCard() {
    once("hist", "history-data", "history.json", { days: {} });
    once("ref", "ref-data", "ref.json", { r: null });
    once("evAuto", "event-data", "events.json", { items: [] });
    once("alert", "alert-data", "alert.json", { a: {} });
    if (!S.day || !S.ref) return "";
    const D = S.day.date, lt = snaps().slice(-1)[0]?.t || "", saved = S.hist?.days?.[D]?.top;
    const head = `<div class="sh"><h2>탑다운 종배</h2><span class="sub">시장 → 섹터 → 종목 · 상위 3종목</span></div>`;
    const recent = topRecent(D), first = snaps().find((x) => !x.bf)?.t || "", noReg = !snaps().some((x) => x.t >= "09:00" && x.t <= "15:20");
    let T = null;
    if (saved?.v === 2) T = { ...saved, themes: saved.themes.map(([name, sum, avg]) => ({ name, sum, avg })) };
    else if (lt >= "14:30" && !noReg) {
      const it = S.mkt?.night?.items || [], g = (sym) => it.find((x) => x.sym === sym)?.chg ?? null;
      const us = saved?.mkt?.nq != null ? { nq: saved.mkt.nq, es: saved.mkt.es } : { nq: g("NQ=F"), es: g("ES=F") };
      T = Radar.jongbaeTop(S.day, S.themes, { t: "15:20", ref: S.ref.r, us, kpts: S.mkt?.items?.find((x) => x.sym === "^KS11")?.pts, kw: (window.THEME_KW || []).map(([re, th]) => [new RegExp(re), th]), events: allEvents(), alerts: S.alert });
    }
    if (!T) return head + `<div class="card jbc"><div class="mu">${noReg && S.follow ? `오늘은 수집기가 <b>${esc(first)}</b>에 켜져서 장중 기록이 없어 종배를 계산할 수 없습니다. 오늘 안에 PC에서 <b>run_backfill.bat</b>을 실행하면 1분봉으로 장중 기록을 채웁니다(지수·투자자 수급은 못 채움).` : S.follow ? "14:30부터 계산하고 15:20 기준으로 굳힙니다." : "이 날은 탑다운 기록이 없습니다."}</div></div>` + recent;
    const m = T.mkt, sg = (v) => v == null ? "-" : pct(v);
    const rows = T.picks.map((x) => {
      const a = lt > "15:30" ? nxAft(x.code) : null;
      return `<div class="tpr"><b class="no">${x.rank}</b><div class="tpm">
        <div>${nlink(x.code, x.name)}${newsIcon(x.name)} <span class="mu">${esc(x.th)}</span> <span class="r"><span class="pill ${GRADE[x.grade]}">${x.grade} ${x.score}점</span></span></div>
        <div class="sub">${pct(x.rate)} · 대금 ${won(x.amt)}${x.inRank > 0 ? ` · 테마 안 등락 ${x.inRank}위` : ""}${x.am != null ? ` · 10시 ${pct(x.am)}` : ""}${x.hiGap != null ? ` · 고가 대비 ${(+x.hiGap).toFixed(1)}%` : ""}${a ? ` · 애프터 ${pct(a.r)} <span class="mu">(${esc(a.t)})</span>` : ""}</div>
        <div class="tg2">${TOPIT.map(([k, n]) => x.it[k] == null ? "" : `<span class="pill ${x.it[k] ? "ok" : "off"}">${n}</span>`).join("")}${TOPBD.filter(([k]) => x.bd[k]).map(([, n]) => `<span class="pill hot">${n} −1</span>`).join("")}${x.both ? '<span class="pill">외인·기관 동반 매수</span>' : ""}</div>
        <div>${sizing(x, T.bad)}</div>
        ${alBox(x.al, true)}
        ${x.ev?.length ? `<div class="sub">📅 ${x.ev.map((e) => `${esc(fmtD(e.date))} ${esc(e.title)}`).join(" · ")}</div>` : ""}</div></div>`;
    }).join("");
    return head + `<div class="card jbc">
      <div class="tpk">코스피 ${sg(m.k)}${m.ko != null && m.kc != null ? ` (시가 ${(+m.ko).toFixed(0)} → ${(+m.kc).toFixed(0)})` : ""} · 코스닥 ${sg(m.q)} · 나스닥100 선물 ${sg(m.nq)}${m.f != null ? ` · 코스피 외인 ${m.f > 0 ? "+" : ""}${Math.round(m.f)} / 기관 ${m.o > 0 ? "+" : ""}${Math.round(m.o)}억` : ""} <span class="mu">(${esc(T.t)} 기준${saved?.v === 2 ? "" : " · 실시간"})</span></div>
      ${T.bad ? `<div class="tpb">⚠️ ${esc((T.why || []).join(", ") || "시장 약세")} → <b>종가베팅 조심</b>. 관심종목만 등록하고 내일 <b>눌림</b>에서 잡는 방법도 있습니다.</div>` : '<div class="tpg">시장 양호 → 종가 매수 가능한 날</div>'}
      <div class="sub" style="margin:6px 0">주도 섹터: ${T.themes.map((g) => `<b>${esc(g.name)}</b> ${pct(g.avg)}`).join(" · ") || "-"}</div>
      ${rows || '<div class="mu" style="padding:8px 0">조건에 맞는 종목이 없습니다</div>'}
      <div class="sub" style="margin-top:6px">초록 = 맞는 항목(+1, 최고 9점: 시장 3 · 섹터 2 · 종목 4) · 빨강 = 감점(각 −1). 강한 마감 = 고가 대비 −5% 이내, 장초반 유입 = 10시에 이미 +3%↑. 테마 대장 = 상위 2개 테마의 대금 1위. 최우선 = 1위이면서 4점↑ · 후보 3점↑ · 약함 2점↓. 대상 = 대금 상위 5개 테마 + 그 밖에 +10%↑ 오른 종목, 대금 300억↑ · +2%~상한가 미만. 🚨 = 거래소 시장조치 공시(투자경고·위험·단기과열 지정 또는 지정예고 중이면 0점, 매매정지 예고·투자주의는 표시만). 지정예고 기간은 예고 다음 거래일부터 10거래일로 계산. 애프터 = 15:30 종가 대비 넥스트 가격. 참고용이며 수익을 보장하지 않습니다.</div></div>` + RULEBOX + recent;
  }
  // ══ 수급 잔류: 최근 종배 후보 중 오늘도 외인+기관 돈이 남아 있는 종목(15:30 종가 기준, 상위 3) ══
  function resCard() {
    once("hist", "history-data", "history.json", { days: {} });
    if (!S.day || !S.hist) return "";
    const D = S.day.date, lt = snaps().slice(-1)[0]?.t || "", saved = S.hist.days?.[D]?.res;
    const Z = saved || (lt >= "15:30" ? Radar.residue(S.day, S.hist, D) : null);
    const head = `<div class="sh"><h2>🧲 수급 잔류</h2><span class="sub">최근 7거래일 종배 후보 중 오늘도 돈이 남은 종목 · 상위 3</span></div>`;
    const all = Object.keys(S.hist.days || {}).sort(), md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    const rep = (L) => !L?.length ? "" : L.length > 1 && L.every((d, i) => !i || all.indexOf(d) === all.indexOf(L[i - 1]) + 1) ? `${md(L[0])}~${md(L[L.length - 1])} ${L.length}일 연속 후보` : `${L.map(md).join(", ")} 후보`;
    const sg = (v) => v == null ? "-" : `${v > 0 ? "+" : ""}${r1(v)}`;
    const rows = (Z?.picks || []).map((x, i) => `<div class="tpr"><b class="no">${i + 1}</b><div class="tpm">
        <div>${nlink(x.code, x.name)}${newsIcon(x.name)} <span class="mu">${esc(rep(x.dates))}</span> <span class="r">${pct(x.rate)}</span></div>
        ${alBox(x.al !== undefined ? x.al : alNow(x.code))}
        <div class="sub">후보일 종가 대비 ${pct(x.hold)} · 오늘 외인 ${sg(x.fnet)} / 기관 ${sg(x.onet)}억 · 대금 ${won(x.amt)} 중 수급 ${(+x.share).toFixed(1)}% · 하루 범위 위치 ${Math.round(x.pos * 100)}%</div></div></div>`).join("");
    const body = Z ? (rows || '<div class="mu" style="padding:8px 0">오늘은 조건에 맞는 종목이 없습니다</div>') : `<div class="mu">${S.follow ? "15:30 장 마감 뒤 계산합니다." : "이 날은 잔류 기록이 없습니다."}</div>`;
    return head + `<div class="card jbc">${Z ? `<div class="sub" style="margin-bottom:4px">${esc(Z.t)} 기준${saved ? "" : " · 실시간"} · 최근 후보 ${Z.n}종목 중</div>` : ""}${body}
      <div class="sub" style="margin-top:6px">조건 = ① 마지막 후보일 종가 대비 −3% 이내로 버팀 ② 오늘 외인+기관 순매수 합이 플러스(장중 잠정) ③ 하루 범위 위쪽 절반에서 마감(막판 투매 아님) ④ 대금 100억↑. 순위 = 거래대금 중 외인+기관 순매수 비중. 후보 = 탑다운 상위·대금 상위40 4점. 참고용이며 수익을 보장하지 않습니다.</div></div>` + resRecent(D);
  }
  function resRecent(D) {
    const days = Object.keys(S.hist.days || {}).filter((d) => d < D && S.hist.days[d].res?.picks?.length).sort().reverse().slice(0, 7);
    if (!days.length) return "";
    const res = (d, code) => { const r = (S.score?.days?.[d]?.jbR || []).find((x) => x[0] === code); return r?.[6] ? { o: ret(r[2], r[3]), h: ret(r[2], r[4]), c: ret(r[2], r[6]) } : null; };
    return `<details class="card" style="margin-top:10px"><summary>최근 수급 잔류 → 다음날 성적</summary>${days.map((d) => `<div class="tpd"><b>${esc(fmtD(d))}</b>
        <table><tr><td class="mu">종목</td><td class="r mu">시가</td><td class="r mu">고가</td><td class="r mu">종가</td></tr>${S.hist.days[d].res.picks.map((x) => { const r = res(d, x.code), nw = r ? null : nowR(x.code); return `<tr><td>${nlink(x.code, x.name)}</td><td class="r">${r ? pct(r.o) : "-"}</td><td class="r">${r ? pct(r.h) : "-"}</td><td class="r">${r ? `<b>${pct(r.c)}</b>` : nw != null ? `지금 ${pct(nw)}` : "대기"}</td></tr>`; }).join("")}</table></div>`).join("")}
      <div class="sub">그날 15:30 종가에 샀다면 다음날 시가·고가·종가(%). 지난 기록이며 앞으로의 수익을 보장하지 않습니다.</div></details>`;
  }
  // 최근 탑다운 후보 → 다음날 시가·고가·종가 (성적표 jbD)
  function topRecent(D) {
    if (!S.hist) return "";
    const days = Object.keys(S.hist.days || {}).filter((d) => d < D && S.hist.days[d].top).sort().reverse().slice(0, 7);
    if (!days.length) return "";
    const res = (d, code) => { const r = (S.score?.days?.[d]?.jbD || []).find((x) => x[0] === code); return r?.[6] ? { o: ret(r[2], r[3]), h: ret(r[2], r[4]), c: ret(r[2], r[6]) } : null; };
    return `<details class="card" style="margin-top:10px"><summary>최근 탑다운 후보 → 다음날 성적</summary>${days.map((d) => {
      const T = S.hist.days[d].top;
      return `<div class="tpd"><b>${esc(fmtD(d))}</b> <span class="mu">코스피 ${pct(T.mkt.k)} · 코스닥 ${pct(T.mkt.q)}${T.bad ? " · 시장 나쁨" : ""}</span>
        <table><tr><td class="mu">종목</td><td class="r mu">시가</td><td class="r mu">고가</td><td class="r mu">종가</td></tr>${T.picks.map((x) => { const r = res(d, x.code), nw = r ? null : nowR(x.code); return `<tr><td>${nlink(x.code, x.name)} <span class="pill ${GRADE[x.grade]}">${x.grade} ${x.score}</span></td><td class="r">${r ? pct(r.o) : "-"}</td><td class="r">${r ? pct(r.h) : "-"}</td><td class="r">${r ? `<b>${pct(r.c)}</b>` : nw != null ? `지금 ${pct(nw)}` : "대기"}</td></tr>`; }).join("")}</table></div>`;
    }).join("")}</details>`;
  }
  function jbCard() {
    if (!S.follow) return "";
    const lt = snaps().slice(-1)[0]?.t || "";
    const top = `<h3>오늘 종배 후보</h3>${jbMarket()}${jbMood()}`;
    if (lt < "14:30") return `<div class="card jbc">${top}<div class="mu">후보는 14:30부터 계산하고 15:20 기준으로 굳힙니다.</div></div>`;
    once("ref", "ref-data", "ref.json", { r: null });
    if (!S.ref) return `<div class="card jbc">${top}</div>`;
    const J = Radar.jongbae(S.day, S.themes, { t: "15:20", ref: S.ref.r });
    if (!J) return `<div class="card jbc">${top}</div>`;
    const tag = (on, txt, cls = "ok") => on ? `<span class="pill ${cls}">${txt}</span>` : "";
    const H = Radar.T40.HIT;
    const t40 = J.top40.filter((x) => x.upper || x.score >= 3).sort((a, b) => a.upper - b.upper || b.score - a.score || b.amt - a.amt).map((x) => `<div class="jbr${x.upper ? " lu" : ""}"><b class="sc num${x.score >= 4 && !x.upper ? " s4" : ""}">${x.upper ? "上" : x.score}</b>
      <div><div>${nlink(x.code, x.name)}${newsIcon(x.name)} ${pct(x.rate, 1)} <span class="mu num">${won(x.amt)}</span>${x.th ? ` <span class="mu">· ${esc(x.th)}</span>` : ""}
        <span class="sub">${x.upper ? "상한가 · 종가 매수 어려움" : `다음날 +2% 터치 ${H[x.score]}%`}</span></div>
      ${alBox(alNow(x.code))}<div class="tg2">${tag(x.f.r5, "상승 5%")}${tag(x.f.r10, "상승 10%")}${tag(x.f.v2, "대금 2배")}${tag(x.f.tr, x.f.trEst ? "20일선 위" : "단기추세")}</div></div></div>`).join("");
    const rows = J.cand.map((x) => `<div class="jbr"><b class="sc num">${x.score}</b>
      <div><div>${nlink(x.code, x.name)}${newsIcon(x.name)} ${pct(x.rate, 1)} <span class="mu num">${won(x.amt)}</span>${x.th ? ` <span class="mu">· ${esc(x.th)}</span>` : ""}</div>
      <div class="tg2">${tag(x.f.kq, "코스닥")}${tag(x.f.vr, `대금 ${x.x.vr?.toFixed(1)}배`)}${tag(x.f.mid, "등락 5~20%")}${tag(x.f.low, `종가 위치 ${Math.round(x.x.pos * 100)}%`)}${tag(x.f.wick, "윗꼬리")}${tag(x.f.hiC, "고가 마감 −2", "hot")}${tag(x.f.vr10, "대금 10배↑ −2", "hot")}${tag(x.f.hot, "과열 −2", "hot")}
        ${tag(x.f.both, `외인·기관 동반${x.fnet != null ? ` (${r1(x.fnet)} / ${r1(x.onet)}억)` : ""}`, "")}${tag(x.f.p1, "패턴1", "")}${tag(x.f.p4, "패턴4", "")}${tag(x.f.lead, "테마 대장", "")}</div></div></div>`).join("");
    return `<div class="card jbc">${top}
      <div class="jbh">대금 상위 40 · 4항목 점수 <span class="sub">${esc(J.t)} 기준 · 3점↑와 상한가만 표시</span></div>
      ${S.ref.r ? "" : '<div class="mu" style="margin-bottom:6px">아침 기준값(ref-data)을 아직 못 받아 대금 2배·단기추세를 빼고 계산했습니다.</div>'}
      ${t40 || '<div class="mu" style="padding:8px 0">3점 이상 종목이 없습니다</div>'}
      <div class="sub" style="margin-top:6px">점수 = 상승 5% · 상승 10% · 대금 20일 평균 2배 · 단기추세(20일선 위 + 최근 3일 중 2일 상승) 각 1점. 1년(1~8월, 9~12월) 두 기간 모두 일관되게 좋았던 것만 넣었습니다. 점수가 높을수록 다음날 +2% 터치 확률은 오르지만(9~12월 45% → 71%) 평균 수익은 0 근처라 손절을 같이 지켜야 합니다. 뉴스·테마 급락은 못 잡습니다.</div>
      <details class="jbold"><summary>기존 점수(코스닥·대금 배수·종가 위치) 4점↑ ${J.cand.length}종목</summary>
      ${rows || '<div class="mu" style="padding:8px 0">조건에 맞는 종목이 없습니다</div>'}
      ${J.upper.length ? `<div class="sub" style="margin-top:6px">상한가 ${J.upper.length}종목(${J.upper.slice(0, 5).map((x) => esc(x.name)).join(", ")}${J.upper.length > 5 ? " 등" : ""})은 종배 제외(급등은 뉴스 보고 판단).</div>` : ""}
      <div class="sub" style="margin-top:6px"><b style="color:var(--up)">빨간 꼬리표</b>가 붙은 종목은 피하기 · 회색 꼬리표는 참고만(점수 미반영). 1년 검증에서 거래대금 큰 추세주에는 '고가 마감 감점'이 맞지 않았습니다(시기에 따라 바뀜).</div></details></div>`;
  }
  // 새 종배 기준 승률표: data/jbstats.js(1년 역추적) + 사이트 실전 누적(scores.json 의 jbT)
  function jbWin() {
    const W = window.JB_STATS;
    if (!W) return "";
    const P = S.jwP || "all", PN = { all: "1년 전체", A: "1~8월 상승장", B: "9~12월 조정장", R: "최근 20일" };
    setTimeout(() => document.querySelectorAll("[data-jwp]").forEach((b) => b.onclick = () => { S.jwP = b.dataset.jwp; render(); }));
    const n2 = (v) => v == null ? "-" : `<span class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${v.toFixed(2)}</span>`;
    const wr = (v, base) => `<b class="${v >= base + 3 ? "up" : v <= base - 3 ? "dn" : ""}">${v}%</b>`;
    const all = W.score[P].all, b = all[1], b2 = all[2];
    const row = (lbl, r, cls = "") => r ? `<tr class="${cls}"><td>${lbl}</td><td class="r num">${r[0].toLocaleString()}</td><td class="r num">${wr(r[1], b)}</td><td class="r num">${wr(r[2], b2)}</td><td class="r num">${r[3]}%</td><td class="r num">${n2(r[4])}</td><td class="r num">${n2(r[6])}</td><td class="r num">${n2(r[7])}</td></tr>` : "";
    const head = `<tr class="th"><td></td><td class="r">건수</td><td class="r">승률</td><td class="r">+2% 터치</td><td class="r">+3% 터치</td><td class="r">시가</td><td class="r">종가</td><td class="r">규칙수익</td></tr>`;
    // 실전 누적: 사이트가 매일 15:20에 고른 4점(jbT) 다음날 결과
    once("score", "history-data", "scores.json", { days: {} });
    const L = Object.values(S.score?.days || {}).flatMap((d) => d.jbT || []).filter((r) => r[2] && r[3] && r[7]);
    const live = L.length ? (() => { const q = (a, c) => (a / c - 1) * 100, o = L.map((r) => q(r[3], r[2])), h = L.map((r) => q(r[4], r[2])), c = L.map((r) => q(r[6], r[2]));
      const m = (v) => v.reduce((a, x) => a + x, 0) / v.length, pn = L.map((r, i) => (o[i] >= 2 ? o[i] : h[i] >= 2 ? 2 : c[i]) - 0.25);
      return [L.length, Math.round(c.filter((v) => v > 0).length / L.length * 100), Math.round(h.filter((v) => v >= 2).length / L.length * 100), Math.round(h.filter((v) => v >= 3).length / L.length * 100), m(o), m(h), m(c), m(pn)]; })() : null;
    const IT = [["C_상승5", "상승 5%↑"], ["C_상승10", "상승 10%↑"], ["C_거래량2배", "거래량 2배↑"], ["C_단기추세", "단기추세"], ["C_신고가", "60일 신고가"], ["C_고가권", "고가권 마감(90%↑)"], ["C_윗꼬리작음", "윗꼬리 1% 미만"], ["C_정배열", "정배열"], ["C_섹터강세", "업종 평균 +1.5%↑"], ["N_과열", "과열(20일선 +30%↑)"], ["N_역배열", "역배열"]];
    return `<div class="sh"><h2>새 종배 기준 승률표</h2><span class="sub">대금 상위 40 · 4항목 점수 · 그날 종가에 샀다면 다음날 결과</span></div>
      <div class="card jbw"><div style="margin-bottom:8px"><span class="seg">${Object.entries(PN).map(([k, v]) => `<button data-jwp="${k}" class="${k === P ? "on" : ""}">${v}</button>`).join("")}</span></div>
      <div class="scroll"><table class="wt">${head}
        ${["0", "1", "2", "3", "4"].map((k) => row(k + "점", W.score[P][k], k === "4" ? "hl" : "")).join("")}
        ${row("3점 이상", W.score[P]["3+"], "sep")}${row("상한가(따로)", W.lu[P], "mu")}${row("전체(상한가 제외)", all, "sep")}
        ${live ? row(`실전 누적 4점 (사이트 기록)`, live, "sep hl") : ""}</table></div>
      <div class="sub" style="margin:8px 0 12px">승률 = 다음날 종가가 오늘 종가보다 높음 · 터치 = 다음날 장중 고가가 +2%/+3% 이상 · 시가·종가 = 평균(%) · 규칙수익 = 시가 +2%↑면 시가, 아니면 장중 +2%, 못 찍으면 종가 매도, 비용 0.25% 차감. ${PN[P]}: ${esc(W.range[0])}~${esc(W.range[1])} 중 해당 기간, 매일 오른 종목 거래대금 상위 40.${live ? "" : " 실전 누적 줄은 내일부터 생깁니다."}</div>
      <div class="g2"><div><b style="font-size:13px">항목별 (상한가 제외, 그 항목이 있을 때)</b><div class="scroll"><table class="wt">${head}${IT.map(([k, v]) => row(v, W.item[P][k])).join("")}</table></div></div>
      <div><b style="font-size:13px">4점 + 추가 조건</b><div class="scroll"><table class="wt">${head}${Object.entries(W.combo[P] || {}).map(([k, r]) => row(k, r)).join("")}</table></div></div></div>
      <div class="jbx" style="margin-top:10px"><b>읽는 법:</b> 점수가 높을수록 다음날 <b>장중에 +2~3%를 찍을 확률은 오르지만</b>(4점 약 70%), 종가까지 들고 가면 오히려 진 날이 많습니다(4점 승률 약 40%, 종가 평균 −1%대). 4점 종목은 <b>다음날 오전 강할 때 파는 종목</b>이지 들고 가는 종목이 아닙니다. 빨강/파랑 숫자는 전체 평균보다 3%p 이상 높음/낮음. 같은 데이터로 고르고 시험한 결과라 실제는 더 약할 수 있고, 건수가 적은 칸은 참고만 하세요.</div></div>`;
  }
  function pattern() {
    if (!snaps().length) return noData();
    const sn = snaps(), i = S.follow ? sn.length - 1 : Math.min(S.tIdx ?? sn.length - 1, sn.length - 1), t = sn[i].t, P = Radar.patterns(sn, t);
    setTimeout(() => { const d = document.getElementById("vx"); if (d) d.ontoggle = () => { S.vOpen = d.open; }; });
    return `<div class="sh rdh"><div><small>MONEY FLOW PATTERN</small><h2>${fmtD(S.day.date)} 수급 패턴</h2></div></div>
      ${topCard()}${resCard()}${jbCard()}
      ${jbWin()}
      <div class="tl"><input type="range" id="tr" min="0" max="${sn.length - 1}" value="${i}" aria-label="시각"><span class="t" id="tl">${esc(t)}</span>${S.follow ? '<span class="pill hot">실시간</span>' : '<span class="pill">다시보기</span>'}</div>
      ${sn[0].t > "09:10" ? `<div class="card" style="background:var(--hl);margin-bottom:10px">오늘 수집이 <b>${esc(sn[0].t)}</b>부터라 오전 기록이 없습니다. 수급 패턴은 장 시작(09:00)부터 쌓인 기록으로 판정하므로 오늘은 나오지 않을 수 있습니다. 내일은 장 시작 전에 수집기를 켜 두세요.</div>` : ""}
      <p class="desc">${S.day.fi ? `외인·기관 = 키움 장중 집계(${esc(S.day.fiT || "")} 기준, 기관은 잠정치). ` : ""}선 = 누적 순유입 추정(억). 세로선 = 10:30 · 13:00 · 14:50. 2·3번은 15:00 이후, 4번은 오후 기록이 10개 이상 쌓여야 판정합니다.</p>
      <div class="grid">${[1, 2, 3, 4].map((k) => `<div class="card"><h3>${k}. ${Radar.NAMES[k]} <span class="pill ok">${P[k].length}</span></h3><div class="sub">${DESC[k]}</div>
        ${P[k].slice(0, 12).map((x) => `<div class="pt"><span>${nlink(x.code, x.name)} ${pct(x.rate)}</span><span class="mu num">${won(x.amt)}</span>${fiLine(x.code)}${curve(x.curve)}</div>`).join("") || '<div class="mu" style="padding:10px 0">해당 없음</div>'}</div>`).join("")}</div>
      <details class="card vx" id="vx"${S.vOpen ? " open" : ""}><summary>검증 자료 <span class="mu" style="font-weight:400">어제 후보 성적 · 조건별 승률 · 매도 시뮬레이션 · 성적표 (2~3주 쌓인 뒤에 보면 됩니다)</span></summary>
        <div class="jbx"><b>새 종배 점수</b> (전 종목 2개월 일봉 역추적): 코스닥 +2 · 대금 20일 평균의 3~10배 +2 · 등락 5~20% +1 · 종가가 당일 범위 80% 아래 +1 · 윗꼬리 40%↑ +1 / 고가 마감 −2 · 대금 10배↑ −2 · 과열(20일선 +30%↑ 또는 5일 +30%↑) −2. 대상 = 대금 30억↑, +2%~상한가 미만. 백테스트에서 4점↑은 다음날 종가 평균 +0.4%(비용 전), 장중 +3% 도달 56%(전체 평균 −0.3%, 46%). 같은 데이터로 고르고 시험해서 실제로는 더 약할 수 있습니다.</div>
        ${jbResult()}${jbStats()}${simCard()}${scoreCard()}</details>`;
  }
  const ret = (a, b) => a && b ? (b / a - 1) * 100 : null;
  const avg = (v) => (v = v.filter((x) => x != null)).length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  // 다음날 장중: 오늘 실시간 가격으로 "지금" 수익률
  // 채점 전 종목: 오늘 실시간 등락률(= 전일 종가 대비)
  const nowR = (code) => { if (!(S.day?.date > (Object.keys(S.score?.days || {}).sort().slice(-1)[0] || ""))) return null; const L = snaps().slice(-1)[0]; const r = L && L.s.concat(L.up || []).find((x) => x[0] === code); return r ? r[2] : null; };
  // 오늘 실시간: 전일 종가 대비 시가(09:05 이전 첫 값)·장중 고가·현재 (%)
  function liveStats(code) {
    let o = null, hi = null, last = null;
    for (const x of snaps()) { const r = x.s.concat(x.up || []).find((y) => y[0] === code); if (!r || !r[4]) continue; if (o == null && x.t <= "09:05") o = r[4]; hi = Math.max(hi ?? 0, r[4]); last = r; }
    if (!last) return null;
    const pc = last[4] / (1 + last[2] / 100), q = (v) => v == null ? null : (v / pc - 1) * 100;
    return { o: q(o), h: q(hi), c: last[2], t: snaps().slice(-1)[0]?.t };
  }
  // 직전 거래일 종배 후보 종목별 성적
  function jbResult() {
    once("hist", "history-data", "history.json", { days: {} });
    if (!S.hist || !S.day) return "";
    const D = Object.keys(S.hist.days || {}).filter((d) => d < S.day.date && S.hist.days[d].jb).sort().pop();
    if (!D) return "";
    const J = S.hist.days[D].jb, tag = new Map(), base = new Map();
    for (const k of ["jbD", "jbR", "jbT", "jb", "jbB", "jbN", "jbL", "jbO"]) for (const r of J[k] || []) { if (!base.has(r[0])) base.set(r[0], r); if (k !== "jb") (tag.get(r[0]) || tag.set(r[0], []).get(r[0])).push(JBS[k]); }
    const sc = S.score?.days?.[D], fin = new Map();
    for (const k of ["jbD", "jbR", "jbT", "jb", "jbB", "jbN", "jbL", "jbO"]) for (const r of sc?.[k] || []) if (r[2] && r[6]) fin.set(r[0], { o: ret(r[2], r[3]), h: ret(r[2], r[4]), c: ret(r[2], r[6]) });
    const L = [...base.values()].map((r) => ({ r, inJb: (J.jb || []).some((x) => x[0] === r[0]), res: fin.get(r[0]) || liveStats(r[0]), done: fin.has(r[0]) }))
      .sort((a, b) => (b.inJb - a.inJb) || (b.r[4] ?? 0) - (a.r[4] ?? 0) || b.r[3] - a.r[3]);
    const C = L.filter((x) => x.res?.c != null).map((x) => x.res.c), live = L.some((x) => !x.done && x.res);
    return `<div class="sh"><h2>${fmtD(D)} 종배 후보 → 다음날 성적</h2><span class="sub">${fmtD(D)} 종가에 샀다면 · ${live ? `오늘 ${esc(snaps().slice(-1)[0]?.t || "")} 기준 장중` : "확정"}</span></div>
      <div class="card"><table><tr><td class="mu">종목</td><td class="r mu">점수</td><td class="r mu">당일</td><td class="r mu">시가</td><td class="r mu">고가</td><td class="r mu">${live ? "현재" : "종가"}</td></tr>
      ${L.map(({ r, inJb, res }) => `<tr><td>${nlink(r[0], r[1])} ${inJb ? '<span class="pill ok">후보</span>' : ""}${(tag.get(r[0]) || []).map((t) => `<span class="pill">${t}</span>`).join("")}</td><td class="r num">${r[4] ?? "-"}</td><td class="r">${pct(r[2])}</td><td class="r">${pct(res?.o)}</td><td class="r">${pct(res?.h)}</td><td class="r"><b>${pct(res?.c)}</b></td></tr>`).join("")}</table>
      <div class="sub" style="margin-top:6px">${C.length ? `평균 ${pct(avg(C))} · 오른 종목 ${C.filter((v) => v > 0).length}/${C.length}` : ""}${L.some((x) => !x.res) ? " · 오늘 거래대금 상위에 없는 종목은 장 마감 채점 뒤 표시" : ""}</div></div>`;
  }
  // 종배 후보 조건별 승률: 확정된 날의 후보(조건 묶음 합집합)를 외인·기관/대금/거래량/이평/등락/점수로 나눠 다음날 성적 비교
  function jbStats() {
    if (!S.score) return "";
    const all = [];
    for (const [D, d] of Object.entries(S.score.days || {})) {
      const seen = new Set(), F = S.score.feat?.[D] || {};
      for (const k of ["jbD", "jbR", "jbT", "jb", "jbB", "jbN", "jbL", "jbO"]) for (const r of d[k] || []) {
        if (seen.has(r[0]) || !r[2] || !r[6]) continue; seen.add(r[0]);
        all.push({ f: F[r[0]] || {}, c: ret(r[2], r[6]), h: ret(r[2], r[4]), o: ret(r[2], r[3]) });
      }
    }
    const head = `<div class="sh"><h2>종배 후보 조건별 승률</h2><span class="sub">다음날 종가가 전날 종가보다 높으면 승 · 매일 장 마감 뒤 자동 누적</span></div>`;
    const days = new Set(Object.keys(S.score.days || {}).filter((D) => S.score.days[D].final)).size;
    if (!all.length) return head + `<div class="card mu">확정된 다음날 성적이 아직 없습니다. 오늘 18시 채점부터 매일 쌓입니다. 조건별로 10건 이상 모여야 비교할 만합니다(대략 2~3주).</div>`;
    const G = [
      ["외인·기관", [["동반 순매수", (f) => f.f > 0 && f.o > 0], ["외인만 순매수", (f) => f.f > 0 && !(f.o > 0)], ["기관만 순매수", (f) => f.o > 0 && !(f.f > 0)], ["둘 다 순매도", (f) => f.f != null && f.o != null && f.f <= 0 && f.o <= 0]]],
      ["거래대금", [["500억 미만", (f) => f.amt < 500], ["500~2,000억", (f) => f.amt >= 500 && f.amt < 2000], ["2,000억 이상", (f) => f.amt >= 2000]]],
      ["거래량 (20일 평균 대비)", [["2배 미만", (f) => f.vr != null && f.vr < 2], ["2~5배", (f) => f.vr >= 2 && f.vr < 5], ["5배 이상", (f) => f.vr >= 5]]],
      ["이평 배열 (5·20·60일)", [["정배열", (f) => f.ar === "up"], ["혼조", (f) => f.ar === "mix"], ["역배열", (f) => f.ar === "dn"]]],
      ["20일선", [["위", (f) => f.ab20 === true], ["아래", (f) => f.ab20 === false]]],
      ["당일 등락률", [["2~5%", (f) => f.rate < 5], ["5~10%", (f) => f.rate >= 5 && f.rate < 10], ["10~20%", (f) => f.rate >= 10 && f.rate < 20], ["20% 이상", (f) => f.rate >= 20]]],
      ["시장", [["코스피", (f) => f.mk === "KS"], ["코스닥", (f) => f.mk === "KQ"]]],
      ["종가 위치 (당일 저가 0 ~ 고가 100)", [["80% 아래", (f) => f.pos != null && f.pos < 0.8], ["80~97%", (f) => f.pos >= 0.8 && f.pos < 0.97], ["97% 이상(고가 마감)", (f) => f.pos >= 0.97]]],
      ["과열", [["20일선 +30%↑ 또는 5일 +30%↑", (f) => f.g20 >= 30 || f.r5 >= 30], ["아님", (f) => f.g20 != null && f.g20 < 30 && !(f.r5 >= 30)]]],
      ["새 점수", [["3점 이하", (f) => nsc(f) != null && nsc(f) <= 3], ["4점", (f) => nsc(f) === 4], ["5점", (f) => nsc(f) === 5], ["6점 이상", (f) => nsc(f) >= 6]]],
      ["이전 점수", [["3점 미만", (f) => osc(f) != null && osc(f) < 3], ["3점", (f) => osc(f) === 3], ["4점", (f) => osc(f) === 4], ["5점 이상", (f) => osc(f) >= 5]]],
    ];
    const nsc = (f) => f.sv === 2 && f.sc != null ? f.sc : f.mk && f.pos != null ? Radar.jbScore({ rate: f.rate, mk: f.mk, vr: f.vr ?? null, pos: f.pos, wick: f.wick ?? 0, gap20: f.g20 ?? null, r5: f.r5 ?? null }).score : null;
    const osc = (f) => f.old ?? (f.sv !== 2 ? f.sc : null);
    const line = (nm, L) => {
      const n = L.length, w = L.filter((x) => x.c > 0).length, h3 = L.filter((x) => x.h >= 3).length;
      return `<tr${n < 10 ? ' class="mu"' : ""}><td>${nm}</td><td class="r">${n}</td><td class="r">${n ? `<b>${(w / n * 100).toFixed(0)}%</b>` : "-"}</td><td class="r">${pct(avg(L.map((x) => x.c)))}</td><td class="r">${pct(avg(L.map((x) => x.h)))}</td><td class="r">${n ? (h3 / n * 100).toFixed(0) + "%" : "-"}</td></tr>`;
    };
    return head + `<div class="card"><table><tr><td class="mu">조건</td><td class="r mu">건수</td><td class="r mu">승률</td><td class="r mu">평균 종가</td><td class="r mu">평균 고가</td><td class="r mu">고가 +3% 도달</td></tr>
      ${line("전체", all)}
      ${G.map(([g, B]) => `<tr class="sep"><td colspan="6" class="mu" style="padding-top:10px"><b>${g}</b></td></tr>${B.map(([nm, fn]) => line(nm, all.filter((x) => fn(x.f)))).join("")}`).join("")}</table>
      <div class="sub" style="margin-top:6px">확정 ${days}일 · 후보 ${all.length}건(같은 날 중복 제거). 회색 줄은 10건 미만이라 아직 참고만. 새 점수는 12/16 이전 날짜도 일봉으로 다시 계산해 넣었습니다(그때는 대금 배수 대신 거래량 배수). 외인·기관은 그날 장 마감 기준 순매수 금액, 거래량·이평은 Yahoo 일봉(없는 종목은 해당 줄에서 빠짐).</div></div>`;
  }
  // 종배 매도 규칙 시뮬레이션(scores.sim): 종가 매수 → 다음날 오전 1분봉으로 규칙별 결과
  function simCard() {
    if (!S.score) return "";
    const head = `<div class="sh"><h2>매도 규칙 시뮬레이션</h2><span class="sub">종배일 종가에 사서 다음날 오전에 이 규칙으로 팔았다면 · 비용 0.2% 차감 · 맨 아래 묶음은 트레일링 스톱(오르는 동안 들고 가다 꺾이면 매도)</span></div>`;
    const M = S.score.sim;
    if (!M?.days?.length) return head + '<div class="card mu">PC 수집기가 매일 11:05에 전날 종배 후보의 오전 1분봉을 저장하고, 장 마감 채점 때 규칙별 결과를 계산합니다. 내일부터 쌓입니다(수집기 재시작 필요). 규칙끼리 비교하려면 2~3주는 모여야 합니다.</div>';
    const set = S.simSet || "jb", L = M[set] || [];
    setTimeout(() => document.querySelectorAll("[data-sims]").forEach((b) => b.onclick = () => { S.simSet = b.dataset.sims; render(); }));
    const best = Math.max(...L.filter((r) => r.n).map((r) => r.avg));
    return head + `<div class="card"><div style="margin-bottom:8px"><span class="seg"><button data-sims="jb" class="${set === "jb" ? "on" : ""}">종배 후보</button><button data-sims="top" class="${set === "top" ? "on" : ""}">탑다운</button><button data-sims="t40" class="${set === "t40" ? "on" : ""}">상위40</button><button data-sims="res" class="${set === "res" ? "on" : ""}">수급 잔류</button><button data-sims="old" class="${set === "old" ? "on" : ""}">이전 방식</button><button data-sims="all" class="${set === "all" ? "on" : ""}">모든 묶음</button></span></div>
      <table><tr><td class="mu">매도 규칙</td><td class="r mu">건수</td><td class="r mu">승률</td><td class="r mu">평균</td><td class="r mu">누적</td><td class="r mu">최악</td></tr>
      ${L.map((r) => `<tr class="${r.n < 10 ? "mu" : ""} ${r.key === "tp2sl2" || r.key === "tr2" ? "sep" : ""}"><td>${r.avg === best && r.n ? "★ " : ""}${esc(r.name)}</td><td class="r">${r.n}</td><td class="r">${r.win == null ? "-" : r.win.toFixed(0) + "%"}</td><td class="r">${pct(r.avg)}</td><td class="r">${pct(r.tot, 1)}</td><td class="r">${pct(r.worst, 1)}</td></tr>`).join("")}</table>
      <div class="sub" style="margin-top:6px">${M.days.length}일 · 같은 1분 안에 익절가와 손절가를 둘 다 건드리면 손절로 계산(보수적). 시가가 이미 익절·손절선 밖이면 시가 체결. 누적은 매번 같은 금액을 샀다고 보고 수익률을 더한 값. 회색은 10건 미만.</div></div>`;
  }
  function scoreCard() {
    once("score", "history-data", "scores.json", { days: {} });
    if (!S.score) return "";
    const days = Object.entries(S.score.days || {}).sort((a, b) => b[0].localeCompare(a[0]));
    const head = `<div class="sh"><h2>다음날 성적표</h2><span class="sub">패턴·종배 조건에 걸린 날 종가에 샀다면 다음날 시가·고가·종가 평균 수익률</span></div>`;
    if (!days.length) return head + '<div class="card mu">장 마감 기록이 이틀 이상 쌓이면 여기에 패턴별 다음날 성적이 나옵니다.</div>';
    const KEYS = [1, 2, 3, 4, "jbD", "jbR", "jbT", "jb", "jbB", "jbN", "jbL", "jbO"], lab = (k) => JBN[k] || `${k}. ${Radar.NAMES[k]}`;
    let live = false;
    const rows = KEYS.map((k) => {
      const R = days.flatMap(([, d]) => jbRows(d, k)).filter((r) => r[2] && r[6] || nowR(r[0]) != null);
      if (R.some((r) => !r[6])) live = true;
      const o = R.map((r) => r[6] ? ret(r[2], r[3]) : null), h = R.map((r) => r[6] ? ret(r[2], r[4]) : null), c = R.map((r) => r[2] && r[6] ? ret(r[2], r[6]) : nowR(r[0]));
      return [k, R.length, avg(o), avg(h), avg(c), R.length ? c.filter((x) => x > 0).length / R.length * 100 : null];
    });
    const recent = days.slice(0, 10).map(([D, d]) => {
      const L = KEYS.flatMap((k) => jbRows(d, k).map((r) => [k, r]));
      if (!L.length) return "";
      return `<div class="sc"><b>${esc(D)}</b>${d.final ? "" : ' <span class="pill">다음날 대기</span>'}${L.map(([k, r]) => `<div class="row"><span class="pill ok">${typeof k === "number" ? k : JBS[k]}</span>${nlink(r[0], r[1])}<span class="r mu">${r[6] ? `시가 ${pct(ret(r[2], r[3]))} · 고가 ${pct(ret(r[2], r[4]))} · 종가 ${pct(ret(r[2], r[6]))}` : nowR(r[0]) != null ? `지금 ${pct(nowR(r[0]))}` : "다음날 대기"}</span></div>`).join("")}</div>`;
    }).join("");
    return head + `<div class="card"><table><tr><td class="mu">패턴</td><td class="r mu">건수</td><td class="r mu">시가</td><td class="r mu">고가</td><td class="r mu">종가</td><td class="r mu">종가 상승 비율</td></tr>
      ${rows.map((r) => `<tr${r[0] === "jbD" ? ' class="sep"' : ""}><td>${lab(r[0])}</td><td class="r">${r[1]}</td><td class="r">${pct(r[2])}</td><td class="r">${pct(r[3])}</td><td class="r">${pct(r[4])}</td><td class="r">${r[5] == null ? "-" : r[5].toFixed(0) + "%"}</td></tr>`).join("")}</table>
      ${live ? '<div class="sub" style="margin-top:6px">채점 전인 종목은 오늘 현재가로 계산한 <b>장중 잠정치</b>입니다(종가 칸에 포함, 시가·고가는 장 마감 뒤 채움). 18시 이후 확정.</div>' : ""}
      <div class="sub" style="margin-top:6px">${esc(S.score.updated || "")} 기준 · Yahoo 일봉 · 날짜당 패턴별 대금 상위 15종목, 종배는 15:20 기준 후보·조건별 묶음. 건수가 적을 때는 참고만 하세요.</div></div>
      <details class="card" style="margin-top:10px"><summary>최근 기록</summary>${recent || '<div class="mu">없음</div>'}</details>`;
  }

  // ══ 일정이슈(달력) ══
  function calendar(cellFn) {
    const [y, m] = S.ym.split("-").map(Number), first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let h = WD.split("").map((d) => `<div class="h">${d}</div>`).join("");
    for (let i = 0; i < first.getUTCDay(); i++) h += `<div class="d x"></div>`;
    for (let d = 1; d <= days; d++) {
      const ds = `${S.ym}-${String(d).padStart(2, "0")}`;
      h += `<div class="d${ds === today() ? " today" : ""}${ds === S.sel ? " sel" : ""}" data-d="${ds}" tabindex="0"><div class="n">${d}</div>${cellFn(ds)}</div>`;
    }
    return `<div class="sh"><button class="chip" id="pm" aria-label="이전 달">◀</button><h2>${y}년 ${m}월</h2><button class="chip" id="nm" aria-label="다음 달">▶</button><span class="r">날짜를 누르면 그날 기록</span></div><div class="cal">${h}</div>`;
  }
  function bindCal() {
    const mv = (k) => { const [y, m] = S.ym.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + k, 1)); S.ym = d.toISOString().slice(0, 7); render(); };
    $("#pm") && ($("#pm").onclick = () => mv(-1)); $("#nm") && ($("#nm").onclick = () => mv(1));
    document.querySelectorAll(".cal .d[data-d]").forEach((el) => el.onclick = el.onkeydown = (e) => { if (e.type === "keydown" && e.key !== "Enter") return; S.sel = el.dataset.d; S.selUser = true; render(); });
  }
  const pname = (x) => Array.isArray(x) ? nlink(x[0], x[1]) : esc(x);
  const tbl = (rows) => rows.map((x) => `<div class="row">${nlink(x[0], x[1])}${newsIcon(x[1])}<span class="r">${pct(x[2])}<span class="mu num">${won(x[3])}</span></span></div>`).join("");
  function events() {
    once("hist", "history-data", "history.json", { days: {} });
    once("evAuto", "event-data", "events.json", { items: [] });
    if (!S.hist) return loading;
    const N = window.NOTES || {}, EV = allEvents(), on = (e, ds) => e.date === ds || (e.until && e.date <= ds && ds <= e.until);
    if (!S.selUser) { const pick = today(); if (pick !== S.sel) { S.sel = pick; S.ym = pick.slice(0, 7); } }
    const cell = (ds) => { const d = dayEntry(ds); return (d?.themes || []).slice(0, 2).map((t, i) => `<i class="th${i}">${esc(t[0])}</i>`).join("") + ((L) => L.slice(0, 3).map((e) => `<i class="ev${e.hot ? " hot" : ""}">${esc(e.title)}</i>`).join("") + (L.length > 3 ? `<i class="mu">+${L.length - 3}</i>` : ""))(EV.filter((e) => on(e, ds)).sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0))) + (N[ds] || DM[ds] ? `<i class="mu">✎ 메모</i>` : ""); };
    const d = dayEntry(S.sel), n = N[S.sel], ev = EV.filter((e) => on(e, S.sel));
    let det = `<div class="sh"><h2>${fmtD(S.sel)}</h2>${d?.live ? `<span class="pill hot">장중 ${esc(d.t)} 기준</span>` : d ? `<span class="pill">장 마감 기록</span>` : ""}</div>`;
    det += `<div class="card"><h3>일정</h3>${ev.map((e) => `<div class="row">${e.hot ? '<span class="pill hot">핵심</span>' : ""}<b>${esc(e.title)}</b>${e.fc || e.pv ? `<span class="sub">예상 ${esc(e.fc || "-")} · 이전 ${esc(e.pv || "-")}</span>` : ""}<span class="r mu">${esc(e.time || "")}</span></div>`).join("") || '<span class="mu">등록된 일정 없음 · data/events.js 에 추가</span>'}</div>`;
    det += `<details class="card" style="margin-top:12px"${DM[S.sel] ? " open" : ""}><summary>내 메모 <span class="mu" style="font-weight:400">(이 기기에만 저장)</span></summary><textarea id="dmemo" style="margin-top:8px" placeholder="이 날 시장 한 줄 정리, 매매 기록…">${esc(DM[S.sel] || "")}</textarea></details>`;
    if (n?.comment) det += `<div class="card" style="margin-top:12px"><b>한마디</b> ${esc(n.comment)}</div>`;
    if (d) {
      if (d.idx) det += `<div class="card" style="margin-top:12px">${["k", "q"].filter((k) => d.idx[k]).map((k) => `<div class="row"><b>${k === "k" ? "코스피" : "코스닥"}</b> ${fx(d.idx[k][0])} ${pct(d.idx[k][1])}<span class="r mu">대금 ${won(d.idx[k][2])}${d.inv?.[k] ? ` · 외 ${sgn(d.inv[k].f)} 기 ${sgn(d.inv[k].o)} 개 ${sgn(d.inv[k].i)}` : ""}</span></div>`).join("")}</div>`;
      det += `<div class="sh"><h2>주도테마</h2></div><div class="grid">${d.themes.map((t, i) => `<div class="tc" style="--c:${PAL[i]}"><div class="h"><span class="no">${String(i + 1).padStart(2, "0")}</span><b>${esc(t[0])}</b><span class="amt num">${won(t[1])}</span></div>${tbl(t[2])}</div>`).join("") || '<div class="mu">2% 넘게 오른 테마가 없었습니다</div>'}</div>`;
      det += `<div class="g2"><div><div class="sh"><h2>특징주</h2><span class="r">상한가 · 15%↑ & 대금 300억↑</span></div><div class="card">${d.feats?.length ? tbl(d.feats) : '<span class="mu">없음</span>'}</div></div>
        <div><div class="sh"><h2>신고가</h2><span class="r">250일</span></div><div class="card">${d.highs?.length ? tbl(d.highs.slice(0, 20)) : '<span class="mu">없음</span>'}</div></div></div>`;
      if (d.pmIn?.length) det += `<div class="sh"><h2>오후 유입</h2><span class="r">14:00 이후 대금 500억↑</span></div><div class="card">${d.pmIn.map((x) => `<div class="row">${nlink(x[0], x[1])}<span class="r">${pct(x[2])}<span class="num">+${won(x[3])}</span></span></div>`).join("")}</div>`;
      det += `<div class="sh"><h2>수급 패턴</h2><a class="r" href="#pattern">자세히 ›</a></div><div class="card pats">${[1, 2, 3, 4].map((k) => `<div><b>${k}. ${Radar.NAMES[k]}</b><span>${(d.patterns?.[k] || []).slice(0, 12).map(pname).join(", ") || "-"}</span></div>`).join("")}</div>`;
      if (d.alerts?.length) det += `<div class="sh"><h2>레이더 알림</h2></div><div class="card">${alertList(d.alerts, 15)}</div>`;
    }
    const up = EV.filter((e) => e.date > S.sel).slice(0, 10);
    if (up.length) det += `<div class="sh"><h2>다가오는 일정</h2></div><div class="card">${up.map((e) => `<div class="row"><span class="mu num">${fmtD(e.date)}</span>${e.hot ? '<span class="pill hot">핵심</span>' : ""}<b>${esc(e.title)}</b><span class="r mu">${esc(e.time || "")}</span></div>`).join("")}</div>`;
    return calendar(cell) + det;
  }

  // ══ 당일뉴스 ══
  function mini(sr) {
    if (!sr || sr.length < 2) return "";
    return `<span style="display:inline-block;width:110px;height:24px;vertical-align:middle">${spark(sr.map((x, i) => [i, x[1]]), "var(--br)", 110, 24)}</span>`;
  }
  // 텔레그램 속보: 시각·제목(원문 링크)·언급 종목
  let _nm = null, _nmKey = "";
  function stockNames() {
    const last = snaps().slice(-1)[0], k = (last?.t || "") + Object.keys(window.SECTORS || {}).length;
    if (_nm && _nmKey === k) return _nm;
    const m = new Map();
    for (const r of last ? last.s.concat(last.up || []) : []) if (!ETF.test(r[1]) && r[1].length >= 2) m.set(r[1], r[0]);
    for (const l of Object.values(window.SECTORS || {})) for (const n of l) if (n.length >= 2 && !m.has(n)) m.set(n, null);
    _nm = [...m].sort((a, b) => b[0].length - a[0].length); _nmKey = k;
    return _nm;
  }
  // 속보 관련 종목: ① 제목에 나온 종목의 테마 ② 제목 키워드로 추정한 테마 → 그 테마 종목 중 오늘 거래대금 큰 순
  const KWRE = (window.THEME_KW || []).map(([re, th]) => [new RegExp(re), th]);
  function relatedOf(title, tags) {
    const last = snaps().slice(-1)[0], cur = new Map((last ? last.s.concat(last.up || []) : []).map((r) => [r[1], r]));
    const fm = Radar.fixMap(S.themes), ths = [];
    for (const [n, c] of tags) { const th = MANUAL[n] || (c ? Radar.themeOf(c, n, fm) : null); if (th && !ths.includes(th)) ths.push(th); }
    for (const [re, th] of KWRE) if (re.test(title) && !ths.includes(th)) ths.push(th);
    const skip = new Set(tags.map((t) => t[0]));
    return ths.slice(0, 2).map((th) => {
      const L = (window.SECTORS?.[th] || []).filter((n) => !skip.has(n));
      const act = L.filter((n) => cur.has(n)).sort((a, b) => cur.get(b)[3] - cur.get(a)[3]).slice(0, 4).map((n) => [n, cur.get(n)]);
      return [th, act.length ? act : L.slice(0, 3).map((n) => [n, null])];
    }).filter(([, L]) => L.length);
  }
  function tgSection() {
    const I = S.tg?.items || [], L = I.filter((x) => x.d === I[0]?.d);      // 가장 최근 날짜 글
    if (!L.length) return "";
    const N = stockNames(), cur = new Map((snaps().slice(-1)[0]?.s || []).map((r) => [r[0], r]));
    const tagOf = (title) => { const out = []; let t = title; for (const [n, c] of N) if (t.includes(n)) { out.push([n, c]); t = t.split(n).join(" "); if (out.length >= 3) break; } return out; };
    const open = S.tgOpen, show = open ? L.slice(0, 120) : L.slice(0, 12);
    setTimeout(() => { const b = document.querySelector("[data-tgm]"); if (b) b.onclick = () => { S.tgOpen = !S.tgOpen; render(); }; });
    return `<div class="sh"><h2>텔레그램 속보 <span class="sub">${esc(fmtD(L[0].d))}</span></h2><span class="r sub">${(S.tg.channels || []).map((c) => "@" + esc(c)).join(", ")} · ${esc(S.tg.updated || "")} · 제목만</span></div>
      <div class="card tgl">${show.map((x) => `<div class="tgr"><span class="mu num">${esc(x.t)}</span><a href="${esc(x.src || x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>
        <span class="tgs">${tagOf(x.title).map(([n, c]) => c ? `<a data-c="${esc(c)}" class="pill">${esc(n)}${cur.get(c) ? ` ${cur.get(c)[2] > 0 ? "+" : ""}${cur.get(c)[2].toFixed(1)}%` : ""}</a>` : `<span class="pill">${esc(n)}</span>`).join("")}<a class="mu" href="${esc(x.url)}" target="_blank" rel="noopener" title="텔레그램 원문">↗</a></span>
        ${((R) => R.length ? `<div class="tgrel">${R.map(([th, L]) => `<span><em>${esc(th)}</em>${L.map(([n, r]) => r ? `<a data-c="${esc(r[0])}">${esc(n)} <span class="${r[2] > 0 ? "up" : r[2] < 0 ? "dn" : "mu"}">${r[2] > 0 ? "+" : ""}${r[2].toFixed(1)}%</span></a>` : `<span class="mu">${esc(n)}</span>`).join(" · ")}</span>`).join("")}</div>` : "")(relatedOf(x.title, tagOf(x.title)))}</div>`).join("")}
      ${L.length > 12 ? `<button class="more" data-tgm>${open ? "접기" : `더보기 (${L.length - 12}건)`}</button>` : ""}</div>`;
  }
  function news() {
    once("news", "news-data", "news.json", { themes: [] });
    if (!S.news) return loading;
    let T = (S.news.themes || []).slice();
    if (!T.length) return '<div class="empty">뉴스 데이터가 아직 없습니다(평일 07:00·08:20·09~15시 매시·16:00·20:00에 수집).</div>';
    const all = T.flatMap((t) => t.items), cnt = (l) => all.filter((n) => (n.labels || []).includes(l)).length;
    if (S.nSort === "ratio") T.sort((a, b) => b.ratio - a.ratio);
    const okL = (n) => S.nLabel.every((l) => (n.labels || []).includes(l));
    T = T.map((t) => ({ ...t, show: t.items.filter(okL) })).filter((t) => !S.nLabel.length || t.show.length);
    const hot = (S.news.themes || []).filter((t) => t.hot).sort((a, b) => b.ratio - a.ratio);
    setTimeout(() => {
      document.querySelectorAll("[data-lb]").forEach((b) => b.onclick = () => { const l = b.dataset.lb; S.nLabel = S.nLabel.includes(l) ? S.nLabel.filter((x) => x !== l) : [...S.nLabel, l]; render(); });
      document.querySelectorAll("[data-ns]").forEach((b) => b.onclick = () => { S.nSort = b.dataset.ns; render(); });
      document.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => document.getElementById(b.dataset.go)?.scrollIntoView({ behavior: "smooth", block: "start" }));
      document.querySelectorAll("[data-nm]").forEach((b) => b.onclick = () => { S.nOpen[b.dataset.nm] = !S.nOpen[b.dataset.nm]; render(); });
    });
    const it = (n) => `<div><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${(n.labels || []).map((l) => `<span class="lb lb-${l}">${l}</span>`).join("")}<span>${esc(n.press)}</span><span>·</span><span class="num">${esc(n.date)}</span>${n.n > 1 ? `<span>· ${n.n}개 언론</span>` : ""}</div></div>`;
    return `<div class="sh"><h2 style="font-size:16px">${fmtD(today())}</h2><span class="r">${esc(S.news.updated || "")} · ${esc(S.news.source || "")}</span></div>
      <div class="mat">재료 성격 ${["신선", "연속", "확장"].map((l) => `<button class="b-${l}${S.nLabel.includes(l) ? " on" : ""}" data-lb="${l}" title="${{ 신선: "처음 나온 재료", 연속: "며칠째 이어지는 재료", 확장: "큰 금액·빅네임·최대 같은 재료" }[l]}">${l} <span class="num">${cnt(l)}</span></button>`).join("")}</div>
      <div class="hotl"><span class="lbl">뉴스 관심도 급증</span>${hot.length ? hot.slice(0, 3).map((t) => `<span><span class="up">▲</span> ${esc(t.theme)} <b class="up">${t.ratio.toFixed(1)}배</b></span>`).join(" · ") : '<span class="mu">평소보다 기사가 크게 늘어난 테마 없음</span>'}<span style="margin-left:auto" class="seg"><button class="${S.nSort === "count" ? "on" : ""}" data-ns="count">기사량</button><button class="${S.nSort === "ratio" ? "on" : ""}" data-ns="ratio">관심도</button></span></div>
      ${tgSection()}
      <div class="sh"><h2>테마별 뉴스</h2><span class="mu">${T.length}개 테마 · ${T.reduce((s, t) => s + t.show.length, 0)}건</span></div>
      <div class="card chips">${T.map((t, i) => `<button class="chip" data-go="nt${i}"><i style="background:${PAL[i % PAL.length]}"></i>${esc(t.theme)} <span class="c">${t.show.length}</span></button>`).join("")}</div>
      ${T.map((t, i) => { const open = S.nOpen[t.theme], L = open ? t.show : t.show.slice(0, 2); return `<div class="card ntc" id="nt${i}"><h3><span style="color:${PAL[i % PAL.length]}">●</span> ${esc(t.theme)} <span class="mu" style="font-weight:500">${t.show.length}건</span>${t.hot ? `<span class="pill hot">관심 ${t.ratio.toFixed(1)}배</span>` : ""}<span style="margin-left:auto">${mini(t.series)}</span></h3>
        <div class="its">${L.map(it).join("") || '<div class="mu">조건에 맞는 기사 없음</div>'}</div>${t.show.length > 2 ? `<div class="mr"><button data-nm="${esc(t.theme)}">${open ? "접기 ▴" : `+${t.show.length - 2}개 더보기 ▾`}</button></div>` : ""}</div>`; }).join("")}
      ${S.news.feat?.length ? `<div class="sh"><h2>특징주 기사</h2><span class="r">최근 24시간</span></div><div class="card ntc"><div class="its">${S.news.feat.slice(0, 40).map((n) => it({ ...n, labels: [] })).join("")}</div></div>` : ""}`;
  }

  // ══ 공시 ══
  function dart() {
    once("dart", "dart-data", "dart.json", { items: [] });
    if (!S.dart) return loading;
    const I = S.dart.items || [], kinds = ["전체", ...new Set(I.map((x) => x.kind))];
    if (!I.length) return '<div class="empty">공시 데이터가 아직 없습니다(DART API 키 설정 필요).</div>';
    let list = S.dartKind === "전체" ? I : I.filter((x) => x.kind === S.dartKind);
    const hidden = list.filter((x) => x.kind === "수주" && x.ratio != null && x.ratio < 10).length;
    if (S.dartMin) list = list.filter((x) => !(x.kind === "수주" && x.ratio != null && x.ratio < 10));
    setTimeout(() => {
      document.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => { S.dartKind = b.dataset.k; render(); });
      const m = $("#dmin"); if (m) m.onclick = () => { S.dartMin = !S.dartMin; render(); };
    });
    const info = (x) => x.kind !== "수주" ? "" : `<div class="ct">${x.amt ? `계약 ${won(x.amt / 1e8)}` : "계약금액 확인 전"}${x.ratio != null ? ` · <b class="${x.ratio >= 30 ? "big2" : ""}">매출 대비 ${x.ratio}%</b>` : ""}${x.party ? ` · ${esc(x.party)}` : ""}</div>`;
    return `<div class="sh rdh"><div><small>DART DISCLOSURE</small><h2>주요 공시</h2></div><span class="r">${esc(S.dart.updated || "")}</span></div>
      <div class="chips">${kinds.map((k) => `<button class="chip${k === S.dartKind ? " on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join("")}
        <button class="chip${S.dartMin ? " on" : ""}" id="dmin">수주 10% 미만 숨기기${hidden ? ` (${hidden})` : ""}</button></div>
      <div class="card news2"><ul>${list.slice(0, 200).map((x) => `<li><span class="pill br">${esc(x.kind)}</span> <b>${x.code ? nlink(x.code, x.corp) : esc(x.corp)}</b> <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${info(x)}<div class="meta">${esc(x.date)} · ${esc(x.market || "")}</div></li>`).join("")}</ul></div>
      <p class="desc">수주 공시는 원문에서 계약금액·매출액 대비 비율을 읽어 붙입니다. 공시 직후에는 원문이 늦게 열려 비어 있을 수 있습니다. 30% 이상은 강조.</p>`;
  }

  // ══ 관심종목 ══
  function knownNames() {
    const m = new Map(), add = (c, n) => { if (c && n && !m.has(c)) m.set(c, n); };
    const last = lastSnap();
    for (const r of (last?.s || []).concat(last?.up || [])) add(r[0], r[1]);
    for (const d of Object.values(S.hist?.days || {})) {
      for (const t of d.themes || []) for (const x of t[2]) add(x[0], x[1]);
      for (const x of (d.feats || []).concat(d.highs || [], d.pmIn || [])) add(x[0], x[1]);
    }
    return m;
  }
  function watch() {
    once("hist", "history-data", "history.json", { days: {} });
    const L = Object.entries(W).sort((a, b) => (b[1].at || "").localeCompare(a[1].at || ""));
    const last = lastSnap();
    const now = new Map((last?.s || []).concat(last?.up || []).map((r) => [r[0], r]));
    const P = last ? Radar.patterns(S.day.snaps, last.t) : {};
    const hits = (c) => [1, 2, 3, 4].filter((k) => (P[k] || []).some((x) => x.code === c));
    setTimeout(() => {
      const q = $("#wq"), box = $("#wres");
      if (q) q.oninput = () => {
        const v = q.value.trim();
        box.innerHTML = !v ? "" : [...knownNames()].filter(([c, n]) => n.includes(v) || c.startsWith(v)).slice(0, 12).map(([c, n]) => `<button class="chip" data-add="${esc(c)}" data-an="${esc(n)}">＋ ${esc(n)}</button>`).join("") || '<span class="mu">최근 기록에 없는 이름입니다. 종목코드 6자리를 넣어 보세요.</span>';
        if (/^[0-9][0-9A-Z]{5}$/.test(v) && !box.querySelector(`[data-add="${v}"]`)) box.innerHTML += `<button class="chip" data-add="${v}" data-an="${v}">＋ ${v}</button>`;
      };
      $("#wexp") && ($("#wexp").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify({ watch: W, smemo: SM, dmemo: DM }, null, 1)], { type: "application/json" }));
        a.download = `수급노트-백업-${today()}.json`; a.click();
      });
      $("#wimp") && ($("#wimp").onchange = async (e) => {
        try {
          const j = JSON.parse(await e.target.files[0].text());
          W = { ...W, ...(j.watch || {}) }; SM = { ...SM, ...(j.smemo || {}) }; DM = { ...DM, ...(j.dmemo || {}) }; saveAll(); render();
        } catch { alert("백업 파일을 읽지 못했습니다"); }
      });
    });
    return `<div class="sh rdh"><div><small>WATCHLIST</small><h2>관심종목</h2></div><span class="pill">${L.length}종목 · 이 기기에만 저장</span></div>
      <div class="card"><input type="search" id="wq" placeholder="종목명 또는 코드로 추가" autocomplete="off"><div class="chips" id="wres" style="margin:8px 0 0"></div></div>
      ${L.length ? `<div class="grid" style="margin-top:14px">${L.map(([c, w]) => { const r = now.get(c), h = hits(c); return `<div class="card"><h3>${nlink(c, w.n)} ${r ? pct(r[2]) : ""}<span class="mu" style="margin-left:auto;font-size:12px">${r ? "대금 " + won(r[3]) : "오늘 상위권 밖"}</span></h3>
        ${r ? rangeBar(c, r[2]) : ""}${fiLine(c) ? `<div style="margin-top:8px">${fiLine(c)}</div>` : ""}${h.length ? `<div style="margin-top:6px">${h.map((k) => `<span class="pill ok">패턴 ${k} ${Radar.NAMES[k]}</span>`).join(" ")}</div>` : ""}
        <div class="sub" style="margin-top:6px">${esc(w.at || "")} 추가${SM[c] ? " · " + esc(SM[c].split("\n")[0].slice(0, 60)) : ""}</div></div>`; }).join("")}</div>`
        : '<div class="empty">어느 화면에서든 종목 이름을 누르고 <b>☆ 관심</b>을 누르면 여기에 모입니다.</div>'}
      <div class="chips" style="margin-top:14px"><button class="chip" id="wexp">백업 파일로 내보내기</button><label class="chip">백업 가져오기<input type="file" id="wimp" accept=".json" hidden></label></div>
      <p class="desc">관심종목과 메모는 서버에 올라가지 않고 이 브라우저에만 저장됩니다. 휴대폰과 PC를 같이 쓰려면 백업 파일로 옮기세요.</p>`;
  }

  // ══ 종목 상세 ══
  function stockPts(code) {
    const pts = [];
    for (const s of snaps()) {
      if (s.t < "09:00" || s.t > "15:35") continue;
      const r = s.s.find((x) => x[0] === code) || (s.up || []).find((x) => x[0] === code);
      if (r && r[4]) pts.push({ m: toMin(s.t), amt: r[3], price: r[4], rate: r[2] });
    }
    return pts;
  }
  function pastOf(code, name) {
    const out = [];
    for (const [D, d] of Object.entries(S.hist?.days || {}).sort((a, b) => b[0].localeCompare(a[0]))) {
      const r = [];
      for (const t of d.themes || []) if (t[2].some((x) => x[0] === code)) r.push("주도테마 " + t[0]);
      if (d.feats?.some((x) => x[0] === code)) r.push("특징주");
      if (d.highs?.some((x) => x[0] === code)) r.push("신고가");
      if (d.pmIn?.some((x) => x[0] === code)) r.push("오후 유입");
      for (const k of [1, 2, 3, 4]) if ((d.patterns?.[k] || []).some((x) => Array.isArray(x) ? x[0] === code : x === name)) r.push("패턴 " + k);
      const sc = [1, 2, 3, 4].flatMap((k) => S.score?.days?.[D]?.[k] || []).find((x) => x[0] === code && x[6]);
      if (r.length) out.push([D, r, sc ? ret(sc[2], sc[6]) : null]);
    }
    return out;
  }
  function stockView() {
    const { code, name } = S.stk;
    ["news", "dart"].forEach((k) => once(k, k === "news" ? "news-data" : "dart-data", k + ".json", k === "news" ? { themes: [] } : { items: [] }));
    once("hist", "history-data", "history.json", { days: {} }); once("score", "history-data", "scores.json", { days: {} });
    const pts = stockPts(code), last = pts[pts.length - 1];
    let cum = 0; const fl = pts.map((p, i) => { if (i) cum += Math.sign(p.price - pts[i - 1].price) * Math.max(0, p.amt - pts[i - 1].amt); return [p.m, Math.round(cum)]; });
    const nowM = snaps().length ? Math.min(930, toMin(lastSnap().t)) : 0;
    const j = pts.length >= 4 ? Radar.judge({ code, name, pts }, nowM) : null;
    const th = Object.entries(Radar.fixMap(S.themes)).filter(([, cs]) => cs.includes(code)).map(([n]) => n);
    const seen = new Set(), nw = [...(S.news?.feat || []), ...(S.news?.themes || []).flatMap((t) => t.items)].filter((n) => n.title.includes(name) && !seen.has(n.url) && seen.add(n.url));
    const dd = (S.dart?.items || []).filter((x) => x.code === code);
    const past = pastOf(code, name);
    return `<div class="box" role="dialog" aria-label="${esc(name)} 상세">
      <div class="sh" style="margin-top:0"><h2>${esc(name)} <span class="mu" style="font-size:13px">${esc(code)}</span></h2>${last ? pct(last.rate) + ` <span class="mu">대금 ${won(last.amt)}</span>` : ""}
        <button class="chip${W[code] ? " on" : ""}" id="star">${W[code] ? "★ 관심" : "☆ 관심"}</button>
        <a class="chip" href="${naver(code)}" target="_blank" rel="noopener">네이버 증권</a><button class="chip" id="ovx" aria-label="닫기" style="margin-left:auto">✕</button></div>
      ${th.length ? `<div class="chips">${th.slice(0, 12).map((t) => `<span class="pill">${esc(t)}</span>`).join("")}</div>` : ""}
      ${pts.length >= 2 ? `<div class="card"><h3>${fmtD(S.day.date)} 장중 ${j ? j.hit.map((k) => `<span class="pill ok">패턴 ${k} ${Radar.NAMES[k]}</span>`).join("") : ""}</h3>
        ${rangeBar(code, last.rate)}<div class="sub" style="margin-top:8px">등락률 %</div>${lineChart([{ name: "등락률", color: "var(--up)", pts: pts.map((p) => [p.m, p.rate]) }], { zero: true, h: 110 })}
        <div class="sub">누적 순유입 추정 (억, 오르며 붙은 대금 + / 내리며 붙은 대금 −)</div>${lineChart([{ name: "순유입", color: "var(--br)", pts: fl }], { zero: true, h: 110 })}</div>`
        : `<div class="card mu">${S.day?.date ? fmtD(S.day.date) + " " : ""}장중 기록이 없습니다(거래대금 상위 120위·상승 종목 목록에 들지 않음).</div>`}
      <div class="sh"><h2>내 메모</h2><span class="sub">이 기기에만 저장</span></div><textarea id="smemo" placeholder="매수 이유, 목표가, 손절 기준…">${esc(SM[code] || "")}</textarea>
      <div class="g2">
        <div><div class="sh"><h2>기사</h2><span class="sub">최근 24시간</span></div><div class="card news2"><ul>${nw.slice(0, 12).map((n) => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.press || "")} · ${esc(n.date || "")}</div></li>`).join("") || '<li class="mu">수집된 기사 없음</li>'}</ul></div></div>
        <div><div class="sh"><h2>공시</h2></div><div class="card news2"><ul>${dd.slice(0, 12).map((x) => `<li><span class="pill br">${esc(x.kind)}</span> <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.ratio != null ? ` <b class="${x.ratio >= 30 ? "up" : ""}">매출 대비 ${x.ratio}%</b>` : ""}<div class="meta">${esc(x.date)}</div></li>`).join("") || '<li class="mu">최근 주요 공시 없음</li>'}</ul></div></div>
      </div>
      <div class="sh"><h2>지난 기록</h2></div><div class="card">${past.slice(0, 30).map(([D, r, c]) => `<div class="row"><b class="num">${fmtD(D)}</b> <span>${r.map(esc).join(" · ")}</span>${c != null ? `<span class="r mu">다음날 종가 ${pct(c)}</span>` : ""}</div>`).join("") || '<span class="mu">장 마감 기록에 나온 적이 없습니다</span>'}</div>
    </div>`;
  }
  function renderOv() {
    let ov = $("#ov");
    if (!S.stk) { if (ov) { ov.remove(); document.body.style.overflow = ""; } return; }
    if (!ov) { ov = document.createElement("div"); ov.id = "ov"; document.body.appendChild(ov); ov.onclick = (e) => { if (e.target === ov) closeOv(); }; }
    const y = ov.scrollTop; ov.innerHTML = stockView(); ov.scrollTop = y; document.body.style.overflow = "hidden";
    $("#ovx").onclick = closeOv;
    $("#star").onclick = () => { const { code, name } = S.stk; if (W[code]) delete W[code]; else W[code] = { n: name, at: today() }; saveAll(); render(); };
    $("#smemo").oninput = (e) => { const v = e.target.value; if (v.trim()) SM[S.stk.code] = v; else delete SM[S.stk.code]; saveAll(); };
  }
  const closeOv = () => { S.stk = null; renderOv(); render(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.stk) closeOv(); });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-c]");
    if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); S.stk = { code: a.dataset.c, name: a.dataset.n }; renderOv(); return; }
    const b = e.target.closest("[data-add]");
    if (b) { W[b.dataset.add] = { n: b.dataset.an, at: today() }; saveAll(); render(); }
  });

  function render(auto) {
    // 자동 새로고침 때 입력 중이면 건드리지 않음
    if (auto === true && document.activeElement?.matches("textarea, input[type=search], input[type=text], input[type=range]")) return;
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
    $("#moreB").classList.toggle("on", MORE.some(([k]) => k === S.tab));
    status(); ticker();
    const f = { brief, flow, inv, news, radar, events, pattern, watch, dart }[S.tab] || brief;
    const y = scrollY; main.innerHTML = f(); if (auto === true) scrollTo(0, y);
    bindTime(); bindCal();
    const dm = $("#dmemo"); if (dm) dm.oninput = () => { if (dm.value.trim()) DM[S.sel] = dm.value; else delete DM[S.sel]; saveAll(); };
    if (S.stk) renderOv();
  }
  render();
  tick();
  setInterval(() => { if (S.follow) tick(); }, C.POLL_SEC * 1000);
  if ("serviceWorker" in navigator && !C.LOCAL) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
