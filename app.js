/* 화면 */
(() => {
  "use strict";
  const C = window.CFG, $ = (s) => document.querySelector(s), main = $("#main");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const won = (v) => v == null ? "-" : Math.abs(v) >= 10000 ? (v / 10000).toFixed(2) + "조" : Math.round(v).toLocaleString() + "억";
  const sgn = (v) => `<span class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${won(v)}</span>`;
  const pct = (v) => v == null ? "-" : `<span class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${(+v).toFixed(2)}%</span>`;
  // 이 기기에만 저장: 관심종목·종목 메모·날짜 메모
  const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 공간 없음 */ } } };
  let W = LS.get("sn.watch", {}), SM = LS.get("sn.smemo", {}), DM = LS.get("sn.dmemo", {});
  const saveAll = () => { LS.set("sn.watch", W); LS.set("sn.smemo", SM); LS.set("sn.dmemo", DM); };
  const naver = (code) => `https://finance.naver.com/item/main.naver?code=${encodeURIComponent(code)}`;
  const nlink = (code, name) => `<a class="stk${W[code] ? " w" : ""}" href="${naver(code)}" data-c="${esc(code)}" data-n="${esc(name)}">${esc(name)}</a>`;
  const kst = () => new Date(Date.now() + 9 * 3600e3);
  const today = () => kst().toISOString().slice(0, 10);
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  document.title = C.SITE_NAME; $("#siteName").textContent = C.SITE_NAME;

  const TABS = ["home", "brief", "flow", "radar", "pattern", "watch", "news", "events", "dart"];
  const S = { tab: TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home", day: null, themes: {}, tIdx: null, follow: true,
    hist: null, news: null, dart: null, ym: today().slice(0, 7), sel: null, dartKind: "전체", dartMin: true, nLabel: [], nSort: "count" };

  // ── 탭 ──
  document.querySelectorAll("#tabs button").forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; location.hash = S.tab; render(); });
  window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (TABS.includes(h)) { S.tab = h; render(); } });

  // ── 데이터 ──
  async function loadLive() {
    const lt = await Data.get("live-data", "live/latest.json");
    if (!lt) return;
    const [day, th] = await Promise.all([Data.get("live-data", `live/${lt.date}.json`), S.themesDate === lt.date ? null : Data.get("live-data", "live/themes.json")]);
    if (th) { S.themes = th.themes || {}; S.themesDate = th.date; }
    if (day) { S.day = day; S.alertCache = null; }
  }
  async function loadMarket() {
    const m = await Data.get("market-data", "market.json");
    if (!m) return;
    $("#strip").innerHTML = (m.items || []).map((x) => `<span>${esc(x.name)}<b class="${x.chg > 0 ? "up" : x.chg < 0 ? "dn" : ""}">${(+x.price).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${x.chg > 0 ? "+" : ""}${(+x.chg).toFixed(2)}%</b></span>`).join("");
  }
  const once = (key, branch, path, empty) => {
    if (S[key] || S[key + "P"]) return;
    S[key + "P"] = Data.get(branch, path).then((v) => { S[key] = v || empty; S[key + "P"] = null; render(); });
  };
  async function tick() {
    await Promise.all([loadLive(), loadMarket()]);
    if (["home", "brief", "flow", "radar", "pattern", "watch"].includes(S.tab) || S.stk) render(true);
  }
  setInterval(() => { $("#clock").textContent = kst().toISOString().slice(5, 16).replace("T", " ") + " KST"; }, 1000);

  // ── 공통 ──
  function timeBar() {
    const sn = S.day.snaps, i = S.follow ? sn.length - 1 : Math.min(S.tIdx ?? sn.length - 1, sn.length - 1);
    return { t: sn[i].t, html: `<input type="range" id="tr" min="0" max="${sn.length - 1}" value="${i}" aria-label="시각"><span class="pill" id="tl">${sn[i].t}${S.follow ? " · 실시간" : " · 다시보기"}</span>` };
  }
  function bindTime() {
    const r = $("#tr"); if (!r) return;
    r.oninput = () => { $("#tl").textContent = S.day.snaps[+r.value].t; };
    r.onchange = () => { S.tIdx = +r.value; S.follow = S.tIdx === S.day.snaps.length - 1; render(); };
  }
  const noData = () => `<div class="empty">아직 장중 데이터가 없습니다.<br>수집기(collector)가 돌고 있는지 확인하세요.</div>`;
  const loading = '<div class="empty">불러오는 중…</div>';
  const table = (rows, cols) => `<table>${rows.map((r) => `<tr>${cols.map((c) => `<td class="${c.r ? "r" : ""}">${c.f(r)}</td>`).join("")}</tr>`).join("")}</table>`;
  const STK = [{ f: (x) => nlink(x[0], x[1]) + newsIcon(x[1]) }, { r: 1, f: (x) => pct(x[2]) }, { r: 1, f: (x) => won(x[3]) }];
  function newsIcon(name) {
    const F = S.news?.feat; if (!F || !name) return "";
    const n = F.find((a) => a.title.includes(name));
    return n ? ` <a class="nw" href="${esc(n.url)}" target="_blank" rel="noopener" title="${esc(n.title)}">기사</a>` : "";
  }
  function alertsNow() {
    if (!S.day?.snaps?.length) return [];
    if (!S.alertCache) S.alertCache = Radar.alerts(S.day, S.themes);
    return S.alertCache;
  }
  const KIND = { top: "1위", second: "2위", in: "유입", up: "상한가" };
  const alertList = (A, n) => A.length ? `<ul class="alerts">${A.slice(-n).reverse().map((a) => `<li><b>${esc(a.t)}</b> <span class="pill k-${a.kind}">${KIND[a.kind]}</span> ${esc(a.text)}</li>`).join("")}</ul>` : '<div class="mu">아직 알림이 없습니다</div>';

  // 선 그래프: lines = [{pts:[[분, 값]], color, name}] → 09:00~15:30 축
  function lineChart(lines, opt = {}) {
    const W = 600, H = opt.h || 150, m0 = 540, m1 = 930, pad = 4;
    const all = lines.flatMap((l) => l.pts.map((p) => p[1]));
    if (!all.length) return '<div class="mu">데이터 없음</div>';
    let lo = Math.min(...all), hi = Math.max(...all);
    if (opt.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const sp = hi - lo || 1;
    const X = (m) => ((Math.max(m0, Math.min(m1, m)) - m0) / (m1 - m0)) * W, Y = (v) => H - pad - ((v - lo) / sp) * (H - 2 * pad);
    const grid = [600, 660, 720, 780, 840, 900].map((m) => `<line x1="${X(m)}" x2="${X(m)}" y1="0" y2="${H}" class="gl"/>`).join("");
    const zero = opt.zero ? `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="zl"/>` : "";
    const base = opt.base != null ? `<line x1="0" x2="${W}" y1="${Y(opt.base)}" y2="${Y(opt.base)}" class="zl"/>` : "";
    const ls = lines.map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="2" vector-effect="non-scaling-stroke" points="${l.pts.map((p) => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ")}"/>`).join("");
    const legend = lines.length > 1 ? `<div class="legend">${lines.map((l) => `<span><i style="background:${l.color}"></i>${esc(l.name)} ${l.last != null ? l.last : ""}</span>`).join("")}</div>` : "";
    return `${legend}<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">${grid}${zero}${base}${ls}</svg><div class="axis"><span>9시</span><span>10</span><span>11</span><span>12</span><span>13</span><span>14</span><span>15</span></div>`;
  }
  const series = (key, pick) => (S.day?.snaps || []).filter((s) => s[key] && s.t >= "09:00" && s.t <= "15:35").map((s) => [toMin(s.t), pick(s[key])]).filter((p) => p[1] != null && !isNaN(p[1]));
  const lastOf = (key) => [...(S.day?.snaps || [])].reverse().find((s) => s[key] && Object.keys(s[key]).length)?.[key] || null;

  // ── 오늘 기록(장중엔 실시간으로 계산) ──
  function liveEntry() {
    if (!S.day?.snaps?.length) return null;
    const R = Radar.build(S.day, S.themes, {});
    if (!R) return null;
    const last = S.day.snaps[S.day.snaps.length - 1], seen = new Set(), feats = [];
    const ETF = /KODEX|TIGER|KBSTAR|RISE|ACE|SOL |HANARO|KOSEF|ARIRANG|PLUS|ETN|레버리지|인버스|선물|액티브/;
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
    if (S.day && S.day.date === ds && !S.day.sample) return liveEntry() || S.hist?.days?.[ds];
    if (S.day?.sample && S.day.date === ds) return liveEntry();
    return S.hist?.days?.[ds] || null;
  }

  // ── 달력 공통 ──
  function calendar(cellFn) {
    const [y, m] = S.ym.split("-").map(Number), first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let h = "일월화수목금토".split("").map((d) => `<div class="h">${d}</div>`).join("");
    for (let i = 0; i < first.getUTCDay(); i++) h += `<div class="d x"></div>`;
    for (let d = 1; d <= days; d++) {
      const ds = `${S.ym}-${String(d).padStart(2, "0")}`;
      h += `<div class="d${ds === today() ? " today" : ""}${ds === S.sel ? " sel" : ""}" data-d="${ds}" tabindex="0"><div class="n">${d}</div>${cellFn(ds)}</div>`;
    }
    return `<div class="bar"><button class="chip" id="pm" aria-label="이전 달">◀</button><h2>${y}년 ${m}월</h2><button class="chip" id="nm" aria-label="다음 달">▶</button></div><div class="cal">${h}</div>`;
  }
  function bindCal() {
    const mv = (k) => { const [y, m] = S.ym.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + k, 1)); S.ym = d.toISOString().slice(0, 7); render(); };
    $("#pm") && ($("#pm").onclick = () => mv(-1)); $("#nm") && ($("#nm").onclick = () => mv(1));
    document.querySelectorAll(".cal .d[data-d]").forEach((el) => el.onclick = el.onkeydown = (e) => { if (e.type === "keydown" && e.key !== "Enter") return; S.sel = el.dataset.d; S.selUser = true; render(); });
  }

  // ── 홈: 주도테마 달력 ──
  const idxLine = (I, V) => !I ? "" : `<div class="mk">${[["k", "코스피"], ["q", "코스닥"]].filter(([k]) => I[k]).map(([k, n]) => `<div><b>${n}</b> ${I[k][0].toLocaleString(undefined, { maximumFractionDigits: 2 })} ${pct(I[k][1])}
      <span class="mu">대금 ${won(I[k][2])} · ▲${I[k][3]} ▼${I[k][4]}${I[k][5] ? ` · 상한 ${I[k][5]}` : ""}</span>
      ${V?.[k] ? `<span class="inv">외국인 ${sgn(V[k].f)} 기관 ${sgn(V[k].o)} 개인 ${sgn(V[k].i)}</span>` : ""}</div>`).join("")}</div>`;
  const pname = (x) => Array.isArray(x) ? nlink(x[0], x[1]) : esc(x);
  function home() {
    once("hist", "history-data", "history.json", { days: {} });
    if (!S.hist) return loading;
    const N = window.NOTES || {}, EV = window.EVENTS || [];
    if (!S.selUser) { // 사용자가 날짜를 고르기 전엔 기록이 있는 가장 최근 날
      const ds = [...Object.keys(S.hist.days || {}), S.day?.date].filter(Boolean).sort();
      const pick = ds[ds.length - 1] || today();
      if (pick !== S.sel) { S.sel = pick; S.ym = pick.slice(0, 7); }
    }
    const cell = (ds) => {
      const d = dayEntry(ds);
      return (d?.themes || []).slice(0, 2).map((t, i) => `<i class="th${i}">${esc(t[0])}</i>`).join("") + (d?.feats?.length ? `<i class="mu">특징 ${d.feats.length}</i>` : "") + (N[ds] || DM[ds] ? `<i class="mu">✎ 메모</i>` : "");
    };
    const d = dayEntry(S.sel), n = N[S.sel], ev = EV.filter((e) => e.date === S.sel || (e.until && e.date <= S.sel && S.sel <= e.until));
    let det = `<div class="bar"><h2>${esc(S.sel)}</h2>${d?.live ? `<span class="pill hot">장중 ${esc(d.t)} 기준</span>` : d ? `<span class="pill">장 마감 기록</span>` : ""}</div>`;
    if (!d && !n && !ev.length) det += '<div class="mu card">이 날 기록이 없습니다.</div>';
    det += `<details class="card dm"${DM[S.sel] ? " open" : ""}><summary>내 메모${DM[S.sel] ? "" : ' <span class="mu">(이 기기에만 저장)</span>'}</summary><textarea id="dmemo" placeholder="이 날 시장 한 줄 정리, 매매 기록…">${esc(DM[S.sel] || "")}</textarea></details>`;
    if (d) det += idxLine(d.idx, d.inv);
    if (n?.comment) det += `<div class="card note"><b>한마디</b> ${esc(n.comment)}</div>`;
    if (d) {
      det += `<div class="sec">주도테마</div><div class="grid">${d.themes.map((t, i) => `<div class="card"><h3><span class="rank">${i + 1}</span>${esc(t[0])}</h3><div class="sub">테마 대금 ${won(t[1])}</div>${table(t[2], STK)}</div>`).join("") || '<div class="mu">2% 넘게 오른 테마가 없었습니다</div>'}</div>`;
      det += `<div class="grid two">
        <div><div class="sec">특징주 <span class="mu">상한가 · 15%↑ & 대금 300억↑</span></div><div class="card">${d.feats?.length ? table(d.feats, STK) : '<span class="mu">없음</span>'}</div></div>
        <div><div class="sec">신고가 <span class="mu">250일</span></div><div class="card">${d.highs?.length ? table(d.highs.slice(0, 20), STK) : '<span class="mu">없음</span>'}</div></div></div>`;
      if (d.pmIn?.length) det += `<div class="sec">오후 유입 <span class="mu">14:00 이후 대금 500억↑</span></div><div class="card">${table(d.pmIn, [STK[0], STK[1], { r: 1, f: (x) => "+" + won(x[3]) }])}</div>`;
      det += `<div class="sec">수급 패턴</div><div class="card pats">${[1, 2, 3, 4].map((k) => `<div><b>${k}. ${Radar.NAMES[k]}</b><span>${(d.patterns?.[k] || []).slice(0, 12).map(pname).join(", ") || "-"}</span></div>`).join("")}</div>`;
      if (d.alerts?.length) det += `<div class="sec">레이더 알림</div><div class="card">${alertList(d.alerts, 15)}</div>`;
    }
    if (ev.length) det += `<div class="sec">일정</div><div class="card">${ev.map((e) => `<div>${e.hot ? "● " : ""}${esc(e.title)} <span class="mu">${e.time ? esc(e.time) : ""}</span></div>`).join("")}</div>`;
    return calendar(cell) + det;
  }

  // ── 1분시황 ──
  function brief() {
    once("hist", "history-data", "history.json", { days: {} });
    once("news", "news-data", "news.json", { themes: [] });
    if (!S.day?.snaps?.length) return noData();
    const I = lastOf("idx"), V = lastOf("inv"), last = S.day.snaps[S.day.snaps.length - 1];
    const R = Radar.build(S.day, S.themes, {});
    // 돈의 양: 최근 20일 같은 시각까지 비례한 평균 대금과 비교
    const past = Object.values(S.hist?.days || {}).filter((x) => x.idx).slice(-20);
    const el = Math.max(0.05, Math.min(1, (toMin(last.t) - 540) / 390));
    const lvl = (k) => {
      if (!I?.[k] || past.length < 3) return "";
      const avg = past.reduce((s, x) => s + (x.idx[k]?.[2] || 0), 0) / past.length * el, r = I[k][2] / avg;
      return `<span class="pill ${r >= 1.2 ? "hot" : r <= 0.8 ? "" : "ok"}">${r >= 1.2 ? "많음" : r <= 0.8 ? "적음" : "보통"} ${(r * 100).toFixed(0)}%</span>`;
    };
    const ups = (last.s || []).concat(last.up || []).filter((r) => r[2] >= 29.5).length;
    const hotNews = (S.news?.themes || []).filter((t) => t.hot).map((t) => t.theme);
    const D = S.dart?.items?.filter((x) => x.date === S.day.date) || [];
    once("dart", "dart-data", "dart.json", { items: [] });
    return `<div class="bar"><h2>${esc(S.day.date)} ${esc(last.t)} 시황</h2></div>
      <div class="grid">
        <div class="card"><h3>돈의 양 · 방향</h3>${I ? [["k", "코스피"], ["q", "코스닥"]].filter(([k]) => I[k]).map(([k, n]) => `<div class="row"><b>${n}</b> ${I[k][0].toLocaleString(undefined, { maximumFractionDigits: 2 })} ${pct(I[k][1])}<span class="r">대금 ${won(I[k][2])} ${lvl(k)}</span></div><div class="sub">상승 ${I[k][3]} · 하락 ${I[k][4]} · 상한가 ${I[k][5]} · 하한가 ${I[k][6]}</div>`).join("") : '<span class="mu">지수 데이터 없음</span>'}
          <div class="sub">${past.length < 3 ? "장 마감 기록이 3일 쌓이면 대금 많음·보통·적음을 표시합니다" : `대금 비교: 최근 ${past.length}일 평균을 지금 시각까지 비례해 본 값`}</div></div>
        <div class="card"><h3>투자자 순매수 <span class="mu">억원</span></h3>${V ? `<table><tr><td></td><td class="r mu">외국인</td><td class="r mu">기관</td><td class="r mu">개인</td></tr>${[["k", "코스피"], ["q", "코스닥"]].filter(([k]) => V[k]).map(([k, n]) => `<tr><td>${n}</td><td class="r">${sgn(V[k].f)}</td><td class="r">${sgn(V[k].o)}</td><td class="r">${sgn(V[k].i)}</td></tr>`).join("")}</table>` : '<span class="mu">수급 데이터 없음</span>'}
          <div class="sub"><a href="#flow">지수·수급 자세히 →</a></div></div>
        <div class="card"><h3>주도테마</h3>${R.themes.slice(0, 4).map((g, i) => `<div class="row"><span class="rank">${i + 1}</span> <b>${esc(g.name)}</b> <span class="mu">${won(g.sum)}</span><span class="r">${esc(g.stocks[0].name)} ${pct(g.stocks[0].rate)}</span></div>`).join("") || '<span class="mu">아직 없음</span>'}
          <div class="sub">상한가 ${ups}종목${R.pmIn.length ? ` · 오후 유입 ${R.pmIn.slice(0, 3).map((x) => esc(x.name)).join(", ")}` : ""}</div></div>
      </div>
      <div class="chips">${D.filter((x) => x.kind === "수주").length ? `<a class="chip" href="#dart">오늘 수주 공시 ${D.filter((x) => x.kind === "수주").length}건</a>` : ""}${hotNews.map((t) => `<a class="chip" href="#news">뉴스 급증 ${esc(t)}</a>`).join("")}</div>
      <div class="grid two">
        <div class="card"><h3>지수 흐름 <span class="mu">등락률 %</span></h3>${lineChart([{ name: "코스피", color: "var(--up)", pts: series("idx", (x) => x.k?.[1]) }, { name: "코스닥", color: "var(--acc)", pts: series("idx", (x) => x.q?.[1]) }], { zero: true })}</div>
        <div class="card"><h3>레이더 알림</h3>${alertList(alertsNow(), 12)}</div>
      </div>`;
  }

  // ── 지수·수급 ──
  const INV = [["f", "외국인"], ["o", "기관계"], ["i", "개인"], ["e", "기타법인"], ["sc", "금융투자"], ["iv", "투신"], ["pn", "연기금"], ["pe", "사모펀드"], ["ins", "보험"], ["bk", "은행"], ["jn", "기타금융"], ["na", "국가"]];
  function flow() {
    if (!S.day?.snaps?.length) return noData();
    const V = lastOf("inv"), I = lastOf("idx");
    const part = (k, n) => `<div class="card"><h3>${n} ${I?.[k] ? `${I[k][0].toLocaleString(undefined, { maximumFractionDigits: 2 })} ${pct(I[k][1])}` : ""}</h3>
      ${lineChart([{ name: n, color: "var(--tx)", pts: series("idx", (x) => x[k]?.[0]) }], { h: 110 })}
      <div class="sub">투자자 누적 순매수 (억원)</div>
      ${lineChart([{ name: "외국인", color: "var(--dn)", pts: series("inv", (x) => x[k]?.f), last: V?.[k] ? won(V[k].f) : "" }, { name: "기관", color: "var(--ok)", pts: series("inv", (x) => x[k]?.o), last: V?.[k] ? won(V[k].o) : "" }, { name: "개인", color: "var(--up)", pts: series("inv", (x) => x[k]?.i), last: V?.[k] ? won(V[k].i) : "" }], { zero: true, h: 140 })}
      ${V?.[k] ? table(INV.filter(([c]) => V[k][c] != null), [{ f: (r) => r[1] }, { r: 1, f: (r) => sgn(V[k][r[0]]) }]) : '<span class="mu">수급 데이터 없음</span>'}</div>`;
    return `<div class="bar"><h2>${esc(S.day.date)} 지수 · 수급</h2><span class="pill">${esc(S.day.snaps[S.day.snaps.length - 1].t)}</span></div>
      <div class="grid two">${part("k", "코스피")}${part("q", "코스닥")}</div>
      <p class="desc">키움 업종별 투자자 순매수(장중 잠정치, 억원). 장 마감 뒤 확정치와 다를 수 있습니다.</p>`;
  }

  // ── 주도테마(실시간 레이더) ──
  function radar() {
    once("news", "news-data", "news.json", { themes: [] });
    if (!S.day?.snaps?.length) return noData();
    const tb = timeBar(), R = Radar.build(S.day, S.themes, { t: tb.t });
    const rows = (list, extra) => `<table>${list.map((x) => `<tr><td>${nlink(x.code, x.name)}${newsIcon(x.name)}</td><td class="r">${pct(x.rate)}</td><td class="r">${won(x.amt)}</td>${extra ? `<td class="r mu">${extra(x)}</td>` : ""}</tr>`).join("")}</table>`;
    const card = (g, i) => `<div class="card"><h3><span class="rank">${i + 1}</span>${esc(g.name)}
        ${g.inflow != null && g.inflow >= Math.max(300, g.sum * (R.t >= "12:00" ? 0.07 : 0.2)) ? `<span class="pill hot">30분 +${won(g.inflow)}</span>` : ""}
        ${g.aft != null && g.aft >= Radar.C.PM_IN ? `<span class="pill pm">14시 이후 +${won(g.aft)}</span>` : ""}</h3>
      <div class="sub">테마 대금 ${won(g.sum)} · 평균 ${pct(g.avg)} · ${g.stocks.length}종목</div>${rows(g.stocks.slice(0, 8))}</div>`;
    const A = alertsNow().filter((a) => a.t <= R.t);
    return `<div class="bar"><h2>${esc(S.day.date)} 주도테마</h2>${S.day.sample ? '<span class="pill">예시 데이터</span>' : ""}${tb.html}</div>
      <details class="card al" ${A.length ? "open" : ""}><summary>레이더 알림 ${A.length}건</summary>${alertList(A, 8)}</details>
      <div class="grid">${R.themes.slice(0, 12).map(card).join("") || '<div class="empty">2% 넘게 오른 테마가 아직 없습니다</div>'}</div>
      ${R.pmIn.length ? `<div class="sec">오후 유입 (14:00 이후 대금 ${Radar.C.PM_IN}억↑)</div><div class="card">${rows(R.pmIn.slice(0, 15), (x) => "+" + won(x.aft))}</div>` : ""}
      ${R.solo.length ? `<div class="sec">개별 이슈</div><div class="card">${rows(R.solo.slice(0, 15))}</div>` : ""}
      ${R.big.length ? `<div class="sec">대형주 (지수 영향, 5% 미만 고대금)</div><div class="card">${rows(R.big.slice(0, 10))}</div>` : ""}`;
  }

  // ── 수급패턴 ──
  const DESC = {
    1: "10:30까지 들어온 돈(가격 오르며 붙은 대금)이 이후에도 70% 이상 남아 있음",
    2: "오전에 들어온 돈이 오후에 30% 넘게 빠졌다가 14:50 이후 다시 들어오며 끌어올림",
    3: "조용하던 종목에 13:00~14:50 돈이 들어왔다가 14:50 이후 던지는 물량이 나옴",
    4: "13:00 이후 가격이 직선에 가깝게 오르고, 오후 순유입이 쌓이며 고가 근처 유지",
  };
  function spark(curve) {
    if (!curve?.length) return "";
    const W = 300, H = 46, m0 = 540, m1 = 930;
    const ys = curve.map((p) => p.c), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), sp = hi - lo || 1;
    const X = (m) => ((m - m0) / (m1 - m0)) * W, Y = (v) => H - 3 - ((v - lo) / sp) * (H - 6);
    const marks = [630, 780, 890].map((m) => `<line x1="${X(m)}" x2="${X(m)}" y1="0" y2="${H}" class="gl"/>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${marks}<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="zl"/>
      <polyline fill="none" stroke="var(--acc)" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${curve.map((p) => X(p.m).toFixed(1) + "," + Y(p.c).toFixed(1)).join(" ")}"/></svg>`;
  }
  function pattern() {
    if (!S.day?.snaps?.length) return noData();
    const tb = timeBar(), P = Radar.patterns(S.day.snaps, tb.t);
    return `<div class="bar"><h2>${esc(S.day.date)} 수급 패턴</h2>${tb.html}</div>
      <p class="desc">노란 선 = 누적 순유입 추정(억). 점선 = 10:30 · 13:00 · 14:50. 2·3번은 15:00 이후, 4번은 오후 스냅샷이 10개 이상 쌓여야 판정합니다.</p>
      <div class="grid">${[1, 2, 3, 4].map((k) => `<div class="card"><h3>${k}. ${Radar.NAMES[k]} <span class="pill ok">${P[k].length}</span></h3><div class="desc">${DESC[k]}</div>
        ${P[k].slice(0, 12).map((x) => `<div class="pt"><span>${nlink(x.code, x.name)} ${pct(x.rate)}</span><span class="mu">${won(x.amt)}</span>${spark(x.curve)}</div>`).join("") || '<div class="mu">해당 없음</div>'}</div>`).join("")}</div>
      ${scoreCard()}`;
  }

  // ── 패턴 다음날 성적표 ──
  const ret = (a, b) => a && b ? (b / a - 1) * 100 : null;
  const avg = (v) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  function scoreCard() {
    once("score", "history-data", "scores.json", { days: {} });
    if (!S.score) return "";
    const days = Object.entries(S.score.days || {}).sort((a, b) => b[0].localeCompare(a[0]));
    const head = `<div class="sec">다음날 성적표 <span class="mu">패턴이 나온 날 종가에 샀다면 다음날 시가·고가·종가 수익률 (평균)</span></div>`;
    if (!days.length) return head + '<div class="card mu">장 마감 기록이 이틀 이상 쌓이면 여기에 패턴별 다음날 성적이 나옵니다.</div>';
    const rows = [1, 2, 3, 4].map((k) => {
      const R = days.flatMap(([, d]) => d[k] || []).filter((r) => r[2] && r[6]);
      const o = R.map((r) => ret(r[2], r[3])), h = R.map((r) => ret(r[2], r[4])), c = R.map((r) => ret(r[2], r[6]));
      return [k, R.length, avg(o), avg(h), avg(c), R.length ? c.filter((x) => x > 0).length / R.length * 100 : null];
    });
    const recent = days.slice(0, 10).map(([D, d]) => {
      const L = [1, 2, 3, 4].flatMap((k) => (d[k] || []).map((r) => [k, r])).filter(([, r]) => r[2]);
      if (!L.length) return "";
      return `<div class="sc"><b>${esc(D)}</b>${d.final ? "" : ' <span class="pill">다음날 대기</span>'}${L.map(([k, r]) => `<div class="row"><span class="pill ok">${k}</span>${nlink(r[0], r[1])}<span class="r mu">${r[6] ? `시가 ${pct(ret(r[2], r[3]))} · 고가 ${pct(ret(r[2], r[4]))} · 종가 ${pct(ret(r[2], r[6]))}` : "다음날 대기"}</span></div>`).join("")}</div>`;
    }).join("");
    return head + `<div class="card"><table><tr><td class="mu">패턴</td><td class="r mu">건수</td><td class="r mu">시가</td><td class="r mu">고가</td><td class="r mu">종가</td><td class="r mu">종가 상승 비율</td></tr>
      ${rows.map((r) => `<tr><td>${r[0]}. ${Radar.NAMES[r[0]]}</td><td class="r">${r[1]}</td><td class="r">${pct(r[2])}</td><td class="r">${pct(r[3])}</td><td class="r">${pct(r[4])}</td><td class="r">${r[5] == null ? "-" : r[5].toFixed(0) + "%"}</td></tr>`).join("")}</table>
      <div class="sub">${esc(S.score.updated || "")} 기준 · Yahoo 일봉 · 날짜당 패턴별 대금 상위 15종목. 건수가 적을 때는 참고만 하세요.</div></div>
      <details class="card"><summary>최근 기록</summary>${recent || '<div class="mu">없음</div>'}</details>`;
  }

  // ── 관심종목 ──
  function knownNames() {
    const m = new Map(), add = (c, n) => { if (c && n && !m.has(c)) m.set(c, n); };
    const last = S.day?.snaps?.[S.day.snaps.length - 1];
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
    const last = S.day?.snaps?.[S.day.snaps.length - 1];
    const now = new Map((last?.s || []).concat(last?.up || []).map((r) => [r[0], r]));
    const P = last ? Radar.patterns(S.day.snaps, last.t) : {};
    const hits = (c) => [1, 2, 3, 4].filter((k) => (P[k] || []).some((x) => x.code === c));
    setTimeout(() => {
      const q = $("#wq"), box = $("#wres");
      if (q) q.oninput = () => {
        const v = q.value.trim();
        box.innerHTML = !v ? "" : [...knownNames()].filter(([c, n]) => n.includes(v) || c.startsWith(v)).slice(0, 12).map(([c, n]) => `<button class="chip" data-add="${esc(c)}" data-an="${esc(n)}">＋ ${esc(n)}</button>`).join("") || '<span class="mu">최근 기록에 없는 이름입니다. 종목코드 6자리를 넣어 보세요.</span>';
        if (/^\d{6}$/.test(v) && !box.querySelector(`[data-add="${v}"]`)) box.innerHTML += `<button class="chip" data-add="${v}" data-an="${v}">＋ ${v}</button>`;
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
    return `<div class="bar"><h2>관심종목</h2><span class="pill">${L.length}종목 · 이 기기에만 저장</span></div>
      <div class="card"><input type="search" id="wq" placeholder="종목명 또는 코드로 추가" autocomplete="off"><div class="chips" id="wres"></div></div>
      ${L.length ? `<div class="grid">${L.map(([c, w]) => { const r = now.get(c), h = hits(c); return `<div class="card"><h3>${nlink(c, w.n)} ${r ? pct(r[2]) : ""}<span class="mu" style="margin-left:auto;font-size:12px">${r ? "대금 " + won(r[3]) : "오늘 상위권 밖"}</span></h3>
        ${h.length ? `<div>${h.map((k) => `<span class="pill ok">패턴 ${k} ${Radar.NAMES[k]}</span>`).join(" ")}</div>` : ""}
        <div class="sub">${esc(w.at || "")} 추가${SM[c] ? " · " + esc(SM[c].split("\n")[0].slice(0, 60)) : ""}</div></div>`; }).join("")}</div>`
        : '<div class="empty">어느 화면에서든 종목 이름을 누르고 <b>☆ 관심</b>을 누르면 여기에 모입니다.</div>'}
      <div class="chips" style="margin-top:14px"><button class="chip" id="wexp">백업 파일로 내보내기</button><label class="chip">백업 가져오기<input type="file" id="wimp" accept=".json" hidden></label></div>
      <p class="desc">관심종목과 메모는 서버에 올라가지 않고 이 브라우저에만 저장됩니다. 휴대폰과 PC를 같이 쓰려면 백업 파일로 옮기세요.</p>`;
  }

  // ── 종목 상세 ──
  function stockPts(code) {
    const pts = [];
    for (const s of S.day?.snaps || []) {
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
    let cum = 0; const flow = pts.map((p, i) => { if (i) cum += Math.sign(p.price - pts[i - 1].price) * Math.max(0, p.amt - pts[i - 1].amt); return [p.m, Math.round(cum)]; });
    const nowM = S.day?.snaps?.length ? Math.min(930, toMin(S.day.snaps[S.day.snaps.length - 1].t)) : 0;
    const j = pts.length >= 4 ? Radar.judge({ code, name, pts }, nowM) : null;
    const th = Object.entries(Radar.fixMap(S.themes)).filter(([, cs]) => cs.includes(code)).map(([n]) => n);
    const seen = new Set(), news = [...(S.news?.feat || []), ...(S.news?.themes || []).flatMap((t) => t.items)].filter((n) => n.title.includes(name) && !seen.has(n.url) && seen.add(n.url));
    const dart = (S.dart?.items || []).filter((x) => x.code === code);
    const past = pastOf(code, name);
    return `<div class="box" role="dialog" aria-label="${esc(name)} 상세">
      <div class="bar"><h2>${esc(name)} <span class="mu" style="font-size:13px">${esc(code)}</span></h2>${last ? pct(last.rate) + ` <span class="mu">대금 ${won(last.amt)}</span>` : ""}
        <button class="chip${W[code] ? " on" : ""}" id="star">${W[code] ? "★ 관심" : "☆ 관심"}</button>
        <a class="chip" href="${naver(code)}" target="_blank" rel="noopener">네이버 증권</a><button class="chip" id="ovx" aria-label="닫기" style="margin-left:auto">✕</button></div>
      ${th.length ? `<div class="chips">${th.slice(0, 12).map((t) => `<span class="pill">${esc(t)}</span>`).join("")}</div>` : ""}
      ${pts.length >= 2 ? `<div class="card"><h3>${esc(S.day.date)} 장중 ${j ? j.hit.map((k) => `<span class="pill ok">패턴 ${k} ${Radar.NAMES[k]}</span>`).join("") : ""}</h3>
        <div class="sub">등락률 %</div>${lineChart([{ name: "등락률", color: "var(--up)", pts: pts.map((p) => [p.m, p.rate]) }], { zero: true, h: 110 })}
        <div class="sub">누적 순유입 추정 (억, 오르며 붙은 대금 + / 내리며 붙은 대금 −)</div>${lineChart([{ name: "순유입", color: "var(--acc)", pts: flow }], { zero: true, h: 110 })}</div>`
        : `<div class="card mu">${S.day?.date ? esc(S.day.date) + " " : ""}장중 기록이 없습니다(거래대금 상위 120위·상승 종목 목록에 들지 않음).</div>`}
      <div class="sec">내 메모 <span class="mu">이 기기에만 저장</span></div><textarea id="smemo" placeholder="매수 이유, 목표가, 손절 기준…">${esc(SM[code] || "")}</textarea>
      <div class="grid two">
        <div><div class="sec">기사 <span class="mu">최근 24시간</span></div><div class="card news"><ul>${news.slice(0, 12).map((n) => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.press || "")} · ${esc(n.date || "")}</div></li>`).join("") || '<li class="mu">수집된 기사 없음</li>'}</ul></div></div>
        <div><div class="sec">공시</div><div class="card dart"><ul>${dart.slice(0, 12).map((x) => `<li><span class="pill">${esc(x.kind)}</span> <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.ratio != null ? ` <b class="${x.ratio >= 30 ? "up" : ""}">매출 대비 ${x.ratio}%</b>` : ""}<div class="meta">${esc(x.date)}</div></li>`).join("") || '<li class="mu">최근 주요 공시 없음</li>'}</ul></div></div>
      </div>
      <div class="sec">지난 기록</div><div class="card">${past.slice(0, 30).map(([D, r, c]) => `<div class="row"><b>${esc(D)}</b> <span>${r.map(esc).join(" · ")}</span>${c != null ? `<span class="r mu">다음날 종가 ${pct(c)}</span>` : ""}</div>`).join("") || '<span class="mu">장 마감 기록에 나온 적이 없습니다</span>'}</div>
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
  const closeOv = () => { S.stk = null; renderOv(); if (S.tab === "watch") render(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.stk) closeOv(); });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-c]");
    if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); S.stk = { code: a.dataset.c, name: a.dataset.n }; renderOv(); return; }
    const b = e.target.closest("[data-add]");
    if (b) { W[b.dataset.add] = { n: b.dataset.an, at: today() }; saveAll(); render(); }
  });

  // ── 일정 ──
  const CAT = { us: "美지표", fed: "통화정책", kr: "국내", earn: "실적", conf: "컨퍼런스", issue: "이슈", ipo: "공모", index: "지수" };
  function events() {
    const E = window.EVENTS || [], on = (e, ds) => e.date === ds || (e.until && e.date <= ds && ds <= e.until);
    const cell = (ds) => E.filter((e) => on(e, ds)).slice(0, 3).map((e) => `<i class="ev${e.hot ? " hot" : ""}">${esc(e.title)}</i>`).join("");
    const list = S.sel ? E.filter((e) => on(e, S.sel)) : E.filter((e) => e.date >= today()).slice(0, 20);
    return calendar(cell) + `<div class="sec">${S.sel || "다가오는 일정"}</div><div class="card">${list.map((e) => `<div class="pt"><span>${e.hot ? "● " : ""}${esc(e.title)}</span><span class="mu">${esc(e.date)}${e.time ? " " + esc(e.time) : ""} · ${CAT[e.cat] || esc(e.cat)}</span></div>`).join("") || '<span class="mu">일정 없음</span>'}</div>`;
  }

  // ── 뉴스 ──
  function mini(series) {
    if (!series || series.length < 2) return "";
    const v = series.map((x) => x[1]), hi = Math.max(...v) || 1, W = 120, H = 28;
    return `<svg class="mini" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="최근 기사량"><polyline fill="none" stroke="var(--acc)" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${v.map((y, i) => (i / (v.length - 1) * W).toFixed(1) + "," + (H - 2 - y / hi * (H - 4)).toFixed(1)).join(" ")}"/></svg>`;
  }
  function news() {
    once("news", "news-data", "news.json", { themes: [] });
    if (!S.news) return loading;
    let T = (S.news.themes || []).slice();
    if (!T.length) return '<div class="empty">뉴스 데이터가 아직 없습니다(평일 07:00·08:20·09~15시 매시·16:00·20:00에 수집).</div>';
    if (S.nSort === "ratio") T.sort((a, b) => b.ratio - a.ratio);
    const okL = (n) => S.nLabel.every((l) => (n.labels || []).includes(l));
    T = T.map((t) => ({ ...t, show: t.items.filter(okL) })).filter((t) => !S.nLabel.length || t.show.length);
    setTimeout(() => {
      document.querySelectorAll("[data-lb]").forEach((b) => b.onclick = () => { const l = b.dataset.lb; S.nLabel = S.nLabel.includes(l) ? S.nLabel.filter((x) => x !== l) : [...S.nLabel, l]; render(); });
      document.querySelectorAll("[data-ns]").forEach((b) => b.onclick = () => { S.nSort = b.dataset.ns; render(); });
      document.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => document.getElementById(b.dataset.go)?.scrollIntoView({ behavior: "smooth" }));
    });
    const LB = { 신선: "처음 나온 재료", 연속: "며칠째 이어지는 재료", 확장: "큰 금액·빅네임·최대 같은 재료" };
    return `<div class="bar"><h2>당일 뉴스</h2><span class="pill">${esc(S.news.updated || "")} · ${esc(S.news.source || "")}</span></div>
      <div class="chips"><span class="mu">재료</span>${Object.entries(LB).map(([l, d]) => `<button class="chip lb-${l}${S.nLabel.includes(l) ? " on" : ""}" data-lb="${l}" title="${d}">${l}</button>`).join("")}
        <span class="mu">정렬</span><button class="chip${S.nSort === "count" ? " on" : ""}" data-ns="count">기사량</button><button class="chip${S.nSort === "ratio" ? " on" : ""}" data-ns="ratio">관심도 배수</button></div>
      <div class="chips">${T.map((t, i) => `<button class="chip" data-go="nt${i}">${esc(t.theme)}${t.hot ? " ▲" : ""}</button>`).join("")}</div>
      <div class="grid news">${T.map((t, i) => `<div class="card" id="nt${i}"><h3>${esc(t.theme)} ${t.hot ? `<span class="pill hot">관심 ${t.ratio.toFixed(1)}배</span>` : ""}</h3>
        <div class="sub row">24시간 기사 ${t.count}건${t.series?.length > 1 ? ` · 평소 대비 ${t.ratio.toFixed(1)}배` : ""}<span class="r">${mini(t.series)}</span></div>
        <ul>${t.show.map((n) => `<li>${(n.labels || []).map((l) => `<span class="pill lb-${l}">${l}</span> `).join("")}<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.press)} · ${esc(n.date)}${n.n > 1 ? ` · ${n.n}개 언론` : ""}</div></li>`).join("") || '<li class="mu">조건에 맞는 기사 없음</li>'}</ul></div>`).join("")}</div>
      ${S.news.feat?.length ? `<div class="sec">특징주 기사 <span class="mu">최근 24시간</span></div><div class="card news"><ul>${S.news.feat.slice(0, 40).map((n) => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.press)} · ${esc(n.date)}</div></li>`).join("")}</ul></div>` : ""}`;
  }

  // ── 공시 ──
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
    const info = (x) => x.kind !== "수주" ? "" : `<div class="ct">${x.amt ? `계약 ${won(x.amt / 1e8)}` : "계약금액 확인 전"}${x.ratio != null ? ` · <b class="${x.ratio >= 30 ? "big" : ""}">매출 대비 ${x.ratio}%</b>` : ""}${x.party ? ` · ${esc(x.party)}` : ""}</div>`;
    return `<div class="bar"><h2>주요 공시</h2><span class="pill">${esc(S.dart.updated || "")}</span></div>
      <div class="chips">${kinds.map((k) => `<button class="chip${k === S.dartKind ? " on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join("")}
        <button class="chip${S.dartMin ? " on" : ""}" id="dmin">수주 10% 미만 숨기기${hidden ? ` (${hidden})` : ""}</button></div>
      <div class="card dart"><ul>${list.slice(0, 200).map((x) => `<li><span class="pill">${esc(x.kind)}</span> <b>${x.code ? nlink(x.code, x.corp) : esc(x.corp)}</b> <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${info(x)}<div class="meta">${esc(x.date)} · ${esc(x.market || "")}</div></li>`).join("")}</ul></div>
      <p class="desc">수주 공시는 원문에서 계약금액·매출액 대비 비율을 읽어 붙입니다. 공시 직후에는 원문이 늦게 열려 비어 있을 수 있습니다. 30% 이상은 굵게.</p>`;
  }

  function render(auto) {
    // 자동 새로고침 때 입력 중이면 건드리지 않음
    if (auto === true && document.activeElement?.matches("textarea, input[type=search], input[type=text]")) return;
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
    const f = { home, brief, flow, radar, pattern, watch, news, events, dart }[S.tab] || home;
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
