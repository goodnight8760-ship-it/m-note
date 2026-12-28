// 종배 매도 규칙 시뮬레이션
// 매수 = 종배일 종가(성적표 r[2]). 다음날 09:00~11:00 1분봉(sim-data/min/날짜.json, PC 수집기가 저장)으로 규칙별 매도가를 계산.
// 같은 1분 안에 목표가와 손절가를 둘 다 건드리면 손절이 먼저라고 봄(보수적). 왕복 비용 0.2%(세금·수수료) 차감.
import { readJson } from "./lib.mjs";
import { jbRows } from "./score.mjs";

export const COST = 0.2;
const SETS = { jb: ["jb"], all: ["jb", "jbB", "jbN", "jbL", "jbO", "jbT", "jbD", "jbR"], old: ["jbO"], top: ["jbD"], t40: ["jbT"], res: ["jbR"] };
// [키, 이름, {tp 목표%, sl 손절%, gap 시가가 이 % 이하면 시가 매도, exit 청산 시각}]
export const RULES = [
  ["open", "시가 매도", { exit: "0900" }],
  ["t1000", "10:00 매도", { exit: "1000" }],
  ["t1030", "10:30 매도", { exit: "1030" }],
  ...[[2, 2], [3, 2], [3, 3], [3, 4], [5, 3], [5, 4], [5, 5]].flatMap(([tp, sl]) => [
    [`tp${tp}sl${sl}`, `+${tp}% 익절 · −${sl}% 손절 · 10:30 청산`, { tp, sl, exit: "1030" }],
    [`tp${tp}sl${sl}g`, `위와 같음 + 시가 −2% 이하면 시가 매도`, { tp, sl, gap: -2, exit: "1030" }],
  ]),
  // 트레일링 스톱: 산 뒤 최고가에서 trail% 빠지면 매도(처음 손절선은 산 가격 −trail%), 11:00 청산
  ["tr2", "고점 대비 −2% 매도 · 11:00 청산", { trail: 2, exit: "1100" }],
  ["tr3", "고점 대비 −3% 매도 · 11:00 청산", { trail: 3, exit: "1100" }],
  ["tr3g", "위와 같음 + 시가 −2% 이하면 시가 매도", { trail: 3, gap: -2, exit: "1100" }],
  ["tr5", "고점 대비 −5% 매도 · 11:00 청산", { trail: 5, exit: "1100" }],
  ["tr3a", "+2% 오르기 전 손절 −2%, 오른 뒤엔 고점 대비 −3% · 11:00", { trail: 3, sl: 2, arm: 2, exit: "1100" }],
];

// bars: [[HHMM, o, h, l, c], ...] 09:00부터. 반환: 수익률 %(비용 차감 전) 또는 null
export function simOne(buy, bars, r) {
  const B = bars.filter((b) => b[0] >= "0900" && b[0] <= r.exit);
  if (!buy || !B.length) return null;
  const ret = (p) => (p / buy - 1) * 100, o = B[0][1];
  if (r.exit === "0900") return ret(o);
  if (r.trail) {
    if (r.gap != null && ret(o) <= r.gap) return ret(o);
    let H = buy;
    for (const [, bo, h, l] of B) {
      const armed = !r.arm || H >= buy * (1 + r.arm / 100);
      const stop = armed ? Math.max(buy * (1 - (r.sl ?? r.trail) / 100), H * (1 - r.trail / 100)) : buy * (1 - r.sl / 100);
      if (bo <= stop) return ret(bo);          // 봉 시작부터 손절선 아래 → 그 시가에 체결
      if (l <= stop) return ret(stop);
      H = Math.max(H, h);
    }
    return ret(B[B.length - 1][4]);
  }
  const tpP = r.tp ? buy * (1 + r.tp / 100) : Infinity, slP = r.sl ? buy * (1 - r.sl / 100) : 0;
  if (r.gap != null && ret(o) <= r.gap) return ret(o);
  if (o >= tpP || o <= slP) return ret(o); // 시가부터 목표·손절 밖이면 시가에 체결
  for (const [, bo, h, l] of B) {
    if (bo <= slP) return ret(bo);
    if (l <= slP) return ret(slP);
    if (h >= tpP) return ret(tpP);
  }
  return ret(B[B.length - 1][4]);
}

async function listMin() {
  const r = await fetch(`https://api.github.com/repos/${process.env.REPO}/contents/min?ref=sim-data`, {
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: "application/vnd.github+json" } });
  if (!r.ok) return [];
  return (await r.json()).map((x) => x.name).filter((n) => /^\d{4}-\d\d-\d\d\.json$/.test(n));
}

// scores: score.mjs 결과(days[D][k] = [코드,이름,D종가,...]) → scores.sim 채움
export async function simAll(scores) {
  const files = await listMin();
  const trades = Object.fromEntries(Object.keys(SETS).map((k) => [k, []]));
  for (const f of files) {
    const M = await readJson("sim-data", `min/${f}`);
    if (!M?.prev || !scores.days?.[M.prev]) continue;
    const d = scores.days[M.prev];
    for (const [set, keys] of Object.entries(SETS)) {
      const seen = new Set();
      for (const k of keys) for (const row of jbRows(d, k)) {
        if (seen.has(row[0]) || !row[2] || !M.rows[row[0]]) continue;
        seen.add(row[0]);
        const res = Object.fromEntries(RULES.map(([key, , r]) => [key, simOne(row[2], M.rows[row[0]], r)]));
        trades[set].push({ d: M.prev, code: row[0], name: row[1], res });
      }
    }
  }
  const sum = (L) => RULES.map(([key, name]) => {
    const v = L.map((t) => t.res[key]).filter((x) => x != null).map((x) => x - COST);
    const n = v.length, w = v.filter((x) => x > 0).length;
    return { key, name, n, win: n ? +(w / n * 100).toFixed(1) : null, avg: n ? +(v.reduce((a, b) => a + b, 0) / n).toFixed(2) : null,
      tot: +v.reduce((a, b) => a + b, 0).toFixed(1), worst: n ? +Math.min(...v).toFixed(2) : null };
  });
  scores.sim = { cost: COST, days: [...new Set(trades.all.map((t) => t.d))].sort(), jb: sum(trades.jb), old: sum(trades.old), top: sum(trades.top), t40: sum(trades.t40), res: sum(trades.res), all: sum(trades.all),
    trades: trades.all.slice(-60).map((t) => [t.d, t.code, t.name, ...RULES.map(([k]) => t.res[k] == null ? null : +t.res[k].toFixed(2))]) };
  console.log("매도 시뮬:", files.length, "일,", trades.all.length, "건");
  return scores;
}

if (process.argv.includes("--test")) {
  const bars = [["0900", 101, 102, 100.5, 101.5], ["0901", 101.5, 103.2, 101, 103], ["0902", 103, 106, 102.5, 105.5], ["0903", 105.5, 105.6, 101, 102], ["0904", 102, 102, 96, 97]];
  for (const [k, , r] of RULES) console.log(k, simOne(100, bars, r)?.toFixed(2));
}
