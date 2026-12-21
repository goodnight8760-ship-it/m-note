/* 실시간 주도테마 레이더 + 수급 패턴 판정.
 * 입력: 하루치 스냅샷(live/YYYY-MM-DD.json) + 테마 구성(live/themes.json)
 * 스냅샷 한 줄 = [코드, 이름, 등락률(%), 누적 거래대금(억), 현재가]
 * 브라우저와 node(테스트) 양쪽에서 씀.
 */
(function (G) {
  "use strict";
  const C = {
    UP_MIN: 2,          // 이 등락률 미만은 '오르는 테마'로 안 봄
    HOT: 5,             // 이 이상 오른 종목만 다른 테마로 옮겨 갈 수 있음
    GAINER_AMT: 300,    // 등락률 상위에서 끌어올 최소 대금(억)
    PM_T: "14:00",      // 오후 유입 기준 시각
    PM_IN: 500,         // 오후 유입 표시 기준(억)
    WIN: 30,            // 최근 유입 창(분)
    MIN_THEME: 2,       // 테마 카드 최소 종목 수
  };
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const ETF = /KODEX|TIGER|KBSTAR|RISE|ACE|SOL|HANARO|KOSEF|ARIRANG|PLUS|ETN|레버리지|인버스|선물/;

  function at(snaps, t) { // t 이하 마지막 스냅샷
    let r = null;
    for (const s of snaps) { if (s.t <= t) r = s; else break; }
    return r;
  }
  function amtMap(s) { const m = new Map(); for (const r of s.s) m.set(r[0], r[3]); return m; }
  function since(cur, base, code, amt) {
    if (!base) return null;
    const m = amtMap(base);
    const floor = base.s.length ? Math.min(...base.s.map((r) => r[3])) : 0;
    return Math.max(0, amt - (m.has(code) ? m.get(code) : Math.min(floor, amt)));
  }

  // 시각에 따라 올라가는 대형주 기준: 9시 30분 1,000억 → 14시 이후 3,000억
  const bigMin = (t) => Math.max(1000, Math.min(3000, 1000 + 2000 * (toMin(t) - 570) / 270));

  // 키움 테마 API가 cp949 글자를 latin-1로 잘못 읽은 채 보내는 경우가 있어 되돌림
  function fixKo(s) {
    if (!/[\u0080-\u00ff]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s;
    try { return new TextDecoder("euc-kr", { fatal: true }).decode(Uint8Array.from(s, (c) => c.charCodeAt(0))); } catch { return s; }
  }
  const fixed = new WeakMap();
  function fixMap(m) {
    if (!m || typeof m !== "object") return m || {};
    if (!fixed.has(m)) fixed.set(m, Object.fromEntries(Object.entries(m).map(([k, v]) => [fixKo(k), v])));
    return fixed.get(m);
  }

  // 자체 분류(종목명·코드 → 테마). 있으면 키움 테마보다 먼저 씀: 사람 표 > 기사 자동 분류
  let OWN = {};
  function setOwn(...maps) { OWN = Object.assign({}, ...maps.filter(Boolean).reverse()); }

  function build(day, themeMap, opt = {}) {
    themeMap = fixMap(themeMap);
    const snaps = (day.snaps || []).slice().sort((a, b) => a.t.localeCompare(b.t));
    const cur = opt.t ? at(snaps, opt.t) : snaps[snaps.length - 1];
    if (!cur) return null;
    const past = at(snaps, minToT(toMin(cur.t) - C.WIN));
    const half = cur.t > C.PM_T ? at(snaps, C.PM_T) : null;

    // 종목 → 테마 후보
    const byCode = new Map();
    for (const [name, codes] of Object.entries(themeMap || {}))
      for (const c of codes) { if (!byCode.has(c)) byCode.set(c, []); byCode.get(c).push(name); }

    const pool = new Map();
    for (const r of cur.s) if (r[2] >= C.UP_MIN) pool.set(r[0], r);
    for (const r of cur.up || []) if (!pool.has(r[0]) && r[2] >= C.HOT && r[3] >= C.GAINER_AMT) pool.set(r[0], r);

    const bm = bigMin(cur.t);
    const stocks = [];
    for (const [code, name, rate, amt, price] of pool.values()) {
      if (ETF.test(name)) continue;
      const own = OWN[name] || OWN[code];
      const cands = own ? [own] : byCode.get(code) || [];
      stocks.push({ code, name, rate, amt, price, cands, th: null,
        big: rate < C.HOT && amt >= bm,
        inflow: since(cur, past, code, amt), aft: half ? since(cur, half, code, amt) : null });
    }
    // 테마 배정: 같은 테마 후보끼리 모인 돈(자기 몫 제외)이 가장 큰 테마로, 몇 번 되풀이해 굳힘
    // 2% 넘게 오른 대형주도 자기 테마에 넣음(하이닉스가 반도체 대금에 빠지지 않게). '대형주' 칸에도 그대로 보임
    const live = stocks;
    const size = (n) => (themeMap[n] || []).length || 999;
    for (const x of live) x.th = x.cands.slice().sort((a, b) => size(a) - size(b))[0] || null;
    for (let it = 0; it < 4; it++) {
      const money = new Map();
      for (const x of live) for (const n of x.cands) money.set(n, (money.get(n) || 0) + x.amt);
      let moved = 0;
      for (const x of live) {
        if (x.cands.length < 2) continue;
        const score = (n) => (money.get(n) || 0) - x.amt;
        let best = x.th;
        for (const n of x.cands) {
          if (x.rate < C.HOT && n !== x.th) continue; // 조금 오른 종목은 끌려가지 않음
          const d = score(n) - score(best);
          if (d > 0 || (d === 0 && size(n) < size(best))) best = n;
        }
        if (best !== x.th) { x.th = best; moved++; }
      }
      if (!moved) break;
    }
    const groups = new Map();
    for (const x of live) if (x.th) { if (!groups.has(x.th)) groups.set(x.th, []); groups.get(x.th).push(x); }
    const themes = [], solo = [];
    for (const [name, list] of groups) {
      list.sort((a, b) => b.amt - a.amt);
      if (list.length < C.MIN_THEME) { solo.push(...list); continue; }
      const sum = list.reduce((s, x) => s + x.amt, 0);
      const inflow = past ? list.reduce((s, x) => s + (x.inflow || 0), 0) : null;
      const aft = half ? list.reduce((s, x) => s + (x.aft || 0), 0) : null;
      themes.push({ name, sum, inflow, aft, avg: list.reduce((s, x) => s + x.rate, 0) / list.length, stocks: list });
    }
    for (const x of live) if (!x.th) solo.push(x);
    themes.sort((a, b) => b.sum - a.sum);
    solo.sort((a, b) => b.amt - a.amt);
    const big = stocks.filter((x) => x.big).sort((a, b) => b.amt - a.amt);
    const pmIn = half ? stocks.filter((x) => !x.big && x.aft >= C.PM_IN).sort((a, b) => b.aft - a.aft) : [];
    return { t: cur.t, themes, solo, big, pmIn, patterns: patterns(snaps, cur.t) };
  }
  // 한 종목의 테마(자체 분류 > 키움 테마 중 가장 작은 것). 순위표처럼 오르지 않은 종목에도 씀
  function themeOf(code, name, themeMap) {
    const own = OWN[name] || OWN[code];
    if (own) return own;
    let best = null, bn = 1e9;
    for (const [n, codes] of Object.entries(themeMap || {})) if (codes.includes(code) && codes.length < bn) { best = n; bn = codes.length; }
    return best;
  }

  /* ── 테마 간 자금 이동 ──────────────────────────────────
   * 상위 종목마다 테마(자체 분류 > 키움)를 하나씩 붙이고, 구간(30분)마다
   * '거래대금 증가분 × 가격 방향' 을 테마별로 더함(수급패턴과 같은 추정 방식).
   * 이동 = 앞 구간보다 순유입이 크게 줄어든 테마 → 크게 늘어난 테마. 실제 계좌 간 이동이 아닌 추정. */
  function rotation(day, themeMap, opt = {}) {
    themeMap = fixMap(themeMap);
    const step = opt.step || 30, MIN = opt.min || 300;
    const snaps = (day.snaps || []).slice().sort((a, b) => a.t.localeCompare(b.t));
    if (!snaps.length) return null;
    const now = toMin(opt.t || snaps[snaps.length - 1].t);
    const nb = Math.max(1, Math.ceil((Math.min(now, CLOSE) - OPEN) / step));
    const T = new Map();
    for (const st of series(snaps, now).values()) {
      if (ETF.test(st.name)) continue;
      const th = themeOf(st.code, st.name, themeMap);
      if (!th) continue;
      if (!T.has(th)) T.set(th, { name: th, net: Array(nb).fill(0), gross: Array(nb).fill(0), codes: new Set() });
      const g = T.get(th), p = st.pts;
      g.codes.add(st.code);
      for (let i = 1; i < p.length; i++) {
        if (p[i].bf !== p[i - 1].bf) continue; // 분봉으로 채운 기록 ↔ 실제 수집 이음새는 대금 기준이 달라 건너뜀
        const d = Math.max(0, p[i].amt - p[i - 1].amt), sg = Math.sign(p[i].price - p[i - 1].price);
        const b = Math.min(nb - 1, Math.max(0, Math.floor((p[i].m - 1 - OPEN) / step)));
        g.net[b] += sg * d; g.gross[b] += d;
      }
    }
    const themes = [...T.values()].filter((g) => g.codes.size >= 2)
      .map((g) => ({ ...g, n: g.codes.size, sum: g.net.reduce((a, b) => a + b, 0), act: g.gross.reduce((a, b) => a + b, 0) }))
      .sort((a, b) => b.act - a.act);
    const bins = Array.from({ length: nb }, (_, i) => OPEN + i * step);
    const moves = [];
    for (let b = 1; b < nb; b++) {
      let out = null, inn = null;
      for (const g of themes) {
        const d = g.net[b] - g.net[b - 1];
        if (d <= -MIN && g.net[b - 1] > 0 && (!out || d < out.d)) out = { name: g.name, d, was: g.net[b - 1], now: g.net[b] };
        if (d >= MIN && g.net[b] > 0 && (!inn || d > inn.d)) inn = { name: g.name, d, was: g.net[b - 1], now: g.net[b] };
      }
      if (out && inn && out.name !== inn.name) moves.push({ from: out, to: inn, b: bins[b], e: bins[b] + step });
    }
    return { step, bins, themes, moves };
  }

  /* ── 종배(종가 배팅) 후보 ─────────────────────────────
   * t(기본 15:20) 기준. 대상 = 거래대금 30억↑, +2% ~ +29.5% 미만(상한가 제외), ETF 제외.
   * 점수(전 종목 약 2개월 일봉 역추적으로 정함, 2026-12 v2):
   *   코스닥 +2 · 대금 20일 평균의 3~10배 +2 · 등락 5~20% +1 · 종가가 당일 범위 80% 아래 +1 · 윗꼬리 40%↑ +1
   *   고가 마감(97%↑) −2 · 대금 10배↑ −2 · 과열(20일선 +30%↑ 또는 5일 +30%↑) −2.  4점↑이 후보.
   * 대금 배수·20일선·5일 상승률은 opt.ref(ref-data, 매일 아침 전 종목 일봉으로 만든 기준값)가 있어야 계산.
   * 외인·기관 동반·패턴1·4·테마 대장은 점수에 넣지 않고 표시만(아직 검증 전 → 성적표에서 따로 채점).
   * old = 이전 방식 점수(패턴1 +2, 패턴4 +2, 동반 +2, 고가 근처 +1, 대장 +1; 대금 100억↑) — 비교용 묶음 jbO. */
  const JB = { MIN_AMT: 30, MIN_RATE: 2, MAX_RATE: 29.5, PASS: 4, MAX: 12, OLD: { MIN_AMT: 100, NEAR: 0.99, PASS: 3 } };
  function jbScore(x) {
    const f = { kq: x.mk === "KQ", vr: x.vr != null && x.vr >= 3 && x.vr < 10, mid: x.rate >= 5 && x.rate < 20, low: x.pos < 0.8, wick: x.wick >= 0.4,
      hiC: x.pos >= 0.97, vr10: x.vr != null && x.vr >= 10, hot: (x.gap20 != null && x.gap20 >= 30) || (x.r5 != null && x.r5 >= 30) };
    return { f, score: (f.kq ? 2 : 0) + (f.vr ? 2 : 0) + (f.mid ? 1 : 0) + (f.low ? 1 : 0) + (f.wick ? 1 : 0) - (f.hiC ? 2 : 0) - (f.vr10 ? 2 : 0) - (f.hot ? 2 : 0) };
  }
  /* 대금 상위 40 · 4항목 점수(2026-12-16, 네이버 일봉 1년 검증: 1~8월·9~12월 두 기간 모두 일관된 항목만)
   *   매일 '오른 종목' 중 거래대금 상위 40 → 상승 5%↑ · 상승 10%↑ · 대금 20일 평균 2배↑ · 단기추세(20일선 위 + 최근 3일 중 2일↑ 상승) 각 1점.
   *   9~12월 상한가 제외 다음날 +2% 터치: 0점 45% · 1점 57% · 2점 65% · 3점 65% · 4점 71%. 평균 수익은 0 근처(못 찍은 날 손실이 큼).
   *   상한가(29%↑)는 수익 대부분을 차지하지만 종가 매수가 어려워 따로 표시. */
  const T40 = { N: 40, LU: 29, HIT: { 0: 45, 1: 57, 2: 65, 3: 65, 4: 71 } };
  function t40Score(rate, amt, c, rf) {
    const m20 = rf ? (rf[2] + c) / 20 : null;
    const up3 = rf && rf[4] != null && rf[5] != null && rf[6] != null ? (rate > 0) + (rf[4] > rf[5]) + (rf[5] > rf[6]) : null;
    const f = { r5: rate >= 5, r10: rate >= 10, v2: !!(rf && rf[1] > 0 && amt / rf[1] >= 2), tr: m20 != null && c > m20 && (up3 == null ? true : up3 >= 2), trEst: up3 == null };
    return { f, s: f.r5 + f.r10 + f.v2 + f.tr };
  }
  function jongbae(day, themeMap, opt = {}) {
    const snaps = (day.snaps || []).slice().sort((a, b) => a.t.localeCompare(b.t));
    if (!snaps.length) return null;
    const t = opt.t && opt.t < snaps[snaps.length - 1].t ? opt.t : snaps[snaps.length - 1].t;
    const R = build(day, themeMap, { t });
    if (!R) return null;
    const ref = opt.ref || null;
    const P1 = new Set(R.patterns[1].map((x) => x.code)), P4 = new Set(R.patterns[4].map((x) => x.code));
    const lead = new Set(R.themes.slice(0, 5).map((g) => g.stocks[0]?.code).filter(Boolean));
    const thOf = new Map(); for (const g of R.themes) for (const x of g.stocks) thOf.set(x.code, g.name);
    const fi = day.fi || {}, uni = [], rise = [];
    for (const st of series(snaps, toMin(t)).values()) {
      const p = st.pts, last = p[p.length - 1];
      if (last && !ETF.test(st.name) && last.rate > 0 && last.price) {
        const T = t40Score(last.rate, last.amt, last.price, ref?.[st.code]);
        rise.push({ code: st.code, name: st.name, rate: last.rate, amt: last.amt, score: T.s, f: T.f, upper: last.rate >= T40.LU, th: thOf.get(st.code) || null });
      }
      if (!last || ETF.test(st.name) || last.amt < JB.MIN_AMT || last.rate < JB.MIN_RATE) continue;
      const px = p.map((x) => x.price).filter(Boolean), hi = Math.max(...px), lo = Math.min(...px), c = last.price;
      const op = (p.find((x) => x.price) || p[0]).price, f = fi[st.code];
      const rf = ref?.[st.code], x = {
        rate: last.rate, mk: rf?.[0] || null, vr: rf && rf[1] > 0 ? last.amt / rf[1] : null,
        pos: hi > lo ? (c - lo) / (hi - lo) : 0.5, wick: hi > lo ? (hi - Math.max(op, c)) / (hi - lo) : 0,
        gap20: rf ? (c / ((rf[2] + c) / 20) - 1) * 100 : null, r5: rf && rf[3] ? (c / rf[3] - 1) * 100 : null };
      const info = { p1: P1.has(st.code), p4: P4.has(st.code), both: !!(f && f[2] > 0 && f[5] > 0), near: c >= hi * JB.OLD.NEAR, lead: lead.has(st.code) };
      const old = last.amt >= JB.OLD.MIN_AMT ? (info.p1 ? 2 : 0) + (info.p4 ? 2 : 0) + (info.both ? 2 : 0) + (info.near ? 1 : 0) + (info.lead ? 1 : 0) : null;
      const S = jbScore(x);
      uni.push({ code: st.code, name: st.name, rate: last.rate, amt: last.amt, hiGap: (c / hi - 1) * 100, score: S.score, old, x, f: { ...S.f, ...info },
        upper: last.rate >= JB.MAX_RATE, th: thOf.get(st.code) || null, fnet: f ? f[6] : null, onet: f ? f[7] : null });
    }
    const byAmt = (a, b) => b.amt - a.amt, ok = uni.filter((x) => !x.upper);
    const cand = ok.filter((x) => x.score >= JB.PASS).sort((a, b) => b.score - a.score || byAmt(a, b)).slice(0, JB.MAX);
    const jbO = uni.filter((x) => x.old >= JB.OLD.PASS).sort((a, b) => b.old - a.old || byAmt(a, b)).slice(0, JB.MAX).map((x) => ({ ...x, score: x.old, sc2: x.score }));
    const top40 = rise.sort(byAmt).slice(0, T40.N);
    return { t, cand, top40, hasRef: !!ref, upper: uni.filter((x) => x.upper).sort(byAmt),
      groups: { jbT: top40.filter((x) => !x.upper && x.score >= 4), jb: cand, jbB: ok.filter((x) => x.f.both && x.amt >= 100).sort(byAmt).slice(0, 15), jbL: ok.filter((x) => x.f.lead), jbO } };
  }
  /* ── 탑다운 종배(시장 → 섹터 → 종목) ─────────────────────
   * 사용자가 보는 종배 페이지의 원칙(탑다운·시장 먼저·주도 섹터 안의 강한 종목)을 우리 데이터로 옮긴 것.
   * 2026-12-17 수정: 그 페이지가 12/10~12/17에 뽑은 19종목을 우리 장중 기록에 대입해 보니
   *   대형주·대금 대장이 아니라 '주도 섹터 안에서 등락률 상위, +7%↑, 고가 근처 마감, 아침부터 강했던' 종목이었음.
   * 대상: 대금 상위 5개 테마 종목 + 그 밖에 +10%↑ 오른 종목. 대금 300억↑, +2% ~ 상한가 미만, ETF 제외.
   * 점수(최고 9): [시장] 코스피 종가 ≥ 시가 · 코스피 외인·기관 쌍끌이 순매수 · 나스닥100 선물 0%↑
   *              [섹터] 상위 2개 테마 소속 · 테마 안 등락률 1~2위(또는 상위 2개 테마의 대금 1위 대장)
   *              [종목] 기관 순매수 · +5%↑ · 강한 마감(고가 대비 −5% 이내) · 장초반 유입(10시에 이미 +3%↑)
   *   2026-12-21 추가: 대장(대금 1위)도 '테마 안 순위' 인정, 종목 기관 순매수 +1, 상위 5개 테마 밖이라도 +10%↑면 후보
   *   (그 페이지는 12/17부터 4점 만점으로 바뀜. 4점 종목은 모두 기관 순매수였음)
   *   (기준값은 그 페이지 19종목과 가장 많이 겹치는 조합: 11/19. 고치기 전 7/19)
   * 감점(각 −1): 윗꼬리 40%↑ · 과열(20일선 +30%↑ 또는 5일 +30%↑)
   * 참고 표시만: 외인·기관 동반 순매수(종목), 30일 안 관련 일정
   * 시장경보(투자경고·위험·단기과열 지정 또는 지정예고 중) 종목은 0점(그 페이지도 0점 처리. 증거금 100%·단일가 매매 위험)
   * 상위 3종목(같은 점수는 공동 순위, 최대 5). 최우선 = 1위이면서 4점↑, 후보 = 3점↑, 약함 = 2점↓.
   * 조심: 코스피 종가 < 시가이면서 쌍끌이 아님, 또는 코스피 −1%↓ / 나스닥100 선물 −0.5%↓ → "종가베팅 조심" */
  const TOP = { MIN_AMT: 300, MIN_RATE: 2, MAX_RATE: 29.5, THEMES: 5, LEAD_TH: 2, SOLO: 10, STRONG: 5, NEAR: -5, AM: 3, N: 3, MAXN: 5, BAD_K: -1, BAD_US: -0.5 };
  // 미국 기업·이슈 이름 → 테마(일정 제목 매칭용, THEME_KW 보조)
  const EV_KW = [[/마이크론|Micron|엔비디아|NVIDIA|Nvidia|TSMC|브로드컴|Broadcom|AMD|ASML|러트닉|반도체/, "반도체"], [/테슬라|Tesla/, "2차전지"], [/비트코인|코인베이스|Coinbase|가상자산|스테이블/, "가상자산"], [/오라클|Oracle|팔란티어|Palantir|마이크로소프트|Microsoft/, "AI·소프트웨어"]];
  function jongbaeTop(day, themeMap, opt = {}) {
    const snaps = (day.snaps || []).slice().sort((a, b) => a.t.localeCompare(b.t));
    if (!snaps.length) return null;
    const t = opt.t && opt.t < snaps[snaps.length - 1].t ? opt.t : snaps[snaps.length - 1].t;
    const R = build(day, themeMap, { t });
    if (!R) return null;
    const withIdx = snaps.filter((x) => x.t <= t && x.idx);
    const ix = withIdx[withIdx.length - 1]?.idx || {}, inv = [...snaps].reverse().find((x) => x.t <= t && x.inv?.k)?.inv?.k || null;
    // 코스피 시가·현재: opt.kpts(시장 지표의 코스피 5분봉 [[분 epoch, 값]]) 우선, 없으면 수집기 지수
    const kst = (mn) => new Date(mn * 60e3 + 9 * 3600e3).toISOString(), kp = (opt.kpts || []).filter((q) => kst(q[0]).slice(0, 10) === day.date && kst(q[0]).slice(11, 16) >= "09:00");
    const kpNow = kp.filter((q) => kst(q[0]).slice(11, 16) <= t).pop();
    const kOpen = kp[0]?.[1] ?? (withIdx[0] && withIdx[0].t <= "09:05" ? withIdx[0].idx.k?.[0] : null);
    const mkt = { k: ix.k?.[1] ?? opt.kRate ?? null, q: ix.q?.[1] ?? null, kc: ix.k?.[0] ?? kpNow?.[1] ?? null, ko: kOpen ?? null, f: inv?.f ?? null, o: inv?.o ?? null, nq: opt.us?.nq ?? null, es: opt.us?.es ?? null };
    const m = {
      kUp: mkt.kc != null && mkt.ko != null ? mkt.kc >= mkt.ko : null,
      dual: mkt.f != null && mkt.o != null ? mkt.f > 0 && mkt.o > 0 : null,
      us: mkt.nq != null ? mkt.nq >= 0 : null,
    };
    const bad = (m.kUp === false && m.dual !== true) || (mkt.k != null && mkt.k <= TOP.BAD_K) || (mkt.nq != null && mkt.nq <= TOP.BAD_US);
    const why = [m.kUp === false ? "코스피가 시가보다 낮게 끝남" : "", m.dual === false ? "외인·기관 쌍끌이 아님" : "", mkt.k != null && mkt.k <= TOP.BAD_K ? "코스피 −1%↓" : "", mkt.nq != null && mkt.nq <= TOP.BAD_US ? "나스닥 선물 약세" : ""].filter(Boolean);
    const top = R.themes.slice(0, TOP.THEMES), ref = opt.ref || null, fi = day.fi || {};
    const D = day.date || "", end = D ? new Date(Date.parse(D) + 30 * 864e5).toISOString().slice(0, 10) : "";
    const kw = (opt.kw || []).concat(EV_KW);
    const evs = (opt.events || []).filter((e) => e.date > D && e.date <= end).map((e) => ({ ...e, th: new Set(kw.filter(([re]) => re.test(e.title)).map(([, th]) => th)) }));
    const ser = series(snaps, toMin(t)), pool = new Map();
    // 테마 안 등락 순위 + 테마 대장(대금 1위). 대장은 등락이 작아도 후보에 넣음(시장 주도주: 12/16 SK하이닉스, 12/21 삼성전자)
    top.forEach((g, gi) => { const big = g.stocks.slice().sort((a, b) => b.amt - a.amt)[0]?.code; g.stocks.slice().sort((a, b) => b.rate - a.rate).forEach((x, i) => pool.set(x.code, { g, gi, rk: i, big: x.code === big })); });
    // 상위 테마 밖이라도 +10%↑ 오른 종목은 후보(테마표에 없는 새 섹터 대장: 12/21 프로티나)
    const thOf = new Map(); for (const g of R.themes) for (const x of g.stocks) thOf.set(x.code, g.name);
    for (const x of R.solo.concat(R.themes.slice(TOP.THEMES).flatMap((g) => g.stocks))) if (x.rate >= TOP.SOLO && !pool.has(x.code)) pool.set(x.code, { g: null, gi: -1, rk: -1, th: thOf.get(x.code) });
    const out = [];
    for (const [code, P] of pool) {
      const st = ser.get(code), p = st?.pts, last = p?.[p.length - 1];
      if (!last || ETF.test(st.name) || last.amt < TOP.MIN_AMT || last.rate < TOP.MIN_RATE || last.rate >= TOP.MAX_RATE) continue;
      const px = p.map((x) => x.price).filter(Boolean), hi = Math.max(...px), lo = Math.min(...px), c = last.price, op = px[0];
      const am = p.filter((x) => x.m <= toMin("10:00")).pop(), rf = ref?.[code], f = fi[code];
      const ev = evs.filter((e) => e.title.includes(st.name) || (P.g && e.th.has(P.g.name)));
      const it = {
        kUp: !!m.kUp, dual: !!m.dual, us: !!m.us,
        lead1: P.gi >= 0 && P.gi < TOP.LEAD_TH,
        rk: (P.rk >= 0 && P.rk <= 1) || (!!P.big && P.gi < TOP.LEAD_TH),
        inst: f ? f[5] > 0 : null,
        strong: last.rate >= TOP.STRONG,
        near: (c / hi - 1) * 100 >= TOP.NEAR,
        am: !!am && am.rate >= TOP.AM,
      };
      const bd = {
        wick: hi > lo && (hi - Math.max(op, c)) / (hi - lo) >= 0.4,
        hot: !!rf && ((c / ((rf[2] + c) / 20) - 1) * 100 >= 30 || (rf[3] && (c / rf[3] - 1) * 100 >= 30)),
      };
      const plus = Object.values(it).filter(Boolean).length, minus = Object.values(bd).filter(Boolean).length;
      const al = opt.alerts ? alertOf(opt.alerts, code, D) : null;
      out.push({ code, name: st.name, rate: last.rate, amt: last.amt, price: c, score: al?.heavy ? 0 : plus - minus, it, bd, al, both: !!(f && f[2] > 0 && f[5] > 0),
        th: P.g?.name || P.th || "개별주", thRank: P.gi + 1, inRank: P.rk + 1, hiGap: (c / hi - 1) * 100, am: am ? am.rate : null,
        ev: ev.slice(0, 3).map((e) => ({ date: e.date, title: e.title })), fnet: f ? f[6] : null, onet: f ? f[7] : null });
    }
    out.sort((a, b) => b.score - a.score || b.rate - a.rate);
    const cut = out[TOP.N - 1]?.score;
    const picks = out.filter((x, i) => i < TOP.N || (x.score === cut && i < TOP.MAXN));
    for (const x of picks) { x.rank = 1 + picks.filter((y) => y.score > x.score).length; x.grade = x.rank === 1 && x.score >= 4 ? "최우선" : x.score >= 3 ? "후보" : "약함"; }
    return { t, mkt, m, bad, why, themes: top.slice(0, 3).map((g) => ({ name: g.name, sum: g.sum, avg: g.avg })), picks };
  }
  /* ── 수급 잔류: 최근 '수급 기록'에 올랐던 종목 중 오늘도 돈이 남아 있는 종목 ─────────
   * 2026-12-21 추가. 사용자가 보는 종배 페이지의 '수급 잔류' 원칙(지난 레포트 종목 중 돈이 빠지지 않은 것)을 우리 데이터로 옮김.
   * 수급 기록(레포트) = 최근 7거래일 우리 종배 후보(탑다운 상위 jbD + 대금 상위40 4점 jbT). 그 페이지도 자기 종배 후보가 레포트였음
   * 잔류 조건(15:30 종가 기준): ① 마지막 기록일 종가 대비 −3% 이내로 버팀 ② 오늘 외인+기관 순매수 합 > 0(장중 잠정)
   *   ③ 오늘 하루 범위 안 위치 50%↑(막판 투매 아님) ④ 대금 100억↑, ETF·상한가 제외
   * 순위 = 오늘 (외인+기관 순매수 합) ÷ 거래대금 — 거래 중 수급 비중이 큰 순. 상위 3종목. */
  const RES = { DAYS: 7, HOLD: -3, POS: 0.5, MIN_AMT: 100, N: 3, KEYS: ["jbD", "jbT"] };
  function residue(day, hist, D, opt = {}) {
    const snaps = (day?.snaps || []).filter((x) => x.t >= "09:00" && x.t <= (opt.t || "15:30")).sort((a, b) => a.t.localeCompare(b.t));
    if (!snaps.length || !hist?.days) return null;
    const past = Object.keys(hist.days).filter((d) => d < D && hist.days[d].jb).sort().slice(-RES.DAYS), rep = new Map();
    for (const d of past) for (const k of RES.KEYS) for (const x of hist.days[d].jb[k] || []) {
      const e = rep.get(x[0]) || { name: x[1], dates: [] };
      if (!e.dates.includes(d)) e.dates.push(d);
      const c = hist.days[d].px?.[x[0]]?.[3];
      if (c && (!e.last || d >= e.last)) { e.last = d; e.close = c; }
      rep.set(x[0], e);
    }
    const ser = series(snaps, toMin(snaps[snaps.length - 1].t)), fi = day.fi || {}, out = [];
    for (const [code, e] of rep) {
      const st = ser.get(code), p = st?.pts, last = p?.[p.length - 1], f = fi[code];
      if (!last || !e.close || !f || ETF.test(st.name) || last.amt < RES.MIN_AMT || last.rate >= 29.5) continue;
      const px = p.map((x) => x.price).filter(Boolean), hi = Math.max(...px), lo = Math.min(...px), c = last.price;
      const hold = (c / e.close - 1) * 100, net = (f[6] || 0) + (f[7] || 0), pos = hi > lo ? (c - lo) / (hi - lo) : 0.5;
      if (hold < RES.HOLD || net <= 0 || pos < RES.POS) continue;
      out.push({ code, name: st.name, rate: last.rate, amt: last.amt, price: c, hold, net, fnet: f[6], onet: f[7], pos, share: net / last.amt * 100, dates: e.dates.slice().sort(), last: e.last });
    }
    out.sort((a, b) => b.share - a.share);
    return { t: snaps[snaps.length - 1].t, n: rep.size, picks: out.slice(0, RES.N) };
  }
  /* ── 시장경보(거래소 시장조치) 상태: alert-data/alert.json 의 공시 목록으로 D일 기준 상태 계산 ──
   * 계열별(경고·위험·단기과열) 가장 최근 조치: 해제면 끝, 예고면 유효 끝 날짜까지, 지정이면 해제 전까지.
   * 투자주의·매매정지(예고)는 그날·다음 거래일만. 가장 무거운 것 하나를 돌려줌. */
  const AL_FAM = { 경고예고: "w", 경고: "w", 경고해제: "w", 위험예고: "r", 위험: "r", 위험해제: "r", 과열예고: "h", 단기과열: "h", 과열해제: "h" };
  const AL_RANK = ["위험", "경고", "단기과열", "위험예고", "경고예고", "경고해제", "과열예고", "과열해제", "위험해제", "정지", "주의환기", "주의"];
  const AL_TXT = { 위험: "투자위험 지정 중", 경고: "투자경고 지정 중", 단기과열: "단기과열 지정 중", 위험예고: "투자위험 지정예고 중", 경고예고: "투자경고 지정예고 중", 과열예고: "단기과열 지정예고 중", 경고해제: "투자경고 해제·재지정예고 중", 과열해제: "단기과열 해제·재지정예고 중", 위험해제: "투자위험 해제·재지정예고 중", 정지: "매매거래정지 예고", 주의환기: "투자주의환기", 주의: "투자주의" };
  function alertOf(al, code, D) {
    const o = al?.a?.[code]; if (!o) return null;
    const L = o.list.filter((x) => x[0] <= D), on = [], fam = {};
    for (const x of L) { const f = AL_FAM[x[1]]; if (f) fam[f] = x; }
    for (const x of Object.values(fam)) if ((!/해제/.test(x[1]) || x[3]) && (!x[3] || x[3] >= D)) on.push(x); // 해제 및 재지정 예고는 예고처럼
    const recent = L.filter((x) => !AL_FAM[x[1]]).slice(-1)[0], ds = L.map((x) => x[0]);
    if (recent) { const i = [...new Set(ds)].sort(), k = i.indexOf(recent[0]); if (recent[0] === D || (k >= 0 && k >= i.length - 2 && (Date.parse(D) - Date.parse(recent[0])) < 5 * 864e5)) on.push(recent); }
    if (!on.length) return null;
    on.sort((a, b) => AL_RANK.indexOf(a[1]) - AL_RANK.indexOf(b[1]));
    const x = on[0], md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    return { kind: x[1], since: x[0], until: x[3] || null, title: x[2], heavy: !!AL_FAM[x[1]], label: AL_TXT[x[1]] + (x[3] ? ` (${md(x[3])}까지)` : "") };
  }
  function minToT(m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }

  /* ── 수급 패턴 4가지 ─────────────────────────────────────
   * 1분 스냅샷의 '누적 거래대금 증가분'에 가격 방향 부호를 붙여 돈의 순유입을 추정.
   * (오르며 거래되면 +, 내리며 거래되면 −) 외국인·기관 실제 수급이 아닌 근사치.
   */
  const P = {
    min_amt: 100,                 // 억
    p1_early: 0.15, p1_keep: 0.7, p1_vwap_tol: 0.005, // 하루 평균가보다 0.5%까지 낮아도 인정(호가 한두 칸 흔들림에 들락날락 방지)
    p2_early: 0.10, p2_drop: 0.30, p2_late: 0.05, p2_rebound: 0.02,
    p3_morning_max: 0.05, p3_pm: 0.10, p3_pm_rise: 0.02, p3_late: -0.05, p3_dump: 0.02,
    p4_morning_move: 0.03, p4_rise: 0.02, p4_r2: 0.6, p4_pm: 0.05, p4_near_high: 0.01, p4_min_pts: 10,
  };
  const NAMES = { 1: "장초반 유입 유지", 2: "오전 유입→오후 이탈→막판 재유입", 3: "오후 유입→막판 투매", 4: "오후부터 우상향" };
  const E = toMin("10:30"), PM = toMin("13:00"), LATE = toMin("14:50"), OPEN = toMin("09:00"), CLOSE = toMin("15:30");

  function series(snaps, upto) {
    const map = new Map();
    for (const s of snaps) {
      const m = toMin(s.t);
      if (m < OPEN || m > Math.min(CLOSE, upto)) continue;
      for (const r of s.s) {
        if (!map.has(r[0])) map.set(r[0], { code: r[0], name: r[1], pts: [] });
        map.get(r[0]).pts.push({ m, amt: r[3], price: r[4], rate: r[2], bf: !!s.bf });
      }
    }
    return map;
  }
  function r2(ys) {
    const n = ys.length; if (n < 3) return [0, 0];
    const mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, sxy = 0, syy = 0;
    ys.forEach((y, x) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; });
    if (!sxx || !syy) return [0, 0];
    return [sxy / sxx, (sxy * sxy) / (sxx * syy)];
  }
  function judge(st, now) {
    const p = st.pts; if (p.length < 4) return null;
    const A = p[p.length - 1].amt; if (A < P.min_amt) return null;
    const open = p[0].price; // 09:00 이후 첫 관측가(시가 근사)
    let cum = 0; const cums = [], flows = [];
    for (let i = 1; i < p.length; i++) {
      const d = Math.max(0, p[i].amt - p[i - 1].amt), s = Math.sign(p[i].price - p[i - 1].price);
      cum += s * d; cums.push({ m: p[i].m, c: cum }); flows.push({ m: p[i].m, f: s * d });
    }
    const fl = (a, b) => flows.filter((x) => x.m >= a && x.m < b).reduce((s, x) => s + x.f, 0) / A;
    const before = (t) => { let v = null; for (const x of p) if (x.m < t) v = x.price; return v; };
    const earlyPeak = Math.max(0, ...cums.filter((x) => x.m < E).map((x) => x.c));
    const afterEarly = cums.filter((x) => x.m >= E && x.m < LATE).map((x) => x.c);
    const pm = p.filter((x) => x.m >= PM), mid = p.filter((x) => x.m >= PM && x.m < LATE);
    const close = p[p.length - 1].price;
    const vwapish = p.reduce((s, x) => s + x.price, 0) / p.length;
    const M = { flowEarly: fl(OPEN, E), flowMorning: fl(OPEN, PM), flowPm: fl(PM, LATE), flowLate: fl(LATE, 9999), flowPmAll: fl(PM, 9999), cum, earlyPeak };
    const hit = [];
    if (now >= E && earlyPeak > 0 && M.flowEarly >= P.p1_early && cum >= earlyPeak * P.p1_keep && (!afterEarly.length || Math.min(...afterEarly) >= earlyPeak * P.p1_keep) && close >= vwapish * (1 - P.p1_vwap_tol) && before(E) && close >= before(E) * 0.99) hit.push(1);
    if (now >= LATE + 10 && earlyPeak > 0 && mid.length) {
      const lo = Math.min(...mid.map((x) => x.price));
      const dropped = afterEarly.length && Math.min(...afterEarly) <= earlyPeak * (1 - P.p2_drop);
      if (M.flowEarly >= P.p2_early && dropped && M.flowLate >= P.p2_late && close >= vwapish && close >= lo * (1 + P.p2_rebound)) hit.push(2);
    }
    const pmStart = before(PM);
    if (now >= LATE + 10 && pmStart && mid.length) {
      const hi = Math.max(...mid.map((x) => x.price));
      if (M.flowMorning <= P.p3_morning_max && M.flowPm >= P.p3_pm && hi >= pmStart * (1 + P.p3_pm_rise) && M.flowLate <= P.p3_late && close <= hi * (1 - P.p3_dump)) hit.push(3);
    }
    if (pmStart && pm.length >= P.p4_min_pts) {
      const [slope, rr] = r2(pm.map((x) => x.price));
      const hi = Math.max(...pm.map((x) => x.price));
      if (Math.abs(pmStart / open - 1) <= P.p4_morning_move && slope > 0 && rr >= P.p4_r2 && close / pmStart - 1 >= P.p4_rise && M.flowPmAll >= P.p4_pm && close >= hi * (1 - P.p4_near_high)) hit.push(4);
    }
    return hit.length ? { code: st.code, name: st.name, hit, amt: A, rate: p[p.length - 1].rate, curve: cums, M } : null;
  }
  function patterns(snaps, t) {
    const now = toMin(t), out = { 1: [], 2: [], 3: [], 4: [] };
    for (const st of series(snaps, now).values()) {
      const r = judge(st, now);
      if (r) for (const h of r.hit) out[h].push(r);
    }
    for (const k in out) out[k].sort((a, b) => b.amt - a.amt);
    return out;
  }


  /* ── 레이더 알림: 스냅샷을 시간순으로 다시 돌려 사건을 뽑음 ──
   * top: 1위 테마 바뀜(2위보다 20%↑ 앞설 때, 09:10 이후)
   * second: 2위 바뀜(3번 연속 유지 + 예전 2위보다 3%↑, 2위 알림끼리 30분 간격)
   * in: 테마 30분 유입(300억↑ & 테마 대금의 20%, 12시 이후 7%)
   * up: 같은 테마 두 번째 이후 상한가(29.5%↑)
   * 같은 테마·종류 알림은 20분 안에 다시 안 냄 */
  function alerts(day, themeMap, upto) {
    themeMap = fixMap(themeMap);
    const snaps = (day.snaps || []).slice().sort((a, b) => a.t.localeCompare(b.t)).filter((x) => x.t >= "09:00" && (!upto || x.t <= upto));
    const out = [], last = new Map(), upSeen = new Map();
    let prevTop = null, c2 = null, n2 = 0, rep2 = null, last2 = null;
    const fire = (t, th, kind, text) => {
      const k = th + "|" + kind, l = last.get(k);
      if (l && toMin(t) - toMin(l) < (kind === "in" ? 30 : 20)) return;
      last.set(k, t); out.push({ t, th, kind, text });
    };
    for (const sn of snaps) {
      const R = build(day, themeMap, { t: sn.t });
      if (!R) continue;
      const t = R.t, top = R.themes[0], sec = R.themes[1];
      if (top && prevTop && top.name !== prevTop && t >= "09:10" && (!sec || top.sum >= sec.sum * 1.2))
        fire(t, top.name, "top", `${top.name} 1위 (테마 대금 ${Math.round(top.sum).toLocaleString()}억)`);
      if (sec && sec.name === c2) n2++; else { c2 = sec ? sec.name : null; n2 = 1; }
      const old2 = rep2 ? R.themes.find((x) => x.name === rep2) : null;
      if (c2 && n2 >= 3 && rep2 && c2 !== rep2 && top && top.name !== rep2 && t >= "09:12" && (!old2 || sec.sum >= old2.sum * 1.03) && !(last2 && toMin(t) - toMin(last2) < 30)) {
        last2 = t; rep2 = c2;
        fire(t, c2, "second", `${c2} 2위${old2 ? ", " + old2.name + " 제침" : ""} (테마 대금 ${Math.round(sec.sum).toLocaleString()}억)`);
      }
      if (c2 && n2 >= 3 && (!rep2 || (top && rep2 === top.name))) rep2 = c2;
      for (const g of R.themes) {
        const ratio = t >= "12:00" ? 0.07 : 0.2;
        if (g.inflow != null && g.inflow >= 300 && g.inflow >= g.sum * ratio)
          fire(t, g.name, "in", `${g.name} 30분 +${Math.round(g.inflow).toLocaleString()}억 유입 · ${g.stocks[0].name} 선두`);
        const seen = upSeen.get(g.name) || [];
        for (const x of g.stocks.filter((y) => y.rate >= 29.5)) {
          if (seen.includes(x.name)) continue;
          seen.push(x.name);
          if (seen.length >= 2) out.push({ t, th: g.name, kind: "up", text: `${g.name} ${seen.length}번째 상한가 ${x.name} (첫 상한가 ${seen[0]})` });
        }
        upSeen.set(g.name, seen);
      }
      prevTop = top ? top.name : null;
    }
    return out;
  }

  G.Radar = { alerts, build, patterns, judge, series, fixMap, setOwn, themeOf, rotation, jongbae, jongbaeTop, residue, RES, alertOf, jbScore, JB, TOP, T40, own: () => OWN, NAMES, C, P, toMin, minToT };
})(typeof window !== "undefined" ? window : globalThis);
