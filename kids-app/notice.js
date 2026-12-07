/* =========================================================
   おうちの方への お知らせ（2026-12-01 代表：βの家庭に 有料を始めることを とどける）
   ---------------------------------------------------------
   ・アプリは 名前・メールを あずかっていないので、全員に とどけるのは この画面だけ
   ・NOTICES に 1つ 足すと 出る。live: false のあいだは 公開した住所では 出ない
     （パソコン・開発用の住所では いつも 出る。?notice=1 で「読んだ」を わすれて もう一度）
   ・ひらいたとき に 1回 出す（「閉じる」で その日は もう 出さない。3回 出したら おわり）
   ・保護者メニューで 読むまで、はぐるま の 下 に「📢 お知らせ」の ふだ
     （子どもが 閉じてしまっても、親が 気づけるように。チャットの お返事が あるときは そちらが さき）
   ・保護者向けなので 声はなし。漢字まじりの ふつうの文
   ・文は HTML に しない（かならず 文字として 出す）
   ========================================================= */
const NOTICE_KEY = "bunyu-notice-v1";
const NOTICE_MAX_AUTO = 3;

/* 1つ の お知らせ
   id     … かえない 名前（読んだかどうかを これで おぼえる）
   live   … true で 公開した住所にも 出る（【】が ぜんぶ うまってから true に）
   from / until … 出す期間（"2026-12-10" のように。空なら いつでも）
   played … true なら、いちど でも 学習した 子が いる 端末 だけ（はじめて来た人には 出さない）
   hidePaid … true なら、有料の 端末には 出さない
   body   … { h: 見出し } ／ { p: 文 } ／ { li: [文, 文] } ／ { note: 小さい文 } を ならべる */
const NOTICES = [
  {
    id: "paid-start-2026-12",
    live: true,   // 2026-12-05 代表：12/7 から 出す（有料・先着 とも 12/12（土）から）
    from: "2026-12-07", until: "",
    played: true,
    hidePaid: true,
    title: "有料プランを始めます",
    body: [
      { p: "ぶにゅう を使ってくださって、ありがとうございます。β版として、ここまで全部無料で遊んでいただきました。「名前を呼んでくれた！」「自分から読んでいた」などの声が、なによりのはげみでした。" },
      { p: "12月12日（土）から、ぶにゅう は有料プランを始めます。" },
      { h: "これからも無料で遊べるもの" },
      { li: ["19種類の遊び、それぞれ最初のステージ（何回でも）", "あいぼう 1体（レベル5まで）", "お子さま 1人分"] },
      { h: "有料プラン（月780円／年7,800円・税込）" },
      { li: ["19種類の遊びが全部（ひらがな46字・ものがたり・カタカナ・数字 など）", "あいぼう 3体・レベル10まで", "きょうだい 3人まで（1台で、それぞれの記録を分けて残せます）", "週のレポート・にがて練習", "毎月、新作の遊びとあいぼうを追加"] },
      { h: "まずは3日間、無料でお試しいただけます" },
      { p: "β版を使ってくださったご家庭も、カードの登録なしで3日間、全部の遊びをお試しいただけます。料金の画面の「3日間 無料でためす」からどうぞ。" },
      { h: "β版を使ってくださったご家庭へ" },
      { p: "先着50家庭は、解約しないかぎりずっと 月580円／年5,800円 です。12月12日（土）の受付開始と同時にお申し込みいただけます。β版のご家庭が、いちばん早く知っていただけるよう、このお知らせでお伝えしています。" },
      { note: "月額・年額あわせて50家庭まで。残りの数は料金の画面に出ます。" },
      { h: "いままでの記録は消えません" },
      { p: "あいぼうも、がんばりの記録も、きょうだいの記録も、そのまま残ります。無料のままでも、いまのあいぼうと続きから遊べます。" },
      { li: ["レベル6より大きく育ったあいぼうは、そのままの姿で残り、次のレベルアップだけ止まります", "ほかのあいぼう、2人目・3人目のお子さまの記録は、有料プランにすると続きから遊べます"] },
      { p: "広告は入れません。お子さまの名前や写真をお預かりすることもありません。わからないことは、保護者メニューの「チャットで送る」からお気軽にどうぞ。" },
      { note: "OMAKASE LAB（ぶにゅう）" },
    ],
  },
];

const noticeLoad = () => { try { return JSON.parse(localStorage.getItem(NOTICE_KEY) || "{}") || {}; } catch (e) { return {}; } };
const noticeSave = (r) => { try { localStorage.setItem(NOTICE_KEY, JSON.stringify(r)); } catch (e) {} };
const noticeDev = () => (window.Plan && Plan.isDevHost ? Plan.isDevHost(location.hostname) : /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
const noticeDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// この 端末 で、だれか ひとり でも 学習した こと が ある か（きょうだい の きろく も 見る）
function noticePlayed() {
  try {
    if (typeof state !== "undefined" && Object.values(state.days || {}).some((r) => r && r.n)) return true;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!/^aibou-proto-v1(-k\d+)?$/.test(k)) continue;
      const s = JSON.parse(localStorage.getItem(k) || "{}");
      if (Object.values((s && s.days) || {}).some((r) => r && r.n)) return true;
    }
  } catch (e) {}
  return false;
}

