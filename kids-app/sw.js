/* オフライン対応（サービスワーカー）
   ・有料・トライアル：画面・しくみ・絵・声 を ぜんぶ スマホ に とっておく（2026-11-17 代表）
     無料：画面・しくみ だけ。絵 と 声 は つかった もの だけ のこる（2026-11-24 代表：ネット なし は 有料 の 特典）
     とっておく いちらん は offline-files.js（node tools/build_offline_list.js で つくる）
   ・ふだん は まず ネット から 最新 を 取りに行き、つながらない とき だけ とっておいた 版 を つかう */
importScripts("offline-files.js");
const CACHE = "bunyu-" + self.OFFLINE_VERSION;

// さいしょ は 画面 と しくみ（html・css・js・アイコン）だけ。絵 と 声 は つかった とき に とっておく
// 有料・トライアル の とき だけ、アプリ が「ぜんぶ とっておいて」と たのむ（2026-11-24 代表：ネット なし は 有料 の 特典）
// 2026-12-13 代表：Android の ホーム画面 アプリ で、電波 が よわい と ボタン の 絵 が 出ず「斜め線」の ような 形 に なった
// → ボタン・背景・あいぼう（レベル1〜5）・おやつ・せんかき の 絵 も「画面 の 部品」として さいしょ に とっておく（約1.5MB）
const UI_IMG = /^img\/(study-icons|ui|code-icons|snack|bg|line)\/|^img\/deco-|^img\/(animal|car|veggie)-0[1-5]\.webp$/;
const isCore = (f) => f === "./" || /\.(html|css|js|webmanifest)$/.test(f) || /^icon-|^favicon/.test(f) || UI_IMG.test(f);
// 4こ ずつ じゅんばん に とっておく（2026-12-06：いっぺん に 約1,700こ たのむ と、子ども が おした 絵・声 が
// その うしろ に ならんで 1ぷん ちかく 出なかった。少しずつ なら おした もの が わりこめる）
const CACHE_LANES = 4;
function cacheList(list) {
  return caches.open(CACHE).then((c) => {
    // 1こ ずつ とっておく（どれか 1こ が とれなくても、ほか は のこす）。もう ある もの は とばす
    const one = (f) => c.match(f).then((hit) => hit ||
      fetch(f, { cache: "no-cache" }).then((res) => (res.ok ? c.put(f, res) : null)).catch(() => {}));
    let i = 0;
    const lane = () => (i < list.length ? one(list[i++]).then(lane) : null);
    return Promise.all(Array.from({ length: CACHE_LANES }, lane));
  });
}

self.addEventListener("install", (e) => {
  e.waitUntil(cacheList(self.OFFLINE_FILES.filter(isCore)));
  self.skipWaiting();
});

self.addEventListener("message", (e) => {
  if (!e.data || e.data.type !== "plan" || !e.data.full) return;
  e.waitUntil(cacheList(self.OFFLINE_FILES));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const net = fetch(e.request, { cache: "no-cache" })   // スマホに ためた古い版を使わず、毎回 新しいか 確かめる
    .then((res) => {
      if (res.ok || res.type === "opaque") {  // 文字の形（Google Fonts）なども とっておく
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    });
  const fromCache = () => caches.match(e.request).then((hit) => hit ||
    // 「?」つき の アドレス で ひらいた とき も、とっておいた 画面 を だす
    (e.request.mode === "navigate" ? caches.match("./", { ignoreSearch: true }) : undefined));
  // 絵 と 声 は、電波 が よわくて 2.5びょう たっても とどかない とき、とっておいた もの が あれば そちら を 出す（2026-12-13）
  const media = e.request.destination === "image" || e.request.destination === "audio" || /\.(webp|png|svg|mp3)$/.test(new URL(e.request.url).pathname);
  const slow = media ? new Promise((ok) => setTimeout(() => caches.match(e.request).then((hit) => hit && ok(hit)), 2500)) : null;
  const safeNet = net.catch(() => fromCache());
  e.respondWith(slow ? Promise.race([safeNet, slow]) : safeNet);
});
