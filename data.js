/* 데이터 브랜치(live-data·market-data·news-data·dart-data·history-data)에서 파일 받기.
 * ① 브랜치 최신 커밋 번호(sha)를 GitHub API(또는 중계)로 묻고 → raw/<sha>/경로 (캐시 영향 없음)
 * ② API 한도(IP당 시간 60회)에 걸리면 raw/<브랜치>/경로 (GitHub가 최대 5분 묵힘)
 */
(() => {
  const C = window.CFG, sha = {}, KEEP = 45000;
  const q = new URLSearchParams(location.search);
  if (q.get("local") != null) C.LOCAL = q.get("local") || "sample/";
  async function head(branch) {
    const h = sha[branch];
    if (h && Date.now() - h.at < KEEP) return h.s;
    try {
      const url = C.RELAY ? `${C.RELAY}/head/${branch}` : `https://api.github.com/repos/${C.REPO}/branches/${branch}`;
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw r.status;
      const j = await r.json();
      const s = j.sha || j.commit?.sha;
      sha[branch] = { s, at: Date.now() };
      return s;
    } catch (e) { return null; }
  }
  async function get(branch, path) {
    if (C.LOCAL) {
      const r = await fetch(C.LOCAL + path + "?t=" + Date.now());
      return r.ok ? r.json() : null;
    }
    const s = await head(branch);
    const ref = s || branch;
    const r = await fetch(`https://raw.githubusercontent.com/${C.REPO}/${ref}/${path}` + (s ? "" : "?t=" + Math.floor(Date.now() / 60000)));
    return r.ok ? r.json() : null;
  }
  window.Data = { get };
})();
