// Actions 공용: 데이터 브랜치 읽기/쓰기 (부모 없는 커밋 1개로 덮어씀 → 저장소가 커지지 않음)
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const REPO = process.env.REPO, TOKEN = process.env.GH_TOKEN;
export const kstNow = () => new Date(Date.now() + 9 * 3600e3);
export const kstStr = () => kstNow().toISOString().slice(0, 16).replace("T", " ");
export async function readJson(branch, file) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${file}?ref=${branch}`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github.raw+json" } });
  if (!r.ok) return null;
  try { return JSON.parse(await r.text()); } catch { return null; }
}
export function pushFiles(branch, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "d-"));
  for (const [f, v] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), typeof v === "string" ? v : JSON.stringify(v));
  }
  if (!REPO || !TOKEN) { console.log("REPO/GH_TOKEN 없음 → 업로드 생략:", dir); return; }
  const sh = (c) => execSync(c, { cwd: dir, stdio: "pipe" });
  sh(`git init -q && git checkout -q -b ${branch} && git add -A`);
  sh(`git -c user.name=data-bot -c user.email=data-bot@users.noreply.github.com commit -qm "${branch} ${kstStr()}"`);
  sh(`git push -qf https://x-access-token:${TOKEN}@github.com/${REPO}.git ${branch}`);
  console.log("pushed", branch, Object.keys(files).join(","));
}
