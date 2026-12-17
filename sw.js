// 화면 파일만 캐시(데이터는 항상 네트워크). 오프라인일 때 마지막 화면이라도 뜨게.
const V = "sn-38", FILES = ["./", "index.html", "style.css", "config.js", "data.js", "radar.js", "app.js", "data/events.js", "data/notes.js", "data/sectors.js", "data/themekw.js", "data/jbstats.js"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k))))));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
