/* 화면 */
(() => {
  "use strict";
  const C = window.CFG, $ = (s) => document.querySelector(s), main = $("#main");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const won = (v) => v == null ? "-" : v >= 10000 ? (v / 10000).toFixed(2) + "조" : Math.round(v).toLocaleString() + "억";
  const pct = (v) => `<span class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${(+v).toFixed(2)}%</span>`;
  const nlink = (code, name) => `<a href="https://finance.naver.com/item/main.naver?code=${esc(code)}" target="_blank" rel="noopener">${esc(name)}</a>`;
  const kst = () => new Date(Date.now() + 9 * 3600e3);
  const today = () => kst().toISOString().slice(0, 10);
  document.title = C.SITE_NAME; $("#siteName").textContent = C.SITE_NAME;

  const S = { tab: location.hash.slice(1) || "radar", day: null, themes: {}, tIdx: null, follow: true, hist: null, news: null, dart: null, ym: today().slice(0, 7), sel: null, dartKind: "전체" };

  // ── 탭 ──
  document.querySelectorAll("#tabs button").forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; location.hash = S.tab; render(); });
  window.addEventListener("hashchange", () => { S.tab = location.hash.slice(1) || "radar"; render(); });

  // ── 데이터 ──
  async function loadLive() {
    const lt = await Data.get("live-data", "live/latest.json");
    if (!lt) return;
    const [day, th] = await Promise.all([Data.get("live-data", `live/${lt.date}.json`), S.themesDate === lt.date ? null : Data.get("live-data", "live/themes.json")]);
    if (th) { S.themes = th.themes || {}; S.themesDate = th.date; }
    if (day) S.day = day;
  }
  async function loadMarket() {
    const m = await Data.get("market-data", "market.json");
    if (!m) return;
    $("#strip").innerHTML = (m.items || []).map((x) => `<span>${esc(x.name)}<b class="${x.chg > 0 ? "up" : x.chg < 0 ? "dn" : ""}">${(+x.price).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${x.chg > 0 ? "+" : ""}${(+x.chg).toFixed(2)}%</b></span>`).join("");
  }
  async function tick() {
    await Promise.all([loadLive(), loadMarket()]);
    if (S.tab === "radar" || S.tab === "pattern") render();
  }
  setInterval(() => { $("#clock").textContent = kst().toISOString().slice(5, 16).replace("T", " ") + " KST"; }, 1000);

  // ── 공통: 시각 슬라이더 ──
  function timeBar() {
    const sn = S.day.snaps, i = S.follow ? sn.length - 1 : Math.min(S.tIdx ?? sn.length - 1, sn.length - 1);
    return { t: sn[i].t, html: `<input type="range" id="tr" min="0" max="${sn.length - 1}" value="${i}"><span class="pill" id="tl">${sn[i].t}${S.follow ? " · 실시간" : " · 다시보기"}</span>` };
  }
  function bindTime() {
    const r = $("#tr"); if (!r) return;
    r.oninput = () => { $("#tl").textContent = S.day.snaps[+r.value].t; };
    r.onchange = () => { S.tIdx = +r.value; S.follow = S.tIdx === S.day.snaps.length - 1; render(); };
  }
  const noData = () => `<div class="empty">아직 장중 데이터가 없습니다.<br>수집기(collector)가 돌고 있는지 확인하세요.</div>`;

  // ── 주도테마 ──
  function radar() {
    if (!S.day?.snaps?.length) return noData();
    const tb = timeBar(), R = Radar.build(S.day, S.themes, { t: tb.t });
    const rows = (list, extra) => `<table>${list.map((x) => `<tr><td>${nlink(x.code, x.name)}</td><td class="r">${pct(x.rate)}</td><td class="r">${won(x.amt)}</td>${extra ? `<td class="r mu">${extra(x)}</td>` : ""}</tr>`).join("")}</table>`;
    const card = (g, i) => `<div class="card"><h3><span class="rank">${i + 1}</span>${esc(g.name)}
        ${g.inflow != null && g.inflow >= Math.max(300, g.sum * (R.t >= "12:00" ? 0.07 : 0.2)) ? `<span class="pill hot">30분 +${won(g.inflow)}</span>` : ""}
        ${g.aft != null && g.aft >= Radar.C.PM_IN ? `<span class="pill pm">14시 이후 +${won(g.aft)}</span>` : ""}</h3>
      <div class="sub">테마 대금 ${won(g.sum)} · 평균 ${pct(g.avg)} · ${g.stocks.length}종목</div>${rows(g.stocks.slice(0, 8))}</div>`;
    return `<div class="bar"><h2>${esc(S.day.date)} 주도테마</h2>${S.day.sample ? '<span class="pill">예시 데이터</span>' : ""}${tb.html}</div>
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
    const marks = [630, 780, 890].map((m) => `<line x1="${X(m)}" x2="${X(m)}" y1="0" y2="${H}" stroke="#334" stroke-dasharray="2 3"/>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${marks}<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="#445"/>
      <polyline fill="none" stroke="var(--acc)" stroke-width="1.6" points="${curve.map((p) => X(p.m).toFixed(1) + "," + Y(p.c).toFixed(1)).join(" ")}"/></svg>`;
  }
  function pattern() {
    if (!S.day?.snaps?.length) return noData();
    const tb = timeBar(), P = Radar.patterns(S.day.snaps, tb.t);
    return `<div class="bar"><h2>${esc(S.day.date)} 수급 패턴</h2>${tb.html}</div>
      <p class="desc">노란 선 = 누적 순유입 추정(억). 점선 = 10:30 · 13:00 · 14:50. 2·3번은 15:00 이후, 4번은 오후 스냅샷이 10개 이상 쌓여야 판정합니다.</p>
      <div class="grid">${[1, 2, 3, 4].map((k) => `<div class="card"><h3>${k}. ${Radar.NAMES[k]} <span class="pill ok">${P[k].length}</span></h3><div class="desc">${DESC[k]}</div>
        ${P[k].slice(0, 12).map((x) => `<div class="pt"><span>${nlink(x.code, x.name)} ${pct(x.rate)}</span><span class="mu">${won(x.amt)}</span>${spark(x.curve)}</div>`).join("") || '<div class="mu">해당 없음</div>'}</div>`).join("")}</div>`;
  }

  // ── 달력 공통 ──
  function calendar(cellFn) {
    const [y, m] = S.ym.split("-").map(Number), first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let h = "일월화수목금토".split("").map((d) => `<div class="h">${d}</div>`).join("");
    for (let i = 0; i < first.getUTCDay(); i++) h += `<div class="d x"></div>`;
    for (let d = 1; d <= days; d++) {
      const ds = `${S.ym}-${String(d).padStart(2, "0")}`;
      h += `<div class="d${ds === today() ? " today" : ""}${ds === S.sel ? " sel" : ""}" data-d="${ds}"><div class="n">${d}</div>${cellFn(ds)}</div>`;
    }
    return `<div class="bar"><button class="chip" id="pm">◀</button><h2>${y}년 ${m}월</h2><button class="chip" id="nm">▶</button></div><div class="cal">${h}</div>`;
  }
  function bindCal() {
    const mv = (k) => { const [y, m] = S.ym.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + k, 1)); S.ym = d.toISOString().slice(0, 7); render(); };
    $("#pm") && ($("#pm").onclick = () => mv(-1)); $("#nm") && ($("#nm").onclick = () => mv(1));
    document.querySelectorAll(".cal .d[data-d]").forEach((el) => el.onclick = () => { S.sel = el.dataset.d; render(); });
  }

  // ── 기록(장 마감 자동 기록 + 직접 메모) ──
  function history() {
    if (!S.hist) { Data.get("history-data", "history.json").then((h) => { S.hist = h || { days: {} }; render(); }); return '<div class="empty">불러오는 중…</div>'; }
    const D = S.hist.days || {}, N = window.NOTES || {};
    const cell = (ds) => (D[ds]?.themes || []).slice(0, 2).map((t) => `<i>${esc(t[0])}</i>`).join("") + (N[ds] ? `<i class="mu">✎</i>` : "");
    let detail = "";
    if (S.sel) {
      const d = D[S.sel], n = N[S.sel];
      detail = `<div class="sec">${S.sel}</div>` + (n?.comment ? `<div class="card" style="margin-bottom:10px">${esc(n.comment)}</div>` : "") +
        (d ? `<div class="grid">${d.themes.map((t, i) => `<div class="card"><h3><span class="rank">${i + 1}</span>${esc(t[0])}</h3><div class="sub">테마 대금 ${won(t[1])}</div><table>${t[2].map((s) => `<tr><td>${nlink(s[0], s[1])}</td><td class="r">${pct(s[2])}</td><td class="r">${won(s[3])}</td></tr>`).join("")}</table></div>`).join("")}
          <div class="card"><h3>수급 패턴</h3>${[1, 2, 3, 4].map((k) => `<div class="sub"><b>${k}. ${Radar.NAMES[k]}</b><br>${(d.patterns?.[k] || []).map(esc).join(", ") || "-"}</div>`).join("")}</div></div>`
          : '<div class="mu">이 날 자동 기록이 없습니다.</div>');
    }
    return calendar(cell) + detail;
  }

  // ── 일정 ──
  const CAT = { us: "美지표", fed: "통화정책", kr: "국내", earn: "실적", conf: "컨퍼런스", issue: "이슈", ipo: "공모", index: "지수" };
  function events() {
    const E = window.EVENTS || [], on = (e, ds) => e.date === ds || (e.until && e.date <= ds && ds <= e.until);
    const cell = (ds) => E.filter((e) => on(e, ds)).slice(0, 3).map((e) => `<i class="ev${e.hot ? " hot" : ""}">${esc(e.title)}</i>`).join("");
    const list = S.sel ? E.filter((e) => on(e, S.sel)) : E.filter((e) => e.date >= today()).slice(0, 20);
    return calendar(cell) + `<div class="sec">${S.sel || "다가오는 일정"}</div><div class="card">${list.map((e) => `<div class="pt"><span>${e.hot ? "🔴 " : ""}${esc(e.title)}</span><span class="mu">${esc(e.date)}${e.time ? " " + esc(e.time) : ""} · ${CAT[e.cat] || esc(e.cat)}</span></div>`).join("") || '<span class="mu">일정 없음</span>'}</div>`;
  }

  // ── 뉴스 ──
  function news() {
    if (!S.news) { Data.get("news-data", "news.json").then((n) => { S.news = n || { themes: [] }; render(); }); return '<div class="empty">불러오는 중…</div>'; }
    const T = S.news.themes || [];
    if (!T.length) return '<div class="empty">뉴스 데이터가 아직 없습니다(평일 07:00·08:20·12:00·16:00·20:00에 수집).</div>';
    return `<div class="bar"><h2>당일 뉴스</h2><span class="pill">${esc(S.news.updated || "")}</span></div>
      <div class="chips">${T.map((t, i) => `<a class="chip" href="#news" onclick="document.getElementById('nt${i}').scrollIntoView();return false">${esc(t.theme)} ${t.hot ? "🔥" : ""}</a>`).join("")}</div>
      <div class="grid news">${T.map((t, i) => `<div class="card" id="nt${i}"><h3>${esc(t.theme)} ${t.hot ? `<span class="pill hot">관심 ${t.ratio.toFixed(1)}배</span>` : ""}</h3><div class="sub">24시간 기사 ${t.count}건</div>
        <ul>${t.items.map((n) => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.press)} · ${esc(n.date)}${n.n > 1 ? ` · ${n.n}개 언론` : ""}</div></li>`).join("")}</ul></div>`).join("")}</div>`;
  }

  // ── 공시 ──
  function dart() {
    if (!S.dart) { Data.get("dart-data", "dart.json").then((n) => { S.dart = n || { items: [] }; render(); }); return '<div class="empty">불러오는 중…</div>'; }
    const I = S.dart.items || [], kinds = ["전체", ...new Set(I.map((x) => x.kind))];
    const list = S.dartKind === "전체" ? I : I.filter((x) => x.kind === S.dartKind);
    if (!I.length) return '<div class="empty">공시 데이터가 아직 없습니다(DART API 키 설정 필요).</div>';
    setTimeout(() => document.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => { S.dartKind = b.dataset.k; render(); }));
    return `<div class="bar"><h2>주요 공시</h2><span class="pill">${esc(S.dart.updated || "")}</span></div>
      <div class="chips">${kinds.map((k) => `<button class="chip${k === S.dartKind ? " on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join("")}</div>
      <div class="card dart"><ul>${list.slice(0, 200).map((x) => `<li><span class="pill">${esc(x.kind)}</span> <b>${esc(x.corp)}</b> <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><div class="meta">${esc(x.date)} · ${esc(x.market || "")}</div></li>`).join("")}</ul></div>`;
  }

  function render() {
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
    const f = { radar, pattern, history, events, news, dart }[S.tab] || radar;
    main.innerHTML = f();
    bindTime(); bindCal();
  }
  render();
  tick();
  setInterval(() => { if (S.follow) tick(); }, C.POLL_SEC * 1000);
  if ("serviceWorker" in navigator && !C.LOCAL) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