// いま 出す お知らせ（いちばん うえ の 1つ）
function noticeNow() {
  const today = noticeDay();
  const paid = window.Plan && Plan.current && Plan.current() === "paid";
  return NOTICES.find((n) => {
    if (!n.live && !noticeDev()) return false;
    if (n.from && today < n.from) return false;
    if (n.until && today > n.until) return false;
    if (n.hidePaid && paid) return false;
    if (n.played && !noticePlayed()) return false;
    return true;
  }) || null;
}
const noticeRec = (n) => { const r = noticeLoad(); return (r[n.id] = r[n.id] || {}), r; };
const noticeUnread = (n) => !!n && !noticeLoad()[n.id]?.read;

function noticeRender(n) {
  $("notice-title").textContent = n.title;
  const box = $("notice-body");
  box.textContent = "";
  for (const b of n.body) {
    let el;
    if (b.h) { el = document.createElement("p"); el.className = "notice-h"; el.textContent = b.h; }
    else if (b.li) { el = document.createElement("ul"); el.className = "notice-li"; for (const t of b.li) { const li = document.createElement("li"); li.textContent = t; el.append(li); } }
    else if (b.note) { el = document.createElement("p"); el.className = "notice-note"; el.textContent = b.note; }
    else { el = document.createElement("p"); el.textContent = b.p || ""; }
    box.append(el);
  }
  box.scrollTop = 0;
}

let noticeFromMenu = false;
function openNotice(fromMenu) {
  const n = noticeNow();
  if (!n) return;
  noticeFromMenu = !!fromMenu;
  noticeRender(n);
  const r = noticeRec(n);
  if (fromMenu) r[n.id].read = Date.now();   // 保護者メニュー（カギ の 先）で ひらいた ＝ 親 が 読んだ
  else { r[n.id].auto = (r[n.id].auto || 0) + 1; r[n.id].autoDay = noticeDay(); }
  noticeSave(r);
  $("notice-from-menu").classList.toggle("hidden", !!fromMenu);
  $("notice-modal").classList.remove("hidden");
  noticeBadges();
}
function closeNotice() {
  $("notice-modal").classList.add("hidden");
  noticeBadges();
}

function noticeBadges() {
  const n = noticeNow();
  const on = noticeUnread(n);
  document.querySelectorAll(".parent-gate").forEach((b) => b.classList.toggle("has-notice", on));
  const row = $("parent-notice-row");
  if (row) {
    row.classList.toggle("hidden", !n);
    if (n) {
      $("parent-notice-text").textContent = `お知らせ：${n.title}`;
      row.classList.toggle("unread", on);
    }
  }
}

$("notice-close").onclick = closeNotice;
$("parent-notice").onclick = () => openNotice(true);

// 保護者メニュー を ひらく たび に ふだ を 合わせる
(function hookParentMenu() {
  if (typeof openParentMenu !== "function") return;
  const orig = openParentMenu;
  // eslint-disable-next-line no-global-assign
  openParentMenu = function () { orig.apply(this, arguments); noticeBadges(); };
})();

// ひらいた とき に 1回 出す（その日 まだ で、3回 まで）
function noticeTryAuto() {
  noticeBadges();
  const n = noticeNow();
  if (!noticeUnread(n)) return;
  const rec = noticeLoad()[n.id] || {};
  if ((rec.auto || 0) >= NOTICE_MAX_AUTO || rec.autoDay === noticeDay()) return;
  setTimeout(() => {
    if (document.visibilityState === "hidden") return;
    if (!$("notice-modal").classList.contains("hidden")) return;
    // ホーム画面に追加 の 案内・保護者メニュー・カギ が 出ている ときは 出さない（つぎ に ひらいた とき）
    if (["install-modal", "parent-menu", "gate-modal"].some((id) => $(id) && !$(id).classList.contains("hidden"))) return;
    openNotice(false);
  }, 900);
}

(function autoShowNotice() {
  if (noticeDev() && new URLSearchParams(location.search).get("notice") === "1") {
    const n = noticeNow(); if (n) { const r = noticeLoad(); delete r[n.id]; noticeSave(r); }
  }
  noticeTryAuto();
})();

// 2026-12-07 代表：ホーム画面 の アプリ は うら で ひらいた まま の ことが 多く、もどった とき は 読みこみ なおさない。
// 12/6 に ひらいて 12/7 に もどった 端末 では、お知らせ も はぐるま の ふだ も 出ず、保護者メニュー を ひらいて はじめて 出た。
// → もどった とき（画面 が 見えた とき）にも 日付 を 見なおす
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") noticeTryAuto(); });
