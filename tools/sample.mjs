// 테스트·미리보기용 가짜 하루치 데이터 생성: node tools/sample.mjs [출력폴더]
// 실제 시세가 아님. 4가지 수급 패턴 종목과 테마 몇 개를 일부러 심어 둠.
import fs from "node:fs";
const out = process.argv[2] || "sample";
fs.mkdirSync(out + "/live", { recursive: true });
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const T = []; for (let m = 9 * 60; m <= 15 * 60 + 30; m++) T.push(m);
const tt = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
// 가격 경로 함수(분 → 전일 대비 %), 분당 거래대금(억)
const S = [
  // 코드, 이름, 경로, 분당 대금
  ["900001", "알파로보틱스", (m) => m < 630 ? (m - 540) * 0.2 : 18 - (m - 630) * 0.005, (m) => m < 630 ? 25 : 6],              // 패턴1
  ["900002", "베타로봇", (m) => m < 630 ? (m - 540) * 0.12 : 10.8 + Math.sin(m / 9), (m) => m < 630 ? 14 : 4],
  ["900003", "감마모션", (m) => 6 + (m - 540) * 0.02, () => 5],
  ["900004", "델타반도체", (m) => m < 630 ? (m - 540) * 0.1 : m < 890 ? 9 - (m - 630) * 0.03 : 1.2 + (m - 890) * 0.25, (m) => m < 630 ? 20 : m < 890 ? 8 : 30], // 패턴2
  ["900005", "엡실론테크", (m) => m < 630 ? (m - 540) * 0.06 : 5.4 - (m - 630) * 0.005, () => 9],
  ["900006", "제타바이오", (m) => m < 780 ? 0.5 + Math.sin(m / 7) * 0.3 : m < 890 ? 0.5 + (m - 780) * 0.12 : 13.7 - (m - 890) * 0.3, (m) => m < 780 ? 2 : m < 890 ? 22 : 35], // 패턴3
  ["900007", "에타제약", (m) => m < 780 ? 3 + Math.sin(m / 11) * 0.4 : 3 + (m - 780) * 0.07, (m) => m < 780 ? 3 : 16], // 패턴4
  ["900008", "세타헬스", (m) => 4 + Math.sin(m / 13), () => 6],
  ["900009", "이오타전자", (m) => 1 + Math.sin(m / 20) * 0.5, () => 60],   // 대형주
  ["900010", "카파에너지", (m) => 7 + Math.sin(m / 15), () => 7],          // 개별
];
const themes = { "로봇": ["900001", "900002", "900003"], "반도체": ["900004", "900005", "900009"], "바이오": ["900006", "900007", "900008"], "2차전지": ["900010"] };
const base = 10000, snaps = [], cum = {};
for (const m of T) {
  const s = [];
  for (const [code, name, path, vol] of S) {
    const rate = +(path(m) + (rnd() - 0.5) * 0.1).toFixed(2);
    cum[code] = (cum[code] || 0) + vol(m) * (0.8 + rnd() * 0.4);
    s.push([code, name, rate, +cum[code].toFixed(1), Math.round(base * (1 + rate / 100))]);
  }
  s.sort((a, b) => b[3] - a[3]);
  const k = (m - 540) / 390, kr = +(0.6 * Math.sin(k * 5) + 0.4 * k).toFixed(2), qr = +(-0.3 + 1.2 * k).toFixed(2);
  const idx = { k: [+(2600 * (1 + kr / 100)).toFixed(2), kr, Math.round(30000 + 90000 * k), 480, 380, 3, 0], q: [+(780 * (1 + qr / 100)).toFixed(2), qr, Math.round(20000 + 60000 * k), 900, 700, 5, 0] };
  const inv = { k: { i: Math.round(-3000 * k), f: Math.round(2500 * k + 300 * Math.sin(k * 9)), o: Math.round(800 * k), e: Math.round(-300 * k), sc: Math.round(400 * k), iv: 100, pn: Math.round(300 * k), pe: -50, ins: 20, bk: 5, jn: 10, na: 0 },
    q: { i: Math.round(1200 * k), f: Math.round(-900 * k), o: Math.round(-400 * k), e: 100, sc: -200, iv: -50, pn: -80, pe: -20, ins: 5, bk: 0, jn: 2, na: 0 } };
  snaps.push({ t: tt(m), s, up: [], idx, inv });
}
const day = { date: "2026-12-09", unit: "억", fields: ["code", "name", "rate", "amt", "price"], snaps, updated: "2026-12-09 15:30:00", sample: true,
  highs: [["900001", "알파로보틱스", 16.4, 11650], ["900007", "에타제약", 13.5, 11350]], limits: [] };
fs.writeFileSync(out + "/live/2026-12-09.json", JSON.stringify(day));
fs.writeFileSync(out + "/live/themes.json", JSON.stringify({ date: "2026-12-09", themes }));
fs.writeFileSync(out + "/live/latest.json", JSON.stringify({ date: "2026-12-09", updated: day.updated }));
console.log("ok", snaps.length, "snaps →", out);
