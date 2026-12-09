// 장 마감 기록: live-data 의 오늘 파일로 15:30 레이더·수급패턴을 계산해 history-data/history.json 에 쌓음
import { pushFiles, readJson } from "./lib.mjs";
await import("../radar.js");
const R0 = globalThis.Radar;
const lt = await readJson("live-data", "live/latest.json");
if (!lt) { console.log("live 데이터 없음"); process.exit(0); }
const [day, th] = await Promise.all([readJson("live-data", `live/${lt.date}.json`), readJson("live-data", "live/themes.json")]);
const R = R0.build(day, th?.themes || {}, { t: "15:30" });
if (!R) process.exit(0);
const hist = (await readJson("history-data", "history.json")) || { days: {} };
hist.days[lt.date] = {
  t: R.t,
  themes: R.themes.slice(0, 6).map((g) => [g.name, Math.round(g.sum), g.stocks.slice(0, 6).map((s) => [s.code, s.name, s.rate, Math.round(s.amt)])]),
  patterns: Object.fromEntries(Object.entries(R.patterns).map(([k, v]) => [k, v.slice(0, 15).map((x) => x.name)])),
  pmIn: R.pmIn.slice(0, 10).map((s) => [s.code, s.name, s.rate, Math.round(s.aft)]),
};
pushFiles("history-data", { "history.json": hist });
