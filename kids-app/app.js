/* =========================================================
   あいぼうと せんかき（試作版）メインプログラム
   ---------------------------------------------------------
   大きく4つの部分に分かれています。
     1. データの保存と読み込み（端末の中だけに保存）
     2. 声と吹き出し（キャラのしゃべり）
     3. ホーム画面（なでる・タップ・えさをドラッグであげる）
     4. なぞり画面（せんかき・ひらがな。●から★へ線を引く判定と応援）
   ========================================================= */

/* ---------------------------------------------------------
   1. データの保存と読み込み
   --------------------------------------------------------- */
const SAVE_KEY = "aibou-proto-v1";
const DAILY_REWARD_LIMIT = 15;  // 1日にもらえるごほうびの上限（やめどき）。2026-11-07 長男の試用で 5→15 に
const MAX_STAGE = 10;

// 次の段階に上がるのに必要なポイント（段階が上がるほど多く）
// 2026-11-24 代表：すぐ レベルアップ して しまう → ふやす。おやつ1セット（みず1＋ごはん2）＝3 なので
// レベル1→2 は 2セット、9→10 は 10セット。ぜんぶ で 54セット。レベルアップ は 1日1かい まで（grewToday）
const needPoints = (stage) => 3 * (stage + 1);

function defaultState() {
  return {
    petType: null,     // えらんだあいぼう
    stage: 1,          // 成長段階 1〜10
    grewDay: "",       // さいご に レベルアップ した 日（1日1かい まで）
    openDay: "",       // さいご に ひらいた 日（その日 はじめて なら カレンダー で ほめる）
    points: 0,         // 今の段階でたまったポイント
    water: 1,          // 最初に1つずつプレゼント（あげ方を覚えてもらうため）
    food: 1,
    special: 0,        // とくべつ な おやつ（おけいこ を ぜんぶ やったら たからばこ から。2026-12-12）
    level: 0,          // 次に出すせんかきの問題番号
    hiraLevel: 0,      // 次に出すひらがなの番号
    readLevel: 0,      // 次に出す「いっしょに よもう」の番号
    storyIndex: 0,     // 次に読む ものがたり
    kataLevel: 0,      // 次に出すカタカナ
    numLevel: 0,       // 次に出す すうじ
    abcLevel: 0,       // 次に出す アルファベット
    gameLevel: {},     // ためしの あそび（めいろ など）ごとの すすみ
    sets: {},          // しゅるい ごとの「おやつ まで あと なんこ」の かず
    played: {},        // しゅるい ごとに やった かず（にがて・すき を みる）
    course: null,      // きょうの おけいこ
    coursePlan: null,  // おけいこ の 設定 { band: 年齢 の めやす, steps: その子 だけ の 中身, fun } （2026-11-12）
    sound: true,
    graduated: [],     // 10段階まで育てたあいぼう（ずかん）
    pets: {},          // あいぼうごとの育ち具合（とちゅうで かえても もどってこられる）
    daily: { date: "", rewards: 0, playMs: 0, log: {}, restAt: 0 },
    child: { name: "", suffix: "ちゃん" },   // よびかけ用の おなまえ（この端末の中だけ。外には送らない）
    days: {},          // がんばり カレンダー：{ "2026-11-7": { n: やった かず, c: おけいこ ぜんぶ できたか } }
    playLimit: 20,     // あそぶ 時間の めやす（分）。0＝なし
    stats: {},         // 日ごと・しゅるい ごとの うまさ（はやさ・まっすぐさ・まちがい）。30日ぶん だけ のこす
    last: {},          // おなじ もんだい の まえ の けっか（「まえより はやく かけたね」用）
    firsts: {},        // はじめて できた ひ（あたらしく かけた もじ など）
    freePos: {},       // 無料プラン の とき の すすみ（ステージ1 の 中 だけ。有料 の すすみ とは べつ に かぞえる。2026-11-24）
    learnedDrag: false // 一度でもえさをあげたか（ヒント表示用）
  };
}

/* きょうだい（2026-11-14 代表：1台 で 3人 まで。保護者メニュー で 子ども を 足す と、さいしょ の 画面 に「だれが あそぶ？」が 出る。
   足して いない ときは 今まで どおり 1人 で、えらぶ 画面 は 出ない）
   ・1人め の きろく は 今まで の SAVE_KEY の まま（すでに ある きろく を そのまま つかう）
   ・2人め・3人め は SAVE_KEY-k2 など。子ども ごと に あいぼう・すすみ・おけいこ・おやつ の かず・カレンダー が べつべつ */
const FAMILY_KEY = "bunyu-family-v1";
const MAX_KIDS = 3;
function loadFamily() {
  try {
    const f = JSON.parse(localStorage.getItem(FAMILY_KEY) || "null");
    if (f && Array.isArray(f.kids) && f.kids.length) return f;
  } catch (e) {}
  return { kids: [{ id: "k1" }], cur: "k1" };
}
let family = loadFamily();
function saveFamily() { if (window.__restoring) return; try { localStorage.setItem(FAMILY_KEY, JSON.stringify(family)); } catch (e) {} }
const kidKey = (id) => (id === "k1" ? SAVE_KEY : `${SAVE_KEY}-${id}`);
const curKey = () => kidKey(family.cur);
const hasSiblings = () => family.kids.length > 1;
// ほかの 子 の きろく を のぞく（なまえ・あいぼう の かお を 出す ため。いま の 子 は state）
function peekKid(id) {
  if (id === family.cur) return state;
  try { return Object.assign(defaultState(), JSON.parse(localStorage.getItem(kidKey(id)) || "{}")); } catch (e) { return defaultState(); }
}
function switchKid(id) {
  if (id === family.cur || !family.kids.some((k) => k.id === id)) return;
  saveState();
  family.cur = id;
  saveFamily();
  state = loadState();
}
function addKid() {
  if (family.kids.length >= MAX_KIDS) return null;
  let n = 2; while (family.kids.some((k) => k.id === `k${n}`)) n++;
  const id = `k${n}`;
  family.kids.push({ id });
  try { localStorage.removeItem(kidKey(id)); } catch (e) {}
  switchKid(id);
  return id;
}
function removeKid(id) {
  if (family.kids.length <= 1) return;
  try { localStorage.removeItem(kidKey(id)); } catch (e) {}
  family.kids = family.kids.filter((k) => k.id !== id);
  if (family.cur === id) { family.cur = family.kids[0].id; state = loadState(); }
  saveFamily();
}
const kidLabel = (s, i) => (s.child && s.child.name ? s.child.name + (s.child.suffix || "") : `${i + 1}人め`);

function loadState() {
  try {
    const raw = localStorage.getItem(curKey());
    if (raw) {
      const s = Object.assign(defaultState(), JSON.parse(raw));
      if (!s.pets) s.pets = {};
      if (typeof s.hiraLevel !== "number") s.hiraLevel = 0;
      if (typeof s.readLevel !== "number") s.readLevel = 0;
      if (typeof s.storyIndex !== "number") s.storyIndex = 0;
      if (typeof s.kataLevel !== "number") s.kataLevel = 0;
      if (typeof s.numLevel !== "number") s.numLevel = 0;
      if (typeof s.abcLevel !== "number") s.abcLevel = 0;
      ["gameLevel", "sets", "played", "days", "stats", "last", "firsts", "freePos"].forEach((k) => { if (!s[k]) s[k] = {}; });
      if (!s.child) s.child = { name: "", suffix: "ちゃん" };
      if (typeof s.playLimit !== "number") s.playLimit = 20;
      return s;
    }
  } catch (e) { /* 保存できない環境でも動くようにする */ }
  return defaultState();
}

// ブラウザ に「この きろく は かってに けさないで」と たのむ（とくに iPhone の Safari。ゆるして もらえない ことも ある）
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}

function saveState() {
  if (window.__restoring) return;   // 記録 を もどした あと、よみなおす まで は 上がき しない
  try { localStorage.setItem(curKey(), JSON.stringify(state)); } catch (e) {}
}

let state = loadState();

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// きょう の きろく（日づけ が かわったら あたらしく する）
function ensureDaily() {
  const today = todayKey();
  if (state.daily.date !== today) state.daily = { date: today, rewards: 0, playMs: 0, log: {}, restAt: 0 };
  if (!state.daily.log) state.daily.log = {};
  if (typeof state.daily.playMs !== "number") state.daily.playMs = 0;
  return state.daily;
}

/* おなまえ（2026-11-07 代表：なまえを よんで あげたい）
   ・ほごしゃメニューで いれる ニックネーム。この端末の中だけに 保存し、外には 送らない */
function callName() {
  const c = state.child || {};
  return c.name ? c.name + (c.suffix || "") : "";
}
// ときどき なまえ を よんで あげる（p＝よぶ かくりつ）
function withName(text, p = 0.5) {
  const n = callName();
  return n && Math.random() < p ? `${n}、${text}` : text;
}

// きょう もう レベルアップ した か（2026-11-24 代表：レベルアップ は 1日1かい。
// その日 は「おなか いっぱい」で おやつ を たべない・もらわない（おやつ ばかり たまらない ように））
function grewToday() { return state.grewDay === todayKey(); }
// 2026-11-28 代表：レベルアップ した 日 も おやつ は もらえて あげられる（ゲージ は 満タン まで たまり、レベルアップ は つぎ の 日）。
// かわり に、あそぶ 時間 の めやす の 2ばい あそんだ ら、その日 は もう おやつ を もらえない・あげられない（sleepyNow）
function snackStopToday() { return typeof sleepyNow === "function" && sleepyNow(); }
// レベルアップ した 日 で、ゲージ が 満タン（あした おおきく なる）
function fullToday() { return grewToday() && state.points >= needPoints(state.stage); }

// きょう、まだ ごほうびを もらえるか
function rewardsLeftToday() {
  if (snackStopToday()) return 0;
  if (state.daily.date !== todayKey()) return DAILY_REWARD_LIMIT;
  return Math.max(0, DAILY_REWARD_LIMIT - state.daily.rewards);
}

/* あいぼうを えらぶ／かえる
   いまのあいぼうの育ち具合を しまってから、えらんだ子の育ち具合を とりだします。
   （とちゅうで ほかの子を ためしても、もどれば つづきから） */
function choosePet(type) {
  if (state.petType) state.pets[state.petType] = { stage: state.stage, points: state.points };
  const saved = state.pets[type] || { stage: 1, points: 0 };
  state.petType = type;
  state.stage = saved.stage;
  state.points = saved.points;
  saveState();
  return !!state.pets[type];
}

/* ---------------------------------------------------------
   2. 声と吹き出し
   --------------------------------------------------------- */
const pick = (list) => list[Math.floor(Math.random() * list.length)];
let lastSpeakAt = 0;

/**
 * キャラにしゃべらせる
 * @param {HTMLElement} bubbleEl - 吹き出しの要素
 * @param {string} text - ことば
 * @param {boolean|number} force - true なら必ずしゃべる。数字なら「前回から何ミリ秒あいていればしゃべるか」
 */
function say(bubbleEl, text, force = false, holdMs = 2200, audioId) {
  const now = Date.now();
  // しゃべりすぎないよう、前回から一定時間（通常1.6秒）はがまんする
  const gap = force === true ? 0 : (typeof force === "number" ? force : 1600);
  if (now - lastSpeakAt < gap) return;
  lastSpeakAt = now;

  bubbleEl.textContent = text;
  bubbleEl.classList.add("show");
  clearTimeout(bubbleEl._timer);
  bubbleEl._timer = setTimeout(() => bubbleEl.classList.remove("show"), holdMs);

  if (audioId) speakId(audioId, text);
  else speak(text);
  if (bubbleEl && bubbleEl.id !== "bubble") miniTalk(text);   // まなぶ 画面 の 小さな あいぼう も 口 を ぱくぱく
}
// あいぼう の ことば（ホーム で しゃべる VOICE／PLAY_VOICE や、よろしくね・おかえり）を しゃべらせる。
// 録音 が あれば それ、なければ よみあげ に なる（petVoiceAudioId が じどうで さがす）
function sayPet(bubbleEl, text, force = false, holdMs = 2200) {
  const before = lastSpeakAt;
  say(bubbleEl, text, force, holdMs, petVoiceAudioId(text, state.petType));
  if (lastSpeakAt !== before && bubbleEl && bubbleEl.id === "bubble") petTalk(text);   // ホーム の あいぼう は 口 を ぱくぱく
}

// 読み上げ（試作用に端末の機能を使う。本番は録音した声に差し替え）
// ・2026-11-08：まえ の 声 が おわるまで つぎ を まつ（とちゅう で きれない）。まって いい のは 3つ まで
// ・now：さわった とき の 声（かぞえる・ことば を きく など）は、まって いる 声 を けして すぐ よむ
// 画面の ●・★ は「まる」「ほし」と よむ
// audio：kids-app/audio/<ID>.mp3 が あれば それ を つかい、なければ たんまつ の よみあげ に する
// Web Audio API で ならす（<audio> タグ だと、iPhone で ノッチ の よこ に「いま 音 が でてます」の しるし が でて しまう ため）
const AUDIO_DIR = "audio/";
const audioMissing = new Set(); // この セッション で「ファイル が なかった」と わかった ID（もういちど さがさない）
const audioBufferCache = new Map(); // id → よみこみずみ の AudioBuffer（もういちど とってこなくて いい ように）
let audioCtx = null;
let audioCtxBorn = 0;        // いま の 音 の しくみ を 作った 時刻
let audioNeedsFresh = false; // アプリ を とじた（うしろ に まわした）あと。つぎ の タップ で 作りなおす
function getAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    audioCtxBorn = Date.now();
  }
  // iPhone は タップ の なか で resume しないと 音 が でない
  if (audioCtx.state === "suspended" || audioCtx.state === "interrupted") audioCtx.resume().catch(() => {});
  return audioCtx;
}
/* 録音 の 声 が iPhone で ならない の を なおす（2026-11-15 代表：フォルダ の 声 に なって いない）
   ・iPhone の Safari は、タップ の なか で うごかし はじめた 音 しか ならさない。声 は すこし あと（setTimeout）に
     ながれる ので、音 の しくみ が とまった まま だった → タップ する たび に（うごく まで）音 の しくみ を おこす
   ★ やっては いけない こと（2026-11-16 代表：カメラ の よこ に しるし が でる。docs/voice-system.md）
     ・navigator.audioSession.type = "playback" に しない（iPhone が「音楽 を 再生中」と おもい、カメラ の よこ に 出る）
     ・<audio> タグ・new Audio() で ならさない（おなじ しるし が 出る。Web Audio だけ を つかう）
     → そのため マナー（おと なし）スイッチ が オン の とき、録音 の 声 は 鳴らない（iPhone の きまり） */
/* 2026-11-21 代表：とちゅう で 声 が 出なく なった／アプリ を とじて ひらきなおすと 音 が 出ない
   ・iPhone は 通知・電話・ほか の 音・アプリ を とじる など で、音 の しくみ を とめる
   ・とじて もどった とき は「うごいて いる（running）」と いいながら 音 が 出ない ことが ある（iPhone の くせ）
   → アプリ を とじたら しるし を つけ、つぎ の タップ の なか で 音 の しくみ を 作りなおす
   → とまって いる（running で ない）とき も、作って 1びょう いじょう たって いれば 作りなおす
     （作った ばかり の もの は resume を まつ。タップ 1かい で pointerup・touchend・click と 3かい よばれる ため）
   ・よみこんだ 声 の データ（audioBufferCache）は 作りなおしても そのまま つかえる */
function unlockAudio() {
  let replay = null;
  if (audioCtx && (audioNeedsFresh || (audioCtx.state !== "running" && Date.now() - audioCtxBorn > 1000))) {
    // さわった しゅんかん（pointerdown）に ならし はじめた 声 が あれば、あたらしい 音 の しくみ で ならしなおす
    if (speech.cur && speech.cur.kind === "audio") replay = speech.cur;
    stopAudioSrcs();
    if (typeof Sfx !== "undefined") Sfx.stopBgm();   // おんがく も あたらしい 音 の しくみ で ならしなおす（下）
    try { audioCtx.close(); } catch (e) {}
    audioCtx = null;
    replay = replay || "bgm";
  }
  audioNeedsFresh = false;
  const ctx = getAudioCtx();
  if (!ctx) return;
  if (replay && replay !== "bgm" && speech.cur === replay) speechStart(replay);
  if (replay) { const a = document.querySelector(".screen.active"); if (a) screenBgm(a.id.replace("screen-", "")); }
  try {   // むおん を ほんの すこし ならす（iPhone で 音 の しくみ を おこす おまじない）
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch (e) {}
}
["touchend", "pointerup", "click", "keydown"].forEach((t) => document.addEventListener(t, unlockAudio, true));
// アプリ を とじた とき：まって いた 声 は すてて（あとで まとめて ながれない ように）、つぎ の タップ で 音 の しくみ を 作りなおす
function onAppHidden() { speechStop(); if (typeof Sfx !== "undefined") Sfx.stopBgm(); audioNeedsFresh = true; }
document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") onAppHidden(); });
window.addEventListener("pagehide", onAppHidden);
window.addEventListener("pageshow", (e) => { if (e.persisted) audioNeedsFresh = true; });
const speech = { cur: null, queue: [], safety: null, quiet: [], audioSrcs: [] };
function stopAudioSrcs() {
  speech.audioSrcs.forEach((s) => { try { s.onended = null; s.stop(); } catch (e) {} });
  speech.audioSrcs = [];
}
function speechFinish(item) {
  if (speech.cur !== item) return;
  clearTimeout(speech.safety);
  speech.cur = null;
  speech.audioSrcs = [];
  // まって いる あいだ に ふるく なった 声（4びょう いじょう まえ に たのんだ もの）は すてる
  // （声 が つまった あと に、まえ の 声 が まとめて ながれない ように。2026-11-21 代表）
  while (speech.queue.length && Date.now() - speech.queue[0].at > 4000) speech.queue.shift();
  const n = speech.queue.shift();
  if (n) speechStart(n);
  else { const q = speech.quiet; speech.quiet = []; q.forEach((f) => f()); }
}
/* 2026-11-26 代表：録音 で ない 声（端末 の よみあげ）は びっくり する ので 流さない。かならず 録音 の 声 に する
   → 録音 が ない・つなげない・音 の しくみ が まだ とまって いる とき は だまる（つぎ の 声 へ すすむ）
   録音 が ない 文 は コンソール に「録音なし」と 出し、window.voiceMissing に ためる（録音リスト に 足す ため） */
const TTS_FALLBACK = false;
window.voiceMissing = window.voiceMissing || [];
function ttsStart(item) {
  if (!TTS_FALLBACK) {
    if (item.text && !window.voiceMissing.includes(item.text)) { window.voiceMissing.push(item.text); console.info("録音なし（だまる）:", item.text); }
    speechFinish(item);
    return;
  }
  if (!("speechSynthesis" in window)) { speechFinish(item); return; }
  try {
    const u = new SpeechSynthesisUtterance(item.text);
    u.lang = item.lang;
    if (item.voice) u.voice = item.voice;
    u.pitch = item.pitch;
    u.rate = item.rate;
    u.onend = u.onerror = () => speechFinish(item);
    // onend が こない 端末 の ための ほけん（字 の かず から おおよそ の ながさ）
    speech.safety = setTimeout(() => speechFinish(item), 2000 + item.text.length * 320 / item.rate);
    // 2026-11-21 代表：声 が 出ない と おもったら、たまって いた 声 が いっき に ながれた
    // （iPhone の よみあげ が とまって いる あいだ に、つぎ つぎ たのんだ 声 が 端末 の なか に たまって いた）
    // → たのむ まえ に、端末 の なか に のこって いる 声 を けす（こちら の じゅんばん は speech.queue で まもる）
    try { if (speechSynthesis.paused) speechSynthesis.resume(); speechSynthesis.cancel(); } catch (e) {}
    speechSynthesis.speak(u);
  } catch (e) { speechFinish(item); }
}
// 部品 を つなぐ とき は、まえ と うしろ の むおん を けずって すきま を そろえる（2026-11-16）
// 1もじ（kana-）は 声 の 出はじめ・おわり の よわい ところ も けずり、はし を ふわっと して つなぐ
// （2026-11-20 代表：なまえ の 1おん 1おん が あいて きこえる。どの なまえ でも おなじ ように なる）
const trimCache = new Map();
function trimmedOf(id, buf, ctx) {
  if (trimCache.has(id)) return trimCache.get(id);
  const kana = /^kana-/.test(id);
  const d = buf.getChannelData(0), sr = buf.sampleRate;
  let a = 0, b = d.length - 1;
  if (kana) {
    // 5ミリびょう ごと の 音 の 大きさ で、いちばん 大きい ところ の 12% より 小さい はし を けずる
    const win = Math.max(1, Math.floor(sr * 0.005)), env = [];
    for (let i = 0; i + win <= d.length; i += win) {
      let e = 0; for (let j = i; j < i + win; j++) e += d[j] * d[j];
      env.push(Math.sqrt(e / win));
    }
    const th = Math.max(0.01, Math.max(...env) * 0.12);
    let s0 = env.findIndex((e) => e > th), s1 = env.length - 1 - [...env].reverse().findIndex((e) => e > th);
    if (s0 < 0) { s0 = 0; s1 = env.length - 1; }
    a = Math.max(0, s0 * win - Math.floor(sr * 0.008)); b = Math.min(d.length - 1, (s1 + 1) * win + Math.floor(sr * 0.01));
  } else {
    const th = 0.02, pad = Math.floor(sr * 0.03);
    while (a < b && Math.abs(d[a]) < th) a++;
    while (b > a && Math.abs(d[b]) < th) b--;
    a = Math.max(0, a - pad); b = Math.min(d.length - 1, b + pad);
  }
  let out = buf;
  if (b > a && (a > 0 || b < d.length - 1)) {
    out = ctx.createBuffer(buf.numberOfChannels, b - a + 1, sr);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const o = out.getChannelData(c);
      o.set(buf.getChannelData(c).subarray(a, b + 1));
      if (kana) {   // はし を ふわっと（ぷつっ と いう 音 を ふせぐ・かさねて つなぐ ため）
        const fi = Math.min(o.length, Math.floor(sr * 0.008)), fo = Math.min(o.length, Math.floor(sr * 0.03));
        for (let i = 0; i < fi; i++) o[i] *= i / fi;
        for (let i = 0; i < fo; i++) o[o.length - 1 - i] *= i / fo;
      }
    }
  }
  trimCache.set(id, out);
  return out;
}
// はじめ の むおん だけ を けずる（おわり と 声 の よわい 出はじめ は のこす。「さ」の「s」など を きらない ため）
const leadTrimCache = new Map();
function leadTrimmedOf(id, buf, ctx) {
  if (leadTrimCache.has(id)) return leadTrimCache.get(id);
  const d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.max(1, Math.floor(sr * 0.005));
  let peak = 0;
  for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; }
  const th = Math.max(0.004, peak * 0.03);
  let a = 0;
  for (let i = 0; i + win <= d.length; i += win) {
    let e = 0; for (let j = i; j < i + win; j++) e += d[j] * d[j];
    if (Math.sqrt(e / win) > th) { a = i; break; }
  }
  a = Math.max(0, a - Math.floor(sr * 0.02));
  let out = buf;
  if (a > 0) {
    out = ctx.createBuffer(buf.numberOfChannels, d.length - a, sr);
    for (let c = 0; c < buf.numberOfChannels; c++) out.getChannelData(c).set(buf.getChannelData(c).subarray(a));
  }
  leadTrimCache.set(id, out);
  return out;
}
// さき に よみこんで おく（さわった とき に ファイル を とりに いかなくて いい ように）
function preloadAudio(ids) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  ids.forEach((id) => { if (id && AUDIO_HAVE.has(id) && !audioMissing.has(id)) loadBuffer(ctx, id).then((b) => { if (/^kana-/.test(id)) leadTrimmedOf(id, b, ctx); }).catch(() => {}); });
}
function loadBuffer(ctx, id) {
  const cached = audioBufferCache.get(id);
  if (cached) return Promise.resolve(cached);
  return fetch(AUDIO_DIR + id + ".mp3")
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error("not found"))))
    .then((buf) => ctx.decodeAudioData(buf))
    .then((decoded) => { audioBufferCache.set(id, decoded); return decoded; })
    .catch((e) => { audioMissing.add(id); throw e; });
}
// item.ids：つなぐ 録音 の ID（1つ なら そのまま、2つ いじょう は 部品 を つなぐ）
function audioStart(item) {
  const ctx = getAudioCtx();
  if (!ctx) { ttsStart(item); return; }
  const ids = item.ids;
  let fellBack = false;
  const fallback = () => {
    if (fellBack || speech.cur !== item || ctx !== audioCtx) return;   // 音 の しくみ を 作りなおした（あたらしい ほう で ならしなおす）
    fellBack = true;
    stopAudioSrcs();
    ttsStart(item);
  };
  const playBuffers = (bufs) => {
    if (speech.cur !== item || fellBack) return; // まつ あいだ に べつ の こと を しゃべる ことに なった
    if (ctx !== audioCtx) return;                 // 音 の しくみ を 作りなおした（unlockAudio が ならしなおす）
    // 音 の しくみ が まだ とまって いる（タップ の まえ など）→ だまる より よみあげ で
    if (ctx.state !== "running") {
      ctx.resume().catch(() => {});
      setTimeout(() => { if (speech.cur !== item) return; if (ctx.state === "running" && ctx === audioCtx) playBuffers(bufs); else fallback(); }, 400);
      return;
    }
    const join = bufs.length > 1;
    // 1もじ を 1つ だけ ならす とき（いっしょに よもう で 字 を さわった など）は、はじめ の むおん だけ けずって すぐ 鳴らす
    // （2026-11-21 代表：さわって から 音 が 出る まで おそい。1もじ の 録音 は はじめ に 0.1〜0.3びょう の むおん が ある）
    // 1つ の 録音 も まえ と うしろ の むおん を けずる（2026-11-22 代表：「せーの！」の あと の 間 が ながい。
    // ElevenLabs の 声 は おわり に 1びょう ほど むおん が ある → つぎ の 声 が それ を まって いた）
    const list = join ? bufs.map((b, i) => trimmedOf(ids[i], b, ctx))
      : /^kana-/.test(ids[0]) ? [leadTrimmedOf(ids[0], bufs[0], ctx)] : [trimmedOf(ids[0], bufs[0], ctx)];
    let t = ctx.currentTime + (join ? 0.02 : 0.005);
    const tStart = t;
    stopAudioSrcs();
    list.forEach((buf, i) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      if (i === list.length - 1) src.onended = () => speechFinish(item);
      try { src.start(t); } catch (e) { fallback(); }
      speech.audioSrcs.push(src);
      // 1もじ どうし（なまえ）は すこし かさねて つなぐ（ことば に きこえる ように）。
      // なまえ の あと の「くん」「ちゃん」など は すきま なし、ほか は すこし あける
      const next = ids[i + 1] || "", kanaNow = /^kana-/.test(ids[i]);
      t += kanaNow && /^kana-/.test(next) ? Math.max(buf.duration * 0.55, buf.duration - 0.08)
        : kanaNow && /^name-/.test(next) ? Math.max(buf.duration * 0.7, buf.duration - 0.03)
        : buf.duration + 0.06;
    });
    clearTimeout(speech.safety);
    speech.safety = setTimeout(() => speechFinish(item), (t - ctx.currentTime + 1) * 1000);
    // 鳴りはじめ を しらせる（ものがたり の おてほん が 声 の ながさ に あわせて 字 を ひからせる。2026-11-28 代表）
    if (item.onStart) { try { item.onStart(t - tStart, tStart - ctx.currentTime); } catch (e) {} }
  };
  clearTimeout(speech.safety);
  speech.safety = setTimeout(fallback, 8000); // ファイル が ずっと とどかない とき の ほけん
  Promise.all(ids.map((id) => loadBuffer(ctx, id))).then(playBuffers).catch(fallback);
}
function speechStart(item) {
  speech.cur = item;
  clearTimeout(speech.safety);
  if (item.kind === "audio" && item.ids && item.ids.length && item.ids.every((id) => AUDIO_HAVE.has(id) && !audioMissing.has(id))) audioStart(item);
  else ttsStart(item);
}
/* 2026-11-22 代表：つぎ の ページ・つぎ の うごき に うつったら、まえ の 声 は すぐ やめて ほしい
   （2かくめ・3かくめ を かいて いる のに、まだ まえ の こと を 言って いた）
   ・子ども が さわる たび に actSeq を ふやす。声 は たのまれた とき の actSeq を おぼえる
   ・あたらしい 声 が きた とき、いま しゃべって いる 声 が「まえ の タッチ より まえ」に たのまれた もの なら、
     まって いる 声 も ふくめて すぐ やめて、あたらしい 声 を だす
   ・さわって いない あいだ の じゅんばん の 声（たしざん の おはなし など）は いままで どおり じゅんばん に */
let actSeq = 0, lastActAt = 0;
["pointerdown", "touchstart", "keydown"].forEach((t) => window.addEventListener(t, () => { actSeq += 1; lastActAt = Date.now(); }, true));
window.addEventListener("pointermove", (e) => { if (e.buttons) lastActAt = Date.now(); }, true);
function speechEnqueue(item, now) {
  if (!state.sound) return;
  item.at = Date.now();
  item.seq = actSeq;
  if (!now && speech.cur && (speech.cur.seq || 0) < item.seq && Date.now() - lastActAt < 2500) now = true;
  if (now) {
    speech.queue = [];
    if (speech.cur) {
      speech.cur = null; clearTimeout(speech.safety);
      stopAudioSrcs();
      try { if ("speechSynthesis" in window) speechSynthesis.cancel(); } catch (e) {}
    }
    speechStart(item);
    return;
  }
  if (!speech.cur) { try { if ("speechSynthesis" in window) speechSynthesis.cancel(); } catch (e) {} speechStart(item); return; }
  speech.queue.push(item);
  if (speech.queue.length > 3) speech.queue.shift();
}
// しゃべって いる 声 も まって いる 声 も ぜんぶ とめる（あそび を でる とき など）
function speechStop() {
  speech.queue = [];
  speech.cur = null;
  clearTimeout(speech.safety);
  stopAudioSrcs();
  try { if ("speechSynthesis" in window) speechSynthesis.cancel(); } catch (e) {}
  const q = speech.quiet; speech.quiet = []; q.forEach((f) => f());
}
// 声 が ぜんぶ おわったら fn（音 なし の とき は すぐ）
function whenQuiet(fn) {
  if (!speech.cur && !speech.queue.length) fn();
  else speech.quiet.push(fn);
}
function cleanSpeechText(text) {
  return String(text).replace(/●/g, "まる").replace(/★/g, "ほし")
    .replace(/✋（もつ）|✋ の ブロック/g, "もつ ブロック").replace(/🍪/g, "おやつ").replace(/🏠/g, "おうち")   // プログラミング の えもじ
    .replace(/[〜「」]/g, "");
}
/* 録音した 声 を さがす（2026-11-15 代表：フォルダ に いれた 声 を 反映）
   ・表 は voice-ids.js（node tools/build_voice_ids.js で つくる。ある ファイル だけ のって いる）
   ・ことば の ●★・きごう・すきま は くらべない（voiceKey は tools/build_voice_ids.js と おなじ きまり）
   ・キャラ ごと の 声 は いま の あいぼう の もの だけ。なければ 端末 の よみあげ */
const voiceKey = (t) => String(t).replace(/●/g, "まる").replace(/★/g, "ほし")
  .replace(/[\s　〜~「」！!？?…。、,.♪・ー-]/g, "").replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));  // カタカナ は ひらがな と おなじ 声（コップ＝こっぷ）
const VOICE_TABLE = typeof VOICE_IDS === "object" ? VOICE_IDS : {};
const AUDIO_HAVE = new Set(Object.values(VOICE_TABLE).flatMap((v) => (typeof v === "object" ? Object.values(v) : [v])));
function recordedId(text) {
  const v = VOICE_TABLE[voiceKey(text)];
  return v && typeof v === "object" ? v[state.petType] : v;
}
// 録音 を つかえる か：① 文 まるごと ② 部品 を つないで（voice-parts.js。なまえ・「し」など）③ なければ よみあげ
function recordedIds(text) {
  const id = recordedId(text);
  if (id) return [id];
  // 2026-11-22：えもじ が 入る 文（「おしい！ 🐤 を ひとつずつ…」「✋ の ブロック で…」）は、録音 の 文 に えもじ が ない ので
  // ① よみあげ と おなじ 書きかえ（✋→もつ ブロック など）② のこった えもじ と その あと の「を」を はずして さがす
  const clean = cleanSpeechText(text);
  const noPic = clean.replace(/(?:\p{Extended_Pictographic}️?)+\s*(?:[をで]\s)?/gu, "");
  // 2026-11-22：「🍎 を ひとつずつ…」は 録音 が「を ひとつずつ…」なので、えもじ だけ はずした もの も さがす
  const picOnly = clean.replace(/(?:\p{Extended_Pictographic}️?)+\s*/gu, "");
  for (const t of [clean, noPic, picOnly]) { const id2 = t !== text && recordedId(t); if (id2) return [id2]; }
  // 1もじ の ことば（ことばカード の「て」「め」）は 1もじ の 録音（#て）を つかう
  const k1 = voiceKey(text);
  if ([...k1].length === 1) { const v = VOICE_TABLE["#" + k1]; if (v && typeof v !== "object") return [v]; }
  if (typeof VoiceParts !== "object") return null;
  const name = (state.child && state.child.name) || "";
  const ok = (x) => AUDIO_HAVE.has(x) && !audioMissing.has(x);
  return VoiceParts.plan(text, VOICE_TABLE, state.petType, name, ok) ||
    (noPic !== text ? VoiceParts.plan(noPic, VOICE_TABLE, state.petType, name, ok) : null);
}
function speak(text, now = false, opts = {}) {
  const ids = recordedIds(text);
  if (ids) { speechEnqueue({ kind: "audio", ids, text: cleanSpeechText(text), lang: "ja-JP", pitch: 1.5, rate: 0.95, onStart: opts.onStart }, now); return; }
  speechEnqueue({ text: cleanSpeechText(text), lang: "ja-JP", pitch: 1.5, rate: 0.95 }, now);
}
// 録音した 音声（kids-app/audio/<ID>.mp3）が あれば それ を、まだ なければ 部品 で つなぐ か、よみあげ
// id が わからない とき（undefined）も、自動 で speak と おなじ に なる
function speakId(id, text, now = false) {
  if (!id || !AUDIO_HAVE.has(id)) { speak(text, now); return; }
  speechEnqueue({ kind: "audio", ids: [id], text: cleanSpeechText(text), lang: "ja-JP", pitch: 1.5, rate: 0.95 }, now);
}

// その 場面 だけ の 録音（numcard- など）。まだ なければ、おなじ ことば の ほか の 録音 では なく 端末 の よみあげ
function speakOwn(id, text, now = false) {
  if (AUDIO_HAVE.has(id) && !audioMissing.has(id)) speechEnqueue({ kind: "audio", ids: [id], text: cleanSpeechText(text), lang: "ja-JP", pitch: 1.5, rate: 0.95 }, now);
  else speechEnqueue({ text: cleanSpeechText(text), lang: "ja-JP", pitch: 1.5, rate: 0.95 }, now);
}

// 英語 で よむ（アルファベット・えいご）。英語 の 声 が ない ばあい も、ことば は 画面 に 出る
function speakEn(text, now = false, rate = 0.8) {
  // 2026-11-22：録音 した 英語 の 声（Matilda・new-080〜161）が あれば それ を ならす。「Yes! dog!」は「Yes」＋「dog」
  const ok = (id) => id && AUDIO_HAVE.has(id) && !audioMissing.has(id);
  const whole = recordedId(text);
  const parts = String(text).split(/[!?.]+\s*/).filter((s) => s.trim()).map((s) => recordedId(s));
  const ids = ok(whole) ? [whole] : parts.length && parts.every(ok) ? parts : null;
  if (ids) { speechEnqueue({ kind: "audio", ids, text, lang: "en-US", pitch: 1.2, rate }, now); return; }
  const vs = "speechSynthesis" in window ? speechSynthesis.getVoices() : [];
  const voice = vs.find((x) => /^en[-_]US/i.test(x.lang)) || vs.find((x) => /^en/i.test(x.lang));
  speechEnqueue({ text, lang: "en-US", voice, pitch: 1.2, rate }, now);
}

/* ---------------------------------------------------------
   画面の切り替え
   --------------------------------------------------------- */
const $ = (id) => document.getElementById(id);

/* 画面 の 大きさ と むき（2026-11-09〜10 代表：スマホ も タブレット も 横画面。アプリ を ひらいたら かならず 横）
   ・横 760 × たて 390 を もと に、画面 に あわせて #app を まるごと 拡大 する
   ・たて に もって いる（画面 が たてながい）とき は、#app を 90ど まわして 横 に 出す
     → 画面 の むき を ロック して いても、スマホ を 横 に すれば 横画面 で あそべる
   ・画面 の たかさ は window.innerHeight（Safari の バー を のぞいた 見えている ぶん）に あわせる
   ・ゆび の いち を 計算 する ところ は appXY()（画面 → #app の なか）／appPos()（要素 の #app の なか の いち）を つかう */
const STAGE_W = 760, STAGE_H = 390;
let appMatrixInv = new DOMMatrix();
let uiSc = 1;
function fitTablet() {
  const w = window.innerWidth, h = window.innerHeight;
  const rot = h > w;                       // たて なら まわす
  const W = rot ? h : w, H = rot ? w : h;  // まわした あと の 横・たて
  uiSc = Math.max(0.6, Math.min(2.2, W / STAGE_W, H / STAGE_H));
  const app = $("app");
  app.style.width = `${W / uiSc}px`;
  app.style.height = `${H / uiSc}px`;
  const m = rot ? new DOMMatrix().translate(w, 0).rotate(90).scale(uiSc) : new DOMMatrix().scale(uiSc);
  app.style.transform = m.toString();
  app.classList.toggle("rot", rot);
  appMatrixInv = m.inverse();
  document.documentElement.style.setProperty("--ui", uiSc.toFixed(3));
  // 2026-11-29 代表：タブレット（4:3 など たて が ながい 画面）は 下 が あきすぎる →
  // その ぶん、さわる だけ の もの（かず・たしざん・えいご・よもう・あいぼう えらび）を 大きく する（style.css の html.tall）
  const tall = Math.min(1.4, Math.max(1, H / uiSc / 430));
  document.documentElement.style.setProperty("--tall", tall.toFixed(3));
  document.documentElement.classList.toggle("tall", tall > 1.05);   // #app の class は テーマ で おきかわる ので html に
}
fitTablet();
window.addEventListener("resize", fitTablet);
window.addEventListener("orientationchange", () => setTimeout(fitTablet, 200));
if (window.visualViewport) window.visualViewport.addEventListener("resize", fitTablet);
if (window.ResizeObserver) new ResizeObserver(() => fitTablet()).observe(document.documentElement);   // どんな ばあい でも 画面 の 大きさ が かわったら あわせる
const uiScale = () => uiSc;

/* 文字 を 入れる とき（2026-11-26 代表：たて で ロック して いる と、キーボード が たて に 出て 変 な 画面 に なった）
   ・画面 を まわして いる（#app.rot）とき に 文字 の 欄 を おしたら、その 欄 では なく
     まわさない 入力 シート（#type-sheet）を 出す。キーボード と おなじ むき で 入れられる
   ・「決定」で もと の 欄 に うつして input／change を 知らせる。data-type-submit が あれば その ボタン を おす
   ・横 で もって いる とき は ふつう に その 欄 で 入れる */
let typeTarget = null;
function openTypeSheet(el) {
  typeTarget = el;
  const box = $("type-input");
  ["type", "inputmode", "autocomplete", "maxlength", "placeholder"].forEach((a) => {
    const v = el.getAttribute(a);
    if (v == null) box.removeAttribute(a); else box.setAttribute(a, v);
  });
  box.value = el.value;
  $("type-label").textContent = el.dataset.typeLabel || el.placeholder || "";
  $("type-note").textContent = el.dataset.typeNote || "";
  $("type-ok").textContent = el.dataset.typeOk || "決定";
  $("type-sheet").classList.remove("hidden");
  box.focus();   // おした ながれ の 中 で すぐ うつす（iPhone は そう しないと キーボード が 出ない）
}
function closeTypeSheet(ok) {
  const el = typeTarget;
  typeTarget = null;
  $("type-input").blur();
  $("type-sheet").classList.add("hidden");
  if (!ok || !el) return;
  el.value = $("type-input").value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  if (el.dataset.typeSubmit && $(el.dataset.typeSubmit)) $(el.dataset.typeSubmit).click();
}
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (!$("app").classList.contains("rot") || typeTarget) return;
  if (!(el instanceof HTMLInputElement) || !$("app").contains(el)) return;
  if (["checkbox", "radio", "file", "button", "submit", "range"].includes(el.type)) return;
  el.blur();
  openTypeSheet(el);
});
$("type-form").addEventListener("submit", (e) => { e.preventDefault(); closeTypeSheet(true); });
$("type-cancel").onclick = () => closeTypeSheet(false);
// 画面 の ざひょう（clientX/Y）→ #app の 中 の ざひょう（まわして いても OK）
function appXY(x, y) { const p = appMatrixInv.transformPoint(new DOMPoint(x, y)); return [p.x, p.y]; }
// 要素 の 左上 が #app の 中 の どこ か
function appPos(el) { let x = 0, y = 0; for (let n = el; n && n.id !== "app"; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [x, y]; }
// 要素 の まんなか が #app の 中 の どこ か
function appCenter(el) { const [x, y] = appPos(el); return [x + el.offsetWidth / 2, y + el.offsetHeight / 2]; }
// 画面 の ざひょう → SVG の なか の ざひょう（viewBox）。
// iPhone の Safari の getScreenCTM は、#app を まわしたり 拡大 した ぶん を 正しく 入れない ことが ある（2026-11-11 字 や おえかき が かけなく なった）
// → appXY と おなじ 計算（#app の まわし・拡大 を もどす）で、じぶん で もとめる
function svgXY(svg, x, y) {
  const [px, py] = appXY(x, y);
  const r = svg.getBoundingClientRect();
  const c = [appXY(r.left, r.top), appXY(r.right, r.top), appXY(r.left, r.bottom), appXY(r.right, r.bottom)];
  const L = Math.min(...c.map((q) => q[0])), T = Math.min(...c.map((q) => q[1]));
  const W = Math.max(...c.map((q) => q[0])) - L, H = Math.max(...c.map((q) => q[1])) - T;
  const vb = svg.viewBox.baseVal;
  if (!vb || !vb.width) return new DOMPoint(px - L, py - T);
  // preserveAspectRatio の きほん（xMidYMid meet）：はみださない 大きさ で まんなか に おく
  const k = Math.min(W / vb.width, H / vb.height);
  const ox = L + (W - vb.width * k) / 2, oy = T + (H - vb.height * k) / 2;
  return new DOMPoint(vb.x + (px - ox) / k, vb.y + (py - oy) / k);
}

// あいぼうの種類に合わせて、背景などの世界観を切り替える
function applyTheme() {
  $("app").className = state.petType ? `theme-${state.petType}` : "theme-select";
}

function showScreen(name) {
  // 画面 が かわったら、まえ の 画面 の 声 は とちゅう で やめる（2026-11-11 代表：画面 と 声 が ずれる）
  const cur = document.querySelector(".screen.active");
  if (cur && cur.id !== `screen-${name}`) { speechStop(); if (typeof Sfx !== "undefined") { Sfx.stopShower(); Sfx.stopDance(); } }   // シャワー・ダンス も とめる
  applyTheme();
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(`screen-${name}`).classList.add("active");
  document.body.dataset.screen = name;   // ホーム の 景色 は これ で きりかえる（:has を つかわない＝ふるい Android でも 出る）
  screenBgm(name);
  if (name === "home") setTimeout(bgCreature, 300);
  if (name === "select" && window.swReloadOnSelect) window.swReloadOnSelect();   // 新しい 版 が とどいて いたら ここ で よみなおす
}

/* ホーム の 生きもの（2026-12-12 代表：あいぼう の うしろ に かくれて 見えない・あいぼう の うえ に のる と かわいい）
   ・こぐまん＝ちょうちょ：ひらひら とんで、ときどき あいぼう の あたま に とまる
   ・しょべるん＝ことり：地面 で ちょんちょん → とんで あたま に のる → また 地面 へ
   ・キャロ＝てんとうむし：地面 を あるく → ぶーん と とんで あたま に のる → あたま の うえ を すこし あるく
   ・あいぼう を さわると あたま から にげる。夜 は 出さない（style.css）。うごき を へらす 設定 では 地面 で じっと */
let bgRun = 0, bgPerched = false;
function bgCreature() {
  const el = document.querySelector("#screen-home .bg-fly");
  const area = $("pet-area");
  if (!el || !area || !state.petType) return;
  const run = ++bgRun;
  el.getAnimations().forEach((a) => a.cancel());
  el.classList.remove("on", "rest", "flying");
  bgPerched = false;
  const kind = state.petType;
  const alive = () => run === bgRun && $("screen-home").classList.contains("active") && state.petType === kind;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const W = area.offsetWidth, H = area.offsetHeight, w = el.offsetWidth, h = el.offsetHeight;
  if (!W || !H) return;
  const groundY = H - h - 10;
  // あいぼう の あたま（拡大 を もどして pet-area の 中 の いち に する）
  const head = () => {
    const pic = petEl.querySelector(".pet-base") || petEl.firstElementChild || petEl;   // 絵 そのもの（まわり の とうめい な わく では なく）
    const r = pic.getBoundingClientRect(), ar = area.getBoundingClientRect(), k = uiScale() || 1;
    const x = (r.left - ar.left) / k, y = (r.top - ar.top) / k, pw = r.width / k, ph = r.height / k;
    return { x: x + pw / 2 - w / 2 + rnd(-pw * .12, pw * .12), y: y + ph * .05 - h + 6, left: x, right: x + pw };
  };
  const T = (x, y, f = 1, r = 0) => `translate(${x}px, ${y}px) scaleX(${f}) rotate(${r}deg)`;
  let X = 0, Y = groundY, F = 1;   // F：1＝左むき の 絵 の まま、-1＝右むき（ちょうちょ は どちら でも）
  const go = (frames, ms, easing = "ease-in-out") =>
    el.animate(frames, { duration: ms, easing, fill: "forwards" }).finished.catch(() => {});
  const face = (nx) => { if (Math.abs(nx - X) > 2) F = nx > X ? -1 : 1; };
  // ふわっと とぶ（ちょうちょ は ゆらゆら、ほか は 弧 を えがく）
  const fly = async (nx, ny, ms) => {
    face(nx); el.classList.add("flying"); el.classList.remove("rest");
    const midY = Math.min(Y, ny) - rnd(30, 60);
    if (kind === "animal") {
      const steps = 4, fr = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, x = X + (nx - X) * t, y = Y + (ny - Y) * t + (i && i < steps ? rnd(-18, 18) : 0);
        fr.push({ transform: T(x, y, F, i % 2 ? 8 : -6) });
      }
      await go(fr, ms, "ease-in-out");
    } else {
      await go([{ transform: T(X, Y, F) }, { transform: T((X + nx) / 2, midY, F, -10), offset: .5 }, { transform: T(nx, ny, F) }], ms, "ease-in-out");
    }
    X = nx; Y = ny; el.classList.remove("flying");
  };
  const hop = async (nx) => { face(nx); await go([{ transform: T(X, Y, F) }, { transform: T((X + nx) / 2, Y - 12, F), offset: .5 }, { transform: T(nx, Y, F) }], 260, "ease-out"); X = nx; };
  const walk = async (nx) => { face(nx); const d = Math.abs(nx - X); await go([{ transform: T(X, Y, F, -3) }, { transform: T((X + nx) / 2, Y, F, 3) }, { transform: T(nx, Y, F, 0) }], Math.max(600, d * 30), "linear"); X = nx; };
  const peck = async () => { await go([{ transform: T(X, Y, F) }, { transform: T(X, Y + 3, F, F * -28) }, { transform: T(X, Y, F) }], 320); };
  const look = async () => { F = -F; await go([{ transform: T(X, Y, F) }], 1, "linear"); await wait(rnd(500, 1100)); };
  const groundX = () => { const hd = head(); return Math.random() < .5 ? rnd(8, Math.max(10, hd.left - w - 6)) : rnd(Math.min(W - w - 10, hd.right + 6), W - w - 8); };

  (async () => {
    // さいしょ の いち
    if (kind === "animal") { X = rnd(10, W * .25); Y = rnd(20, H * .35); } else { X = groundX(); Y = groundY; }
    await go([{ transform: T(X, Y, F) }], 1, "linear");
    el.classList.add("on");
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0;
    while (alive()) {
      if (document.body.dataset.sky === "night") { await wait(5000); continue; }
      n++;
      const perch = n % 2 === 1;   // 2かい に 1かい あたま に のる（さいしょ の 1かいめ から）
      if (kind === "animal") {
        for (let i = 0; i < 3 && alive(); i++) { await fly(rnd(8, W - w - 8), rnd(10, H * .45), rnd(1800, 2600)); if (Math.random() < .4) { el.classList.add("rest"); await wait(rnd(800, 1600)); } }
      } else if (kind === "car") {
        for (let i = 0; i < 3 && alive(); i++) {
          const to = groundX(), dir = Math.sign(to - X) || 1;
          for (let j = 0; j < 4 && Math.abs(to - X) > 10 && alive(); j++) await hop(X + dir * Math.min(16, Math.abs(to - X)));
          await peck(); await wait(rnd(200, 500)); await peck(); await wait(rnd(500, 1200));
          if (Math.random() < .5) await look();
        }
      } else {
        for (let i = 0; i < 2 && alive(); i++) { await walk(groundX()); await wait(rnd(400, 900)); await look(); if (perch) break; await look(); }
      }
      if (!alive()) break;
      if (perch) {
        let hd = head();
        await fly(hd.x, hd.y, kind === "animal" ? 2200 : 1300);
        bgPerched = true; el.classList.add("rest");
        const until = Date.now() + rnd(5000, 8000);
        while (alive() && bgPerched && Date.now() < until) {
          await wait(rnd(900, 1600));
          if (!alive() || !bgPerched) break;
          hd = head();
          if (kind === "car") { if (Math.random() < .5) await look(); else await peck(); }
          else if (kind === "veggie") { const nx = Math.max(hd.left + 10, Math.min(hd.right - w - 10, X + rnd(-14, 14))); await walk(nx); }
          if (Math.abs(hd.y - Y) > 3) { await go([{ transform: T(X, Y, F) }, { transform: T(X, hd.y, F) }], 200); Y = hd.y; }   // あいぼう が うごいたら ついて いく
        }
        bgPerched = false;
        if (!alive()) break;
        await fly(kind === "animal" ? rnd(8, W - w - 8) : groundX(), kind === "animal" ? rnd(10, H * .4) : groundY, kind === "animal" ? 2200 : 1300);
      }
    }
  })();
}
// あいぼう を さわったら、あたま に いる 生きもの は とんで にげる
document.addEventListener("pointerdown", (e) => { if (bgPerched && e.target.closest && e.target.closest("#pet")) bgPerched = false; }, true);   // あたま から とんで にげる
// 画面 ごと の おんがく（2026-11-29 代表：あいぼう を えらぶ・ホーム・なにを する？ → ぜんぶ の 画面 で）。
// ふだん は オルゴール（home）。めいろ・みちつなぎ だけ「walk」。おなじ おんがく の 画面 どうし で うごく とき は とぎれず に つづく
function screenBgm(name) {
  if (typeof Sfx === "undefined") return;
  const walk = name === "game" && typeof game !== "undefined" && game && (game.type === "maze" || game.type === "road");
  Sfx.bgm(walk ? "walk" : "home");
}

/* ---------------------------------------------------------
   お知らせ（モーダル）
   --------------------------------------------------------- */
function showModal(artHTML, text, buttonText, onClose, button2Text, onClose2) {
  $("modal-art").innerHTML = artHTML;
  $("modal-text").innerHTML = text;
  $("modal-btn").textContent = buttonText;
  $("modal").querySelector(".modal-card").classList.remove("has-words");
  $("modal").classList.remove("hidden");
  $("modal-btn").onclick = () => {
    $("modal").classList.add("hidden");
    if (onClose) onClose();
  };
  // 2つめの ボタン（「ホームに もどる」など）
  $("modal-btn2").classList.toggle("hidden", !button2Text);
  $("modal-btn2").textContent = button2Text || "";
  $("modal-btn2").onclick = () => {
    $("modal").classList.add("hidden");
    if (onClose2) onClose2();
  };
}

/* ---------------------------------------------------------
   あいぼう選択画面
   --------------------------------------------------------- */
// 絵 は いま の レベル（2026-11-21 代表。まだ えらんだ こと が ない あいぼう は レベル1）
function renderSelect() {
  const list = $("select-list");
  list.innerHTML = "";
  Object.entries(PET_TYPES).forEach(([type, t]) => {
    const done = state.graduated.filter((g) => g === type).length;
    const nowStage = type === state.petType ? state.stage : (state.pets[type] ? state.pets[type].stage : 0);
    const badge = [
      nowStage ? `いま レベル${nowStage}` : "",
      done ? `ずかん ${done}` : "",
    ].filter(Boolean).join("<br>");
    const btn = document.createElement("button");
    const locked = petLocked(type);
    btn.className = "select-card" + (type === state.petType ? " current" : "") + (locked ? " plan-locked" : "");
    btn.dataset.type = type;
    btn.innerHTML = `
      <div class="pet-thumb">${makePetSVG(type, nowStage || 1, true)}</div>
      <div>
        <div class="name">${t.name}</div>
        <div class="desc">${t.desc}（${t.kind}）</div>
      </div>
      ${badge ? `<span class="done-badge">${badge}</span>` : ""}${locked ? lockIcon() : ""}`;
    btn.onclick = () => {
      if (locked) { childLock("pet"); return; }
      const same = type === state.petType;
      const returning = choosePet(type);
      goHome();
      const who = callName();
      // ひらいて すぐ（この画面 が さいしょ）なら じかん の あいさつ
      const h = new Date().getHours();
      const greet = h < 10 ? "おはよう" : h < 17 ? "こんにちは" : "こんばんは";
      const first = justOpened; justOpened = false;
      // じかん の あいさつ は 録音 が ある とき だけ（ない と 機械 の 声 に なる ので、録音 ずみ の「おかえり」に する）
      const timed = `${greet}！ きょうも あそぼ`;
      const hello = first && returning && (who || recordedId(timed)) ? `${who ? who + "、" : ""}${timed}`
        : same || returning ? `${who ? who + "、" : ""}おかえり！ ${t.name} だよ`
        : `${who ? who + "、" : ""}よろしくね！ ぼく ${t.name}`;   // 2026-11-26：なまえ を さき に（録音 の 部品 で つながる）
      setTimeout(() => { sayPet($("bubble"), hello, true); petMotion("jump"); }, 300);   // あえて うれしい → ジャンプ
      inviteCourse();   // 2026-12-11：あいさつ の あと「きょうの おけいこ いこう！」
    };
    list.appendChild(btn);
  });
  // いまのあいぼうがいるときは「もどる」を出す
  $("btn-select-back").classList.toggle("hidden", !state.petType);
  renderKidPicker();
  showScreen("select");
}
let justOpened = true;   // ひらいた あと まだ あいぼう を えらんで いない

// 「だれが あそぶ？」（きょうだい を 足した とき だけ。じぶん の あいぼう の かお ＋ なまえ で えらぶ）
function renderKidPicker() {
  const box = $("kid-picker");
  const on = hasSiblings();
  $("screen-select").classList.toggle("has-kids", on);
  box.classList.toggle("hidden", !on);
  box.innerHTML = "";
  if (!on) { $("screen-select").classList.remove("who-only"); return; }   // ひとり に もどったら あいぼう を えらぶ 画面 に
  const lab = document.createElement("span");
  lab.className = "kid-picker-label";
  lab.textContent = "だれが あそぶ？";
  box.appendChild(lab);
  family.kids.forEach((k, i) => {
    const s = peekKid(k.id);
    const b = document.createElement("button");
    const locked = i >= Plan.limits().kids;
    b.className = "kid-chip" + (k.id === family.cur ? " current" : "") + (locked ? " plan-locked" : "");
    b.innerHTML = `<span class="kid-face">${s.petType ? makePetSVG(s.petType, s.stage, true) : "<span class=\"kid-face-empty\">？</span>"}</span><span class="kid-name">${kidLabel(s, i)}</span>`;
    b.onclick = () => {
      if (locked) { childLock("kid"); return; }
      const whoOnly = $("screen-select").classList.contains("who-only");
      if (k.id === family.cur && !whoOnly) return;
      switchKid(k.id);
      justOpened = true;
      $("screen-select").classList.remove("who-only");
      const who = callName();
      if (who && !needDayWelcome()) speak(`${who}の ばん だね`, true);
      afterKid();
    };
    box.appendChild(b);
  });
}
// ホーム の ひだりうえ：いま あそんで いる 子（きょうだい が いる とき だけ）。おすと「だれが あそぶ？」へ
function renderKidBadge() {
  const b = $("btn-kid");
  if (!b) return;
  b.classList.toggle("hidden", !hasSiblings());
  if (!hasSiblings()) return;
  const i = family.kids.findIndex((k) => k.id === family.cur);
  b.textContent = kidLabel(state, i);
}

/* ---------------------------------------------------------
   3. ホーム画面
   --------------------------------------------------------- */
const petEl = $("pet");

// あいぼう の 絵 を おく。おなじ 絵 の とき は おきなおさない（2026-11-20 代表：おやつ を あげた とき 一瞬 きえた・顔 だけ のこった）
function setPetArt(type, stage) {
  const key = `${type}-${stage}`;
  if (petEl.dataset.key === key && petEl.firstElementChild) return;
  petEl.dataset.key = key;
  petEl.innerHTML = makePetSVG(type, stage);
  preloadPetFaces(type, stage);
}

function renderHome() {
  setPetArt(state.petType, state.stage);
  if (face) applyFace();   // face は var（よみこみ の とちゅう でも エラー に ならない）
  $("stage-label").textContent = state.stage;
  const ratio = Math.min(1, state.points / needPoints(state.stage));
  $("gauge-fill").style.width = `${ratio * 100}%`;

  const fi = $("icon-food");   // おやつ の 絵 は あいぼう の しゅるい ごと
  if (fi.dataset.type !== state.petType) { fi.dataset.type = state.petType || ""; fi.innerHTML = makeFoodSVG(); }
  $("count-water").textContent = state.water;
  $("count-food").textContent = state.food;
  document.querySelector('[data-item="water"]').classList.toggle("empty", state.water <= 0 || fullToday() || snackStopToday());
  document.querySelector('[data-item="food"]').classList.toggle("empty", state.food <= 0 || fullToday() || snackStopToday());
  const sp = document.querySelector('[data-item="special"]');
  sp.classList.toggle("hidden", !(state.special > 0));
  sp.classList.toggle("empty", fullToday() || snackStopToday());
  $("count-special").textContent = state.special || 0;
  $("gauge-fill").parentElement.classList.toggle("full-today", fullToday());

  renderSoundBtns();
  // よみこみ の とちゅう（STUDY が まだ ない）なら すこし あと で かく
  try { renderCourseDoor(); } catch (e) { setTimeout(renderCourseDoor, 0); }

  // まだえさをあげたことがなく、手持ちがあればヒントを出す
  const hasItem = state.water > 0 || state.food > 0 || state.special > 0;
  $("drag-hint").classList.toggle("hidden", state.learnedDrag || !hasItem);
}

/* ---------------------------------------------------------
   おけいこ の とびら（2026-12-11 代表：おけいこ を 先 に やりたく なる ように）
   ・きょう の あそび を アイコン の マス で ならべ、いま の マス に あいぼう が 立つ。さいご に たからばこ
   ・おわった マス に はなまる。ぜんぶ おわったら たからばこ が あいて「また あした」
   ・字 が よめなくても「あと いくつ」が わかる ように、字 は 小さい 見出し だけ
   --------------------------------------------------------- */
const CHEST_SVG = (open) => `<svg class="door-chest${open ? " open" : ""}" viewBox="0 0 64 56" aria-hidden="true">
  ${open ? `<path d="M10 22 L54 22 L50 4 Q32 -2 14 4z" fill="#E09A45"/><circle cx="32" cy="22" r="9" fill="#FFE066" opacity=".9"/>`
         : `<path d="M6 26q0-20 26-20t26 20z" fill="#E09A45"/>`}
  <rect x="6" y="24" width="52" height="28" rx="4" fill="#C9792E"/><rect x="6" y="22" width="52" height="6" fill="#8A4E1C"/>
  <rect x="27" y="20" width="10" height="14" rx="2" fill="#FFD84D"/><circle cx="32" cy="27" r="2" fill="#8A4E1C"/></svg>`;
function renderCourseDoor() {
  const road = $("door-road");
  if (!road || !state.petType) return;
  const c = ensureCourse();
  const now = c.steps.find((x) => x.done < x.count);
  const allDone = !now;
  // 2026-12-12：6こ いじょう だと マス が 小さく なりすぎる → いま の まわり の 3こ だけ 見せて、ほか は「…」
  const n = c.steps.length, VIEW = n <= 4 ? n : 3;
  const ci = now ? c.steps.indexOf(now) : n - 1;
  const st = n <= VIEW ? 0 : Math.max(0, Math.min(ci - 1, n - VIEW));
  const en = Math.min(n, st + VIEW);
  const more = '<span class="door-more" aria-hidden="true"><i></i><i></i><i></i></span>';
  road.innerHTML = (st > 0 ? more : "") + c.steps.slice(st, en).map((x) => {
    const done = x.done >= x.count;
    const cur = x === now;
    return `<span class="door-stone${done ? " done" : ""}${cur ? " now" : ""}" title="${STUDY[x.type].name}">
      ${cur ? `<span class="door-me">${makePetSVG(state.petType, state.stage, true)}</span>` : ""}
      ${studyIconHTML(x.type, "door-icon")}</span>`;
  }).join("") + (en < n ? more : "") + CHEST_SVG(allDone);
  $("btn-course").classList.toggle("done", allDone);
  $("door-title-text").textContent = allDone ? "ぜんぶ できた！" : "きょうの おけいこ";
  $("door-go-text").textContent = allDone ? "また あした" : c.steps.some((x) => x.done > 0) ? "つづき" : "はじめる";
}
// ホーム に きた とき、おけいこ が のこって いれば あいぼう が さそう ＋ とびら が ぷるん（声 は 録音 が ある とき だけ）
function inviteCourse(delay = 2600) {
  if (!courseStep()) return;
  setTimeout(() => {
    if (!$("screen-home").classList.contains("active")) return;
    sayPet($("bubble"), "きょうの おけいこ いこう！", true);
    const d = $("btn-course");
    d.classList.remove("wiggle"); void d.offsetWidth; d.classList.add("wiggle");
  }, delay);
}

/* ---------------------------------------------------------
   おけいこ の みち（2026-12-12 代表：画面 を ふやして、やったら あいぼう が みち を すすむ。
   さいご まで できたら たからばこ が ひらいて きらきら おやつ。ゴール が わかりやすく、とくべつ に もらえた 感 を）
   ・ホーム の とびら → この 画面 → 「はじめる」で あそび へ。1つ おわる ごと に ここ に もどって あいぼう が つぎ の マス へ
   ・マス が おおい ときは 2〜4だん の じぐざぐ（マス は 小さく しすぎない）
   --------------------------------------------------------- */
let courseAnim = 0;
function grantSpecial() {
  // その日 1かい だけ（おけいこ ぜんぶ の ごほうび）。1日 の おやつ の 回数 にも 1 と かぞえる
  ensureDaily();
  if (state.daily.rewards < DAILY_REWARD_LIMIT) state.daily.rewards += 1;
  state.special = (state.special || 0) + 1;
  saveState();
}
function coursePoints(n, W, H) {
  const per = n <= 6 ? n : n <= 12 ? Math.ceil(n / 2) : Math.ceil(n / Math.ceil(n / 6));
  const rows = Math.ceil(n / per);
  const size = rows === 1 ? 74 : rows === 2 ? 62 : rows === 3 ? 50 : 42;
  // うえ は あいぼう の ぶん・した は なまえ の ぶん あける。たて が ながい 画面 では まんなか に よせる
  const padX = size * 0.8, upper = size * 1.45, lower = size * 0.85, band = Math.max(0, H - upper - lower);
  const gapY = rows > 1 ? Math.min(band / (rows - 1), size * 2.6) : 0;
  const top = upper + (band - gapY * (rows - 1)) / 2;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / per), k = i % per;
    const cols = Math.min(per, n - r * per);
    const span = per > 1 ? (W - padX * 2) / (per - 1) : 0;
    let x = per > 1 ? padX + k * span : W / 2;
    if (r % 2) x = W - x;                      // じぐざぐ：2だんめ は みぎ から ひだり
    if (cols < per && r === rows - 1 && rows === 1) x = padX + k * ((W - padX * 2) / Math.max(1, cols - 1));
    const wave = rows === 1 ? (k % 2 ? -16 : 10) : 0;
    pts.push({ x, y: top + r * gapY + wave });
  }
  return { pts, size };
}
function renderCourseMap(opt = {}) {
  const map = $("course-map");
  const c = ensureCourse();
  const W = map.offsetWidth || 700, H = map.offsetHeight || 240;
  const n = c.steps.length + 1;   // さいご は たからばこ
  const { pts, size } = coursePoints(n, W, H);
  const now = c.steps.find((x) => x.done < x.count);
  // あるく まえ は、おわった マス に あいぼう を 立たせて おく
  const petIdx = opt.from != null ? opt.from : now ? c.steps.indexOf(now) : n - 1;
  const d = pts.map((p, i) => {
    if (!i) return `M${p.x} ${p.y}`;
    const q = pts[i - 1];
    if (Math.abs(q.y - p.y) > size) {   // だん を かえる ところ は まるく まがる
      const side = p.x > W / 2 ? W - size * 0.2 : size * 0.2;
      return `C${side} ${q.y} ${side} ${p.y} ${p.x} ${p.y}`;
    }
    return `Q${(q.x + p.x) / 2} ${(q.y + p.y) / 2 + (i % 2 ? 14 : -14)} ${p.x} ${p.y}`;
  }).join(" ");
  let html = `<svg class="course-road" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
    <path d="${d}" fill="none" stroke="#E9CF9C" stroke-width="${size * 0.42}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="9 9" stroke-linecap="round" opacity=".9"/></svg>`;
  c.steps.forEach((x, i) => {
    const done = x.done >= x.count && !(opt.from === i && opt.popDone);
    const cur = x === now && opt.from == null;
    const p = pts[i];
    const prog = !done && x.count > 1 && x.done > 0 ? `<span class="cs-prog">${x.done}/${x.count}</span>` : "";
    html += `<div class="cs-stone${done ? " done" : ""}${cur ? " now" : ""}${!done && !cur && opt.from !== i ? " later" : ""}" data-i="${i}"
      style="left:${p.x}px;top:${p.y}px;--s:${size}px">${studyIconHTML(x.type, "cs-icon")}${prog}
      <span class="cs-name">${STUDY[x.type].name}${x.fun ? "（おたのしみ）" : ""}</span></div>`;
  });
  const cp = pts[n - 1];
  html += `<div class="cs-chest${now ? "" : " open"}" style="left:${cp.x}px;top:${cp.y}px;--s:${size}px">${CHEST_SVG(!now && !opt.finish)}</div>`;
  const pp = pts[petIdx];
  // 2026-12-12 代表：足 を つけた が「足 が ない レベル に むり に つけなくて いい・気持ち悪い」→ 足 は つけず、からだ を ゆらゆら させて とことこ
  html += `<div class="cs-pet" style="left:${pp.x}px;top:${pp.y}px;--s:${size}px">
    <div class="cs-body">${makePetSVG(state.petType, state.stage, true)}</div></div>`;
  map.innerHTML = html;
  map.classList.toggle("dense", size < 55);   // マス が 小さい とき は なまえ を 出さない
  setCourseGround(map, pts, size);
  return { pts, size };
}
// 2026-12-12 代表：みち が 地面 から ういて 見える → 絵 の 地平線（そら と 地面 の さかい）を いちばん うえ の みち より うえ に 合わせる
const SCENE_HORIZON = { animal: 0.72, car: 0.635, veggie: 0.625 };   // 絵（1536×1024）の たて の どこ が 地平線 か
function setCourseGround(map, pts, size) {
  const app = $("app");
  const W = app.offsetWidth, H = app.offsetHeight;
  if (!W || !H || !pts.length) return;
  const hz = SCENE_HORIZON[state.petType] || 0.65;
  const top = appPos(map)[1] + Math.min(...pts.map((p) => p.y));
  const want = Math.max(H * 0.12, top - size * 0.6);             // 地平線 を おきたい たかさ
  const cover = Math.max(W / 1536, H / 1024);
  const s = Math.min(cover * 3, Math.max(cover, (H - want) / (1024 * (1 - hz))));
  const iw = 1536 * s, ih = 1024 * s;
  const y = Math.min(0, Math.max(H - ih, want - hz * ih));
  app.style.setProperty("--cg-size", `${iw}px ${ih}px`);
  app.style.setProperty("--cg-pos", `${(W - iw) / 2}px ${y}px`);
}
function setCourseGo() {
  const c = ensureCourse();
  const now = courseStep();
  $("course-go-text").textContent = !now ? "ホーム に もどる" : c.steps.some((x) => x.done > 0) ? `つぎ：${STUDY[now.type].name}` : "はじめる";
  $("course-go").classList.toggle("done", !now);
}
function courseSay(text, ms = 2600) {
  const b = $("course-say");
  b.innerHTML = text;
  b.classList.remove("hidden");
  clearTimeout(b._t);
  b._t = setTimeout(() => b.classList.add("hidden"), ms);
  speak(text.replace(/<[^>]+>/g, " "), true);   // 録音 が ある とき だけ 声 が 出る
}
// opt.from：いま おわった マス（そこ から あるく）／opt.snack：もらった おやつ／opt.finish：ぜんぶ おわった
function openCourse(opt = {}) {
  const run = ++courseAnim;
  $("course-prize").classList.add("hidden");
  $("course-say").classList.add("hidden");
  showScreen("course");
  const c = ensureCourse();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (opt.from == null || opt.from < 0) {
    renderCourseMap();
    setCourseGo();
    const now = courseStep();
    if (now) setTimeout(() => run === courseAnim && courseSay(c.steps.some((x) => x.done > 0) ? `つぎは ${STUDY[now.type].name}！` : "たからばこ まで いこう！"), 500);
    return;
  }
  // おわった マス：はなまる が ぽん → おやつ → あいぼう が つぎ へ あるく
  const { pts, size } = renderCourseMap({ from: opt.from, popDone: true, finish: opt.finish });
  setCourseGo();
  $("course-go").classList.add("wait");
  const stoneEl = document.querySelector(`.cs-stone[data-i="${opt.from}"]`);
  const petEl2 = document.querySelector(".cs-pet");
  const later = (ms, f) => setTimeout(() => run === courseAnim && f(), reduce ? Math.min(ms, 300) : ms);
  later(350, () => { stoneEl.classList.remove("later"); stoneEl.classList.add("done", "pop"); if (typeof Sfx !== "undefined") Sfx.decide(); });
  // おやつ は ふきだし の 中 に 大きく（2026-12-12 代表：マス の うえ に 出す と うえ の ふきだし と かさなって 見えなかった）
  if (opt.snack) later(700, () => {
    courseSay(`<span class="say-snack">${snackArt(opt.snack)}</span><span>${STUDY[ensureCourse().steps[opt.from].type].name} おわり！<br>おやつ（${snackName(opt.snack)}）を もらったよ</span>`, 3200);
  });
  const toIdx = opt.finish ? pts.length - 1 : opt.from + 1;
  later(opt.snack ? 2300 : 1100, () => {
    const a = pts[opt.from];
    // たからばこ の とき は はこ の ひだり どなり で とまる（はこ が ひらく ところ が 見える ように）
    const b = opt.finish ? { x: pts[toIdx].x - size * 1.2, y: pts[toIdx].y + size * 0.1 } : pts[toIdx];
    const dx = a.x - b.x, dy = a.y - b.y;
    petEl2.style.left = `${b.x}px`; petEl2.style.top = `${b.y}px`;
    // とことこ：からだ を みぎ・ひだり に ゆらして ちいさく はずむ。いどう は 一定 の はやさ（はじめ と おわり だけ ゆっくり）
    const dist = Math.hypot(dx, dy);
    petEl2.style.setProperty("--lean", `${dx < 0 ? 4 : dx > 0 ? -4 : 0}deg`);
    petEl2.classList.add("walking");
    const walk = petEl2.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
      { duration: reduce ? 1 : Math.max(1100, dist / 95 * 1000), easing: "cubic-bezier(.35, .1, .65, .9)" });
    walk.finished.then(() => {
      petEl2.classList.remove("walking");
      if (run !== courseAnim) return;
      if (opt.finish) openChest();
      else {
        $("course-go").classList.remove("wait");
        setCourseGo();
        const now = courseStep();
        if (now) { renderCourseMap(); courseSay(`つぎは ${STUDY[now.type].name}！`); }
      }
    });
  });
}
// たからばこ が ゆれて → ぱかっ → ひかり の 中 から きらきら ドーナツ
function openChest() {
  const run = courseAnim;
  const chest = document.querySelector(".cs-chest");
  courseSay("たからばこ に ついた！");
  chest.classList.add("shake");
  setTimeout(() => {
    if (run !== courseAnim) return;
    chest.classList.remove("shake");
    chest.classList.add("open", "burst");
    chest.innerHTML = `<span class="cs-rays"></span>${CHEST_SVG(true)}<span class="cs-rise">${makeSpecialSVG()}</span>`;
    for (let i = 0; i < 10; i++) {
      const t = document.createElement("span");
      t.className = "cs-twinkle";
      const ang = (i / 10) * Math.PI * 2;
      t.style.setProperty("--x", `${Math.cos(ang) * 90}px`);
      t.style.setProperty("--y", `${Math.sin(ang) * 70 - 30}px`);
      t.style.animationDelay = `${(i % 3) * 90}ms`;
      chest.appendChild(t);
    }
  }, 1300);
  setTimeout(() => {
    if (run !== courseAnim) return;
    const who = callName();
    const g = growthToSay();   // まえ より できる よう に なった こと を かならず 1つ
    const p = $("course-prize");
    p.innerHTML = `<div class="prize-card"><div class="prize-art"><span class="cs-rays big"></span>${makeSpecialSVG()}</div>
      <div class="prize-text">きょうの おけいこ ぜんぶ できた！<br><b>とくべつ な おやつ</b><br>${who ? who + "、" : ""}きらきら ドーナツ を もらったよ！</div>
      <span class="growth-line">${g}</span>
      <button id="prize-ok" class="prize-ok">あいぼう に あげる</button></div>`;
    p.classList.remove("hidden");
    $("prize-ok").onclick = () => { $("course-go").classList.remove("wait"); goHome(); };
    setTimeout(() => speak(g), 400);
  }, 3300);
}
// 画面 の 大きさ が かわったら（タブレット・むき）かきなおす。あるいて いる とちゅう は かきなおさない
if (window.ResizeObserver) new ResizeObserver(() => {
  if (!$("screen-course").classList.contains("active") || $("course-go").classList.contains("wait")) return;
  renderCourseMap();
}).observe($("course-map"));
$("btn-course-back").onclick = () => { courseAnim++; goHome(); };
// 2026-12-12 代表：あいぼう が あるいて いった 先 の マス（と あいぼう）を おしても はじめられる
$("course-map").addEventListener("click", (e) => {
  if ($("course-go").classList.contains("wait")) return;
  const hit = e.target.closest(".cs-stone.now, .cs-pet");
  if (hit) { $("course-go").click(); return; }   // ボタン の おと は ボタン の ほう で なる
  // ほか の マス：いま の マス を ぷるん と して おしえる
  if (e.target.closest(".cs-stone:not(.done)")) {
    const now = document.querySelector(".cs-stone.now");
    if (now) { now.classList.remove("nudge"); void now.offsetWidth; now.classList.add("nudge"); setTimeout(() => now.classList.remove("nudge"), 650); }
    const step = courseStep();
    if (step) courseSay(`つぎは ${STUDY[step.type].name} から だよ`);
  }
});
$("course-go").onclick = () => {
  if ($("course-go").classList.contains("wait")) return;
  if (!courseStep()) { goHome(); return; }
  courseAnim++;
  startCourse();
};

function goHome() {
  $("talk-panel").classList.add("hidden");
  renderHome();
  renderKidBadge();
  showScreen("home");
  if (typeof maybeTrialEnd === "function") setTimeout(maybeTrialEnd, 1800);
}

// 動きのクラスを一時的につける（つけ直すとアニメーションが最初から再生される）
// まなぶ 画面 の 小さな あいぼう の 表情（2026-11-20 代表）
function miniFace(el, kind, ms) {
  if (!el || !el.querySelector(".pet-body")) return;
  setPetFace(el, kind);
  clearTimeout(el._faceTimer);
  if (ms) el._faceTimer = setTimeout(() => setPetFace(el, null), ms);
}
function activeMiniPet() {
  const sc = document.querySelector(".screen.active");
  return sc && sc.id !== "screen-home" ? sc.querySelector(".mini-pet") : null;
}
function miniTalk(text) {
  const el = activeMiniPet();
  if (!el || !el.querySelector(".pet-body")) return;
  const end = Date.now() + Math.min(4500, Math.max(900, String(text).length * 120));
  clearInterval(el._talkTimer);
  let open = false;
  el._talkTimer = setInterval(() => {
    if (Date.now() > end || !el.isConnected) { clearInterval(el._talkTimer); if (el.querySelector(".pet-body")?.dataset.face === "talk") setPetFace(el, null); return; }
    if (el._faceTimer && el.querySelector(".pet-body").dataset.face === "happy") return;   // わーい の あいだ は そのまま
    open = !open; setPetFace(el, open ? "talk" : null);
  }, 170);
}
setInterval(() => {
  const el = activeMiniPet();
  if (!el || !el.querySelector(".pet-body") || el.querySelector(".pet-body").dataset.face) return;
  if (Math.random() < 0.6) { setPetFace(el, "blink"); setTimeout(() => { if (el.querySelector(".pet-body")?.dataset.face === "blink") setPetFace(el, null); }, 140); }
}, 3200);

function playAnim(el, cls, ms) {
  if (el && el.classList && el.classList.contains("mini-pet") && cls === "bounce") miniFace(el, "happy", 1100);
  el.classList.remove("bounce", "pet-happy", "eating", "grow", "dance", "evolve-shake", ...PET_MOTION_CLASSES);
  void el.offsetWidth; // ブラウザに一度描き直させる小技
  el.classList.add(cls);
  clearTimeout(el._animTimer);
  el._animTimer = setTimeout(() => el.classList.remove(cls), ms);
}

/* あいぼう の 表情（2026-11-20 代表：まばたき・わらう・口ぱく。いま は こぐまん だけ。絵 は face-parts.js）
   ・mood：null（ふだん）／"smile"（にっこり）／"happy"（わーい：口 も あく）
   ・しゃべって いる あいだ は 口 が ぱくぱく（にっこり の とき は わーい と ふつう を かわりばんこ）
   ・ときどき まばたき（しゃべって いない・ふだん の 顔 の とき だけ） */
var face = { mood: null, moodTimer: 0, open: false, talkTimer: 0, talkEnd: 0, blink: false };
function applyFace() {
  const kind = face.open ? (face.mood ? "happy" : "talk")
    : face.mood === "happy" ? "happy" : face.mood === "smile" ? "smile"
    : face.blink ? "blink" : null;
  setPetFace(petEl, kind);
}
function petMood(mood, ms = 1200) {
  face.mood = mood; applyFace();
  clearTimeout(face.moodTimer);
  face.moodTimer = setTimeout(() => { face.mood = null; applyFace(); }, ms);
}
function petTalk(text) {
  const ms = Math.min(4500, Math.max(900, String(text).length * 120));
  face.talkEnd = Date.now() + ms;
  clearInterval(face.talkTimer);
  face.talkTimer = setInterval(() => {
    if (Date.now() > face.talkEnd) { clearInterval(face.talkTimer); face.open = false; applyFace(); return; }
    face.open = !face.open; applyFace();
  }, 170);
}
(function blinkLoop() {
  setTimeout(() => {
    if (!face.open && !face.mood && $("screen-home").classList.contains("active")) {
      face.blink = true; applyFace();
      setTimeout(() => { face.blink = false; applyFace(); }, 140);
      if (Math.random() < 0.25) setTimeout(() => { face.blink = true; applyFace(); setTimeout(() => { face.blink = false; applyFace(); }, 120); }, 320);
    }
    blinkLoop();
  }, 2500 + Math.random() * 3500);
})();

/* あいぼう の うごき（2026-11-20 代表：A案。いま の 1まい絵 の まま うごかす）
   ・タップ：ぽよん／ジャンプ／2かい ジャンプ／くるっと／わらう を じゅんばん に（おなじ のが つづかない）
   ・なにも しない で いる と、ときどき うなずく・きょろきょろ・ちいさく ジャンプ */
const PET_MOTIONS = {
  jump:  { ms: 900,  fx: ["✨"] },
  hop2:  { ms: 1000, fx: ["note"] },
  spin:  { ms: 900,  fx: ["⭐"] },
  laugh: { ms: 1100, fx: ["note", "note"] },
  nod:   { ms: 900 },
  look:  { ms: 1500 },
};
const PET_MOTION_CLASSES = Object.keys(PET_MOTIONS).map((k) => `m-${k}`);
let lastMotion = "", lastPetActAt = Date.now();
function petMotion(name, el = petEl) {
  const m = PET_MOTIONS[name];
  if (!m) return;
  playAnim(el, `m-${name}`, m.ms);
  if (el === petEl && m.fx) {
    const { w, h } = areaCenter();
    m.fx.forEach((s, i) => setTimeout(() => spawnFx(s, w * (i % 2 ? 0.68 : 0.32), h * 0.35), 150 + i * 250));
  }
}
function tapMotion() {
  const list = ["bounce", "jump", "hop2", "spin", "laugh"].filter((k) => k !== lastMotion);
  const k = pick(list);
  lastMotion = k;
  if (k === "bounce") { playAnim(petEl, "bounce", 600); petMood("smile", 900); }
  else { petMotion(k); petMood("happy", 1100); }
}
// なにも しない で いる と ときどき うごく（ホーム が 見えて いて、ほか の うごき を して いない とき だけ）
setInterval(() => {
  if (!$("screen-home").classList.contains("active")) return;
  if (Date.now() - lastPetActAt < 9000) return;
  if (petEl.className.match(/bounce|pet-happy|eating|grow|dance|evolve|bathing|m-/)) return;
  if (Math.random() < 0.5) return;
  petMotion(pick(["nod", "look", "look", "hop2"]));
  lastPetActAt = Date.now();
}, 6000);

// ハートやきらきらを出す
function spawnFx(symbol, x, y) {
  const fx = document.createElement("div");
  fx.className = "fx";
  // 絵のマーク（UI_ICONS）が あれば それを、なければ 文字（絵文字）を出す
  if (UI_ICONS[symbol]) { fx.innerHTML = UI_ICONS[symbol]; fx.classList.add("fx-icon"); }
  else fx.textContent = symbol;
  fx.style.left = `${x}px`;
  fx.style.top = `${y}px`;
  $("effects").appendChild(fx);
  setTimeout(() => fx.remove(), 1000);
}

/* --- タップと「なでなで」の判定 ---
   指を置いて動かした距離が長ければ「なでた」、
   ほとんど動かさずに離したら「タップ」とみなします。 */
let petTouch = null;
let lastPetFxAt = 0;

petEl.addEventListener("pointerdown", (e) => {
  if (petTouch) return; // 2本目の指（手のひら等）は無視
  petTouch = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, petted: false };
  try { petEl.setPointerCapture(e.pointerId); } catch (err) {}
});

petEl.addEventListener("pointermove", (e) => {
  if (!petTouch || e.pointerId !== petTouch.id) return;
  petTouch.moved += Math.hypot(e.clientX - petTouch.x, e.clientY - petTouch.y);
  petTouch.x = e.clientX;
  petTouch.y = e.clientY;

  if (petTouch.moved > 60) {
    const bathing = Date.now() < bathUntil;
    if (!petEl.classList.contains("pet-happy")) sayPet($("bubble"), pick(bathing ? PLAY_VOICE.bath : VOICE.pet));
    playAnim(petEl, "pet-happy", 700);
    petMood("smile", 900);
    petTouch.petted = true;
    const now = Date.now();
    if (now - lastPetFxAt > (bathing ? 120 : 250)) {
      const [ax, ay] = appXY(e.clientX, e.clientY), [ox, oy] = appPos($("pet-area"));
      spawnFx(bathing ? "bubble" : "💗", ax - ox, ay - oy - 20);
      lastPetFxAt = now;
    }
  }
});

function endPetTouch(e) {
  if (!petTouch || e.pointerId !== petTouch.id) return;
  lastPetActAt = Date.now();
  if (!petTouch.petted && petTouch.moved < 20) {
    tapMotion();
    const n = callName();
    sayPet($("bubble"), n && Math.random() < 0.35 ? pick([`${n}！ あそぼ`, `${n}、だいすき！`, `なあに？ ${n}`]) : pick(VOICE.tap));
  }
  petTouch = null;
}
petEl.addEventListener("pointerup", endPetTouch);
petEl.addEventListener("pointercancel", () => { petTouch = null; });

/* --- えさ・みずをドラッグであげる --- */
let drag = null;

document.querySelectorAll(".tray-item").forEach((itemEl) => {
  itemEl.addEventListener("pointerdown", (e) => {
    if (drag) return;
    const kind = itemEl.dataset.item;
    if (snackStopToday()) { sayPet($("bubble"), pick(VOICE.full), true); return; }   // めやす の 2ばい あそんだ → また あした
    if (fullToday()) { suggestPlay(); return; }   // きょう は もう おおきく なった＆ゲージ 満タン → あそび に さそう
    if (state[kind] <= 0) {
      // きょうの ごほうびが おわっていたら「また あした」と伝える
      sayPet($("bubble"), pick(rewardsLeftToday() > 0 ? VOICE.hungry : VOICE.full), true);
      return;
    }
    // 指についてくる分身を作る
    const ghost = document.createElement("div");
    ghost.className = "dragging";
    ghost.innerHTML = kind === "water" ? makeWaterSVG() : kind === "special" ? makeSpecialSVG() : makeFoodSVG();
    $("app").appendChild(ghost);   // #app の 中（タブレット で いっしょ に 大きく なる）
    drag = { id: e.pointerId, kind, ghost };
    moveGhost(e);
    try { itemEl.setPointerCapture(e.pointerId); } catch (err) {}
  });

  itemEl.addEventListener("pointermove", (e) => {
    if (drag && e.pointerId === drag.id) moveGhost(e);
  });

  itemEl.addEventListener("pointerup", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const r = petEl.getBoundingClientRect();
    // あいぼうの絵の中央付近（からだのあたり）に落としたら成功
    const inside = e.clientX > r.left + r.width * 0.15 && e.clientX < r.right - r.width * 0.15 &&
                   e.clientY > r.top + r.height * 0.25 && e.clientY < r.bottom;
    const kind = drag.kind;
    drag.ghost.remove();
    drag = null;
    if (inside) feed(kind);
  });

  itemEl.addEventListener("pointercancel", () => {
    if (drag) { drag.ghost.remove(); drag = null; }
  });
});

function moveGhost(e) {
  const [x, y] = appXY(e.clientX, e.clientY);
  drag.ghost.style.left = `${x}px`;
  drag.ghost.style.top = `${y}px`;
}

// おおきく なった 日 に おやつ を さわった：たべられない かわり に あそび に さそって、その ボタン を ゆらす
function suggestPlay() {
  const f = pick(FULL_PLAY);
  sayPet($("bubble"), f.text, true);
  petMotion("nod");
  const btn = document.querySelector(`#screen-home [data-play="${f.play}"]`);
  if (btn) { btn.classList.remove("invite"); void btn.offsetWidth; btn.classList.add("invite"); setTimeout(() => btn.classList.remove("invite"), 2400); }
}

function feed(kind) {
  state[kind] -= 1;
  state.points += 1;   // みず も ごはん も 1つ で 1（2026-11-28：おやつ は 1こ ずつ）。とくべつ も 1（レベルアップ の はやさ は かえない）
  state.learnedDrag = true;
  playAnim(petEl, "eating", 1300);
  const area = { width: $("pet-area").offsetWidth, height: $("pet-area").offsetHeight };
  if (kind === "special") {
    // とくべつ な おやつ：いつも より 大よろこび（ぴょんぴょん ＋ きらきら いっぱい）
    sayPet($("bubble"), pick(["わあ！ きらきら ドーナツ！ おいしい〜！", "とくべつ な おやつ！ ありがとう！"]), true, 3200);
    petMood("happy", 3200);
    for (let i = 0; i < 6; i++) setTimeout(() => spawnFx("✨", area.width * (0.25 + Math.random() * 0.5), area.height * (0.2 + Math.random() * 0.4)), 200 + i * 220);
    setTimeout(() => petMotion("jump"), 1300);
    setTimeout(() => petMotion("hop2"), 2300);
  } else {
    sayPet($("bubble"), pick(kind === "water" ? VOICE.eatWater : VOICE.eatFood), true);
    petMood("happy", 1600);
    spawnFx(kind === "water" ? "💧" : "✨", area.width / 2, area.height / 2);
  }

  // 成長チェック
  // レベル10 の あと は もう のびない（ずかん の 画面 を とじる まえ に アプリ を とじても レベル11 に ならない ように）
  const cap = Plan.limits().maxStage;   // 無料 は レベル5 まで（2026-11-24 代表）
  if (state.stage >= cap && state.stage < MAX_STAGE && state.points >= needPoints(state.stage)) {
    state.points = needPoints(state.stage);   // ためすぎない（有料 に なったら つぎ の おやつ で そだつ）
    saveState();
    renderHome();
    setTimeout(() => petAtCap(), 1400);
    return;
  }
  // きょう もう レベルアップ した：ゲージ は 満タン で とめて、つぎ の 日 の おやつ で おおきく なる（2026-11-28 代表）
  if (grewToday() && state.stage < cap && state.points >= needPoints(state.stage)) {
    state.points = needPoints(state.stage);
    saveState();
    renderHome();
    setTimeout(() => sayPet($("bubble"), "おなか いっぱい！ あした また おおきく なるね", true), 1400);
    return;
  }
  if (state.stage < cap && state.points >= needPoints(state.stage)) {
    state.points -= needPoints(state.stage);
    state.stage += 1;
    state.grewDay = todayKey();   // きょう は もう おおきく ならない
    saveState();
    renderHome();
    setPetArt(state.petType, state.stage - 1);   // 絵 は けむり の なか で かえる（levelUp）
    setTimeout(() => levelUp(), 1300);
    return;
  }
  saveState();
  renderHome();
}

/* しんか の けむり（2026-11-20 代表：絵 が きりかわる とき に 不自然 に ならない ように）
   あいぼう が ぷるぷる → ぽふん と けむり → けむり の なか で 絵 を かえる → けむり が はれる */
function evolveFx(onSwap) {
  const area = $("pet-area");
  playAnim(petEl, "evolve-shake", 700);
  setTimeout(() => {
    // offsetLeft など は 拡大・90ど まわし の えいきょう を うけない
    const cx = petEl.offsetLeft + petEl.offsetWidth / 2, cy = petEl.offsetTop + petEl.offsetHeight * 0.7;   // 絵 は 足もと（した）に そろえて ある
    const size = Math.min(petEl.offsetWidth, petEl.offsetHeight);
    const cloud = document.createElement("div");
    cloud.className = "smoke";
    cloud.style.left = `${cx}px`; cloud.style.top = `${cy}px`;
    for (let i = 0; i < 9; i++) {
      const p = document.createElement("span");
      const ang = (i / 9) * Math.PI * 2, d = size * (i % 2 ? 0.28 : 0.18);
      p.style.setProperty("--x", `${Math.cos(ang) * d}px`);
      p.style.setProperty("--y", `${Math.sin(ang) * d * 0.8}px`);
      p.style.setProperty("--s", `${size * (0.5 + (i % 3) * 0.1)}px`);
      p.style.animationDelay = `${(i % 3) * 40}ms`;
      cloud.appendChild(p);
    }
    area.appendChild(cloud);
    setTimeout(onSwap, 380);                      // けむり が いちばん こい ところ で 絵 を かえる
    setTimeout(() => cloud.remove(), 1500);
  }, 650);
}

function levelUp() {
  evolveFx(() => { renderHome(); levelUpAfter(); petMood("happy", 2600); });
}

function levelUpAfter() {
  const t = PET_TYPES[state.petType];
  if (state.stage >= MAX_STAGE) {
    // 10段階まで成長 → ずかんに登録して次のあいぼうへ
    state.stage = MAX_STAGE;
    renderHome();
    playAnim(petEl, "grow", 1300);
    // 2026-11-16 代表：さいご まで そだった とき も「レベル10！」を いう（なにも いわれない のは さみしい）
    say($("bubble"), `レベル${MAX_STAGE}！ ${(t.voiceStages || t.stages)[MAX_STAGE - 1]}`, true, 3000);
    const area = { width: $("pet-area").offsetWidth, height: $("pet-area").offsetHeight };
    ["🌟", "✨", "🌟", "✨", "🌟"].forEach((s, i) =>
      setTimeout(() => spawnFx(s, area.width * (0.2 + 0.15 * i), area.height * 0.4), i * 150));
    setTimeout(() => sayPet($("bubble"), "ありがとう！ こんなに おおきく なったよ！", true), 3000);
    setTimeout(() => {
      showModal(
        `<div class="big-pet">${makePetSVG(state.petType, MAX_STAGE)}</div>`,
        `${t.stages[MAX_STAGE - 1]}<br>ずかんが ぜんぶ そろったよ`,
        "つぎの あいぼうを えらぶ",
        () => {
          if (!state.graduated.includes(state.petType)) state.graduated.push(state.petType);
          // そだてた あいぼう は レベル10 の まま のこす（2026-11-20 代表：えらびなおしたら レベル1 に もどって いた）
          state.pets[state.petType] = { stage: MAX_STAGE, points: 0 };
          state.petType = null;
          saveState();
          renderSelect();
        }
      );
    }, 6500);   // 「レベル10！」と「ありがとう！」を いいおわって から
    return;
  }
  playAnim(petEl, "grow", 1300);
  // 資料の進化図鑑のことばで、何が変わったかを伝える
  say($("bubble"), `レベル${state.stage}！ ${(t.voiceStages || t.stages)[state.stage - 1]}`, true);
  const area = { width: $("pet-area").offsetWidth, height: $("pet-area").offsetHeight };
  ["🌟", "✨", "🌟"].forEach((s, i) =>
    setTimeout(() => spawnFx(s, area.width * (0.3 + 0.2 * i), area.height * 0.4), i * 150));
}

/* おと の オン・オフ（2026-11-12 代表：どの 画面 にも）
   ・ホーム の ボタン と おなじ もの を、ほか の 画面 の うえ の ならび にも つける */
function renderSoundBtns() {
  document.querySelectorAll(".sound-btn").forEach((b) => {
    b.innerHTML = UI_ICONS[state.sound ? "soundOn" : "soundOff"];
    b.setAttribute("aria-label", state.sound ? "おと を けす" : "おと を だす");
    b.classList.toggle("is-off", !state.sound);   // オフ の とき は 赤 で めだたせる
  });
}
function toggleSound() {
  state.sound = !state.sound;
  if (!state.sound) { speechStop(); Sfx.stopAll(); }
  saveState();
  renderSoundBtns();
  // 2026-11-21 代表：しらない うち に おと が オフ に なって いた（もどる の すぐ よこ に ある ため）
  // → オン・オフ を かえたら 画面 に はっきり 出す
  soundToast(state.sound ? "🔊 おと を だすよ" : "🔇 おと を けしたよ");
  if (state.sound) { speak("おと を だすよ", true); const a = document.querySelector(".screen.active"); if (a) screenBgm(a.id.replace("screen-", "")); }
}
function soundToast(text) {
  let t = $("sound-toast");
  if (!t) { t = document.createElement("div"); t.id = "sound-toast"; $("app").append(t); }
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove("show"), 1800);
}
document.querySelectorAll(".screen .topbar, #screen-select .select-tools").forEach((bar) => {
  if (bar.querySelector(".sound-btn")) return;
  const b = document.createElement("button");
  b.className = "icon-btn sound-btn";
  const pet = bar.querySelector(".mini-pet, .topbar-spacer, .parent-gate");
  if (pet && pet.classList.contains("topbar-spacer")) pet.replaceWith(b);
  // あいぼう の みぎ に（もどる の すぐ よこ だと まちがえて おして しまう。2026-11-21 代表）
  else if (pet && pet.classList.contains("mini-pet")) pet.after(b);
  else if (pet) bar.insertBefore(b, pet);
  else bar.append(b);
});
document.querySelectorAll(".sound-btn").forEach((b) => { b.onclick = toggleSound; });

/* 子ども が おす ボタン は ぜんぶ けってい の 音（2026-11-28 代表：あそび の タイル・つぎへ・こたえ など）
   ・保護者 の 画面（保護者メニュー・料金・チャット・カギ・記録・ようす）と、おと の ボタン・はぐるま は 鳴らさない */
const PARENT_AREAS = "#parent-menu, #plan-modal, #chat-modal, #thanks-modal, #gate-modal, #type-sheet, #backup-modal, #course-modal, #install-modal, #screen-report, #screen-trial";
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("button, .tile, [role=button]");
  if (!b || b.disabled || b.closest(PARENT_AREAS) || b.closest(".sound-btn, .parent-gate")) return;
  Sfx.decide();
}, true);
renderSoundBtns();

/* ホーム の そら を 時間 で かえる（2026-11-20 代表：あさ・ひる・よる）。あいさつ の 時間 と そろえる */
function updateSky() {
  const h = new Date().getHours();
  const sky = h >= 5 && h < 10 ? "morning" : h >= 10 && h < 17 ? "day" : "night";
  $("sky").dataset.sky = sky;           // #app の class は テーマ で かきかえられる ので、そら の いた に つける
  document.body.dataset.sky = sky;      // 画面 の 外 の ふち の 色
}
updateSky();
setInterval(updateSky, 60 * 1000);


/* ---------------------------------------------------------
   あそぶ（えさが なくても、いつでも あいぼうと やりとり できる）
   ・成長ポイントは つかない（そだつのは せんかき だけ）
   ・こたえは どこにも 保存しない
   --------------------------------------------------------- */
let bathUntil = 0;
let danceTimer = null;

function areaCenter() {
  const a = $("pet-area");
  return { w: a.offsetWidth, h: a.offsetHeight };
}

const PLAY = {
  // ボールを なげると、あいぼうが キャッチ
  ball() {
    const ball = document.createElement("div");
    ball.className = "ball-fx";
    ball.innerHTML = UI_ICONS.ball;
    $("effects").appendChild(ball);
    setTimeout(() => {
      ball.remove();
      playAnim(petEl, "bounce", 600);
      petMood("happy", 1200);
      sayPet($("bubble"), pick(PLAY_VOICE.ball), true);
      const { w, h } = areaCenter();
      spawnFx("⭐", w * 0.5, h * 0.4);
    }, 650);
  },
  // おふろ：しばらく なでると あわあわ
  bath() {
    bathUntil = Date.now() + 9000;
    petEl.classList.add("bathing");
    Sfx.shower(9);   // シャワー の 音（2026-11-28 代表）
    sayPet($("bubble"), "おふろ だ〜！ ごしごし なでてね", true);
    const { w, h } = areaCenter();
    for (let i = 0; i < 6; i++) setTimeout(() => spawnFx("bubble", w * (0.25 + Math.random() * 0.5), h * (0.4 + Math.random() * 0.4)), i * 120);
    clearTimeout(PLAY._bathTimer);
    PLAY._bathTimer = setTimeout(() => {
      petEl.classList.remove("bathing");
      sayPet($("bubble"), pick(PLAY_VOICE.bathEnd), true);
      for (let i = 0; i < 3; i++) setTimeout(() => spawnFx("✨", w * (0.3 + 0.2 * i), h * 0.45), i * 150);
    }, 9000);
  },
  // ダンス：いっしょに おどる
  dance() {
    // ことば に あわせて おどる（2026-11-20 代表：「くるくる〜」と いって いる のに まわって いなかった）
    const line = pick(PLAY_VOICE.dance);
    sayPet($("bubble"), line, true);
    Sfx.dance(8 * 0.475 + 0.4);   // おどる あいだ の おんがく（2026-11-28 代表）
    petMood("happy", 3700);
    const spin = /くるくる/.test(line), hop = /ぴょん/.test(line);
    petEl.classList.remove("bounce", "pet-happy", "eating", "grow", ...PET_MOTION_CLASSES);
    if (!spin && !hop) petEl.classList.add("dance");
    const { w, h } = areaCenter();
    let n = 0;
    clearInterval(danceTimer);
    const step = () => {
      if (spin && n % 2 === 0) petMotion("spin");          // くるっ と まわる を くりかえす
      if (hop && n % 2 === 0) petMotion("hop2");           // ぴょん ぴょん
      spawnFx("note", w * (n % 2 ? 0.2 : 0.8), h * 0.5);
      if (++n >= 8) { clearInterval(danceTimer); petEl.classList.remove("dance"); }
    };
    step();
    danceTimer = setInterval(step, 475);
  },
  // おはなし：あいぼうの しつもんに えらんで こたえる
  talk() {
    const q = pick(TALKS.filter((t) => t !== PLAY._lastTalk));
    PLAY._lastTalk = q;
    say($("bubble"), q.q, true, 60000);
    playAnim(petEl, "bounce", 600);
    const box = $("talk-choices");
    box.innerHTML = "";
    q.choices.forEach((c) => {
      const b = document.createElement("button");
      b.className = "talk-choice";
      b.innerHTML = `<span class="talk-icon">${c.icon}</span><span>${c.label}</span>`;
      b.onclick = () => {
        $("talk-panel").classList.add("hidden");
        say($("bubble"), c.reply, true, 3200);
        playAnim(petEl, "pet-happy", 1200);
        petMood("smile", 2400);
        const { w, h } = areaCenter();
        ["💗", "💗"].forEach((s, i) => setTimeout(() => spawnFx(s, w * (0.4 + 0.2 * i), h * 0.4), i * 200));
      };
      box.appendChild(b);
    });
    $("talk-panel").classList.remove("hidden");
  },
};

document.querySelectorAll(".play-btn").forEach((b) => {
  b.onclick = () => PLAY[b.dataset.play]();
});
$("talk-close").onclick = () => {
  $("talk-panel").classList.add("hidden");
  say($("bubble"), "また おはなし しようね", true);
};
$("btn-change").onclick = () => renderSelect();
$("btn-kid").onclick = () => renderSelect();
$("btn-select-back").onclick = () => goHome();

/* ---------------------------------------------------------
   しんか ずかん（10段階のすがた。まだのところはシルエット）
   --------------------------------------------------------- */
/* ずかん：type の あいぼう の すがた（2026-11-12 代表：あいぼう を えらぶ 画面 からも 見られる）
   ・うえ の 3つ の ボタン で ほか の あいぼう に きりかえ
   ・もどる と、ひらいた 画面（ホーム か えらぶ 画面）へ */
let zukanFrom = "home";
function renderZukan(type = state.petType || Object.keys(PET_TYPES)[0], from) {
  if (from) zukanFrom = from;
  const t = PET_TYPES[type];
  const complete = state.graduated.includes(type);
  const myStage = type === state.petType ? state.stage : (state.pets[type] ? state.pets[type].stage : 0);
  const tabs = $("zukan-tabs");
  tabs.innerHTML = "";
  Object.keys(PET_TYPES).forEach((k) => {
    const b = document.createElement("button");
    b.className = "zukan-tab" + (k === type ? " on" : "");
    b.setAttribute("aria-label", PET_TYPES[k].name);
    b.innerHTML = makePetSVG(k, 1, true);
    b.onclick = () => { if (k !== type) { renderZukan(k); speak(PET_TYPES[k].title, true); } };
    tabs.append(b);
  });
  $("zukan-title").textContent = t.title;
  $("zukan-catch").textContent = t.catch;
  const grid = $("zukan-grid");
  grid.innerHTML = "";
  for (let s = 1; s <= MAX_STAGE; s++) {
    const open = complete || s <= myStage;
    const cell = document.createElement("div");
    cell.className = "zukan-cell" + (open ? "" : " locked") + (s === myStage && !complete ? " now" : "");
    cell.innerHTML = `
      <span class="zukan-no">${s}</span>
      ${makePetSVG(type, s, petShown(type, s))}
      <div class="zukan-cap">${open ? t.stages[s - 1] : "？？？"}</div>`;
    grid.appendChild(cell);
  }
  showScreen("zukan");
}
$("btn-zukan").onclick = () => renderZukan(state.petType, "home");
$("btn-select-zukan").onclick = () => renderZukan(state.petType || Object.keys(PET_TYPES)[0], "select");
$("btn-zukan-back").onclick = () => (zukanFrom === "select" ? renderSelect() : goHome());

/* ---------------------------------------------------------
   4. なぞり画面（せんかき・ひらがな 共通）
   ・せんかき：1本の線を ●から★へ
   ・ひらがな：かきじゅん どおりに 1かくずつ ●から★へ
   --------------------------------------------------------- */
const SVG_NS = "http://www.w3.org/2000/svg";
const TOLERANCE = 30;   // 道の真ん中からどれだけ離れてもOKか（幼児向けに甘め）
const ROAD_WIDTH = 46;  // 見た目の道の太さ
const HIRA_ROAD_WIDTH = 42; // ひらがなは かく どうしが ちかいので すこし ほそく（2026-11-12 代表：みほん を ふとく 36→42）
const INK_WIDTH = 14;       // ゆび で かいた 線 の ふとさ（2026-11-12 代表：ふとく 9→14）
// ゴールは「道の さいごまで なぞったら」（2026-11-07 代表：★の手前で おわるのが 気になるので さいしょの設定に もどす）
const traceSvg = $("trace-svg");
const traceBubble = $("trace-bubble");

let trace = null;         // 今の問題の状態
let traceMode = "line";   // "line"＝せんかき、"hira"＝ひらがな

function el(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  return node;
}

// 今の問題（どちらのモードでも「strokes＝かく の ならび」にそろえる）
let reviewTarget = null;   // にがて れんしゅう で かく 字（{ mode, char }）。ふだん は null
/* 無料プラン の すすみ（2026-11-24 代表：どの ジャンル も「最初 の ステージ」だけ 無料）
   ・無料 の とき は state.freePos に べつ に かぞえて、ステージ1 の 中 で くりかえす
   ・有料・トライアル の すすみ（state.hiraLevel など）は さわらない → あとで 有料 に なっても そのまま つづき から
   ・判定 は plan.js（Plan）に まかせる */
const PROG_FIELD = { line: "level", hira: "hiraLevel", kata: "kataLevel", num: "numLevel", abc: "abcLevel", read: "readLevel", story: "storyIndex" };
const freeLimited = (type) => Plan.isFree() && !!Plan.FREE_STAGE[type];
function progOf(type) {
  if (freeLimited(type)) return state.freePos[type] || 0;
  return PROG_FIELD[type] ? state[PROG_FIELD[type]] : (state.gameLevel[type] || 0);
}
function advanceItem(type, n = 1) {
  if (freeLimited(type)) { state.freePos[type] = (state.freePos[type] || 0) + n; return; }
  if (PROG_FIELD[type]) state[PROG_FIELD[type]] += n;
  else state.gameLevel[type] = (state.gameLevel[type] || 0) + n;
}
// list の なか の 何ばんめ を 出すか
function itemIndex(type, list) {
  if (freeLimited(type)) return Plan.freeItemIndex(type, progOf(type), list) % list.length;
  return ageStage(type, kidBand(), progOf(type)) % list.length;   // せんかき は 年れい の はんい の 中（2026-12-15）
}
// 保護者メニュー で えらんだ 年れい（えらんで いなければ null ＝ むずかしさ は いままで どおり）
const kidBand = () => (state.coursePlan && state.coursePlan.band) || null;
const TRACE_DATA = () => ({ hira: HIRAGANA, kata: KATAKANA, num: NUMBERS, abc: ALPHABET });
const MODE_NAME = { hira: "ひらがな", kata: "カタカナ", num: "すうじ", abc: "アルファベット" };
function currentLesson() {
  if (reviewTarget && reviewTarget.mode === traceMode) {
    const h = TRACE_DATA()[traceMode].find((x) => x.char === reviewTarget.char);
    if (h) return { label: `にがて れんしゅう「${h.char}」`, strokes: h.strokes, char: h.char, words: h.words, review: true };
  }
  if (traceMode === "hira") {
    const h = HIRAGANA[itemIndex("hira", HIRAGANA)];
    return { label: `ひらがな「${h.char}」`, strokes: h.strokes, char: h.char, words: h.words };
  }
  if (traceMode === "kata") {
    const h = KATAKANA[itemIndex("kata", KATAKANA)];
    return { label: `カタカナ「${h.char}」`, strokes: h.strokes, char: h.char, words: h.words };
  }
  if (traceMode === "num") {
    const h = NUMBERS[itemIndex("num", NUMBERS)];
    return { label: `すうじ「${h.char}」`, strokes: h.strokes, char: h.char, words: h.words };
  }
  if (traceMode === "abc") {
    const h = ALPHABET[itemIndex("abc", ALPHABET)];
    return { label: `アルファベット「${h.char}」`, strokes: h.strokes, char: h.char, words: h.words };
  }
  // せんかき は 1ページ に 2もん（2026-11-22 代表）。2もんめ は みぎ に ずらして ならべる（よこ 740 の マス目）
  let i = itemIndex("line", LEVELS);
  i -= i % 2;
  const j = (i + 1) % LEVELS.length;
  return { label: `${i + 1}. ${LEVELS[i].name}<br>${j + 1}. ${LEVELS[j].name}`, strokes: [LEVELS[i].path, shiftPath(LEVELS[j].path, LINE_PAIR_DX)], pair: true };
}
const LINE_PAIR_DX = 380;
// 線 の かたち（path の d）を よこ に dx ずらす。大文字（ぜったい の いち）の x だけ を ずらす
function shiftPath(d, dx) {
  const X = { M: [0], L: [0], T: [0], H: [0], V: [], C: [0, 2, 4], S: [0, 2], Q: [0, 2], A: [5] };
  const N = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 };
  return d.replace(/([A-Za-z])([^A-Za-z]*)/g, (m, c, args) => {
    const up = c.toUpperCase();
    if (c !== up || !X[up]) return m;   // 小文字（いま の いち から の きょり）は そのまま
    const nums = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
    const n = N[up];
    for (let k = 0; k < nums.length; k++) if (X[up].includes(k % n)) nums[k] += dx;
    return c + nums.join(" ") + " ";
  });
}

const roadAttrs = (d, color, width = (trace && trace.roadWidth) || ROAD_WIDTH) => ({
  d, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round",
});

/* 字 は 1もじ を 3かい かく（2026-11-15 代表：1かい では いみ が うすい。ほか の アプリ は 5かい くらい）
   ・1かいめ・2かいめ が おわったら おなじ 字 を もういちど。3かいめ で せんせい・ことばカード・つぎ の 字 へ
   ・きろく（まえ より できた）と ごほうび の かず は 3かい で 1もじ。せんかき は いままで どおり 1かい */
const CHAR_REPEAT = 3;
let charRound = 1;
function startTrace(mode = traceMode, again = false) {
  traceMode = mode;
  if (!again) charRound = 1;
  const lesson = currentLesson();
  $("level-label").innerHTML = lesson.char
    ? `${lesson.label} <span class="round-pips"><i>${"●".repeat(charRound - 1)}</i><b>●</b>${"○".repeat(CHAR_REPEAT - charRound)}</span>`
    : lesson.label;
  $("mini-pet").innerHTML = makePetSVG(state.petType, state.stage, true, true);
  traceSvg.innerHTML = "";

  // ※ うしろに フォントの字を うすく 出すと、道の形と ずれて 字が 2つに 見えるので 出さない（2026-11-07）
  const roadWidth = lesson.char ? HIRA_ROAD_WIDTH : ROAD_WIDTH;
  trace = { lesson, roadWidth, layer: null, finished: false, pointerId: null,
    stats: { t0: 0, on: 0, off: 0, erases: 0 } };   // できるように なったこと を みる ため
  // すべての かく の 道（うすい色）
  const roads = lesson.strokes.map((d) => el("path", roadAttrs(d, "#F3E2C9")));
  traceSvg.append(...roads);
  const doneLayer = el("g", {});   // おわった かく
  traceSvg.append(doneLayer);
  // 2かく いじょう の字は、ぜんぶの かく の はじまりに ばんごう を 出して かきじゅん が わかるように
  const badges = [];
  if (lesson.strokes.length > 1) {
    // はじまり が まえ の かく と おなじ ところ（A の ちょうてん など）は、ばんごう が かさなって みえない ので、
    // その かく に そって すこし ずらす（2026-11-08 代表）
    const placed = [];
    roads.forEach((r, i) => {
      const len = r.getTotalLength();
      let p = r.getPointAtLength(0);
      for (const d of [34, 60, 90]) {
        if (!placed.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 30)) break;
        p = r.getPointAtLength(Math.min(d, len * 0.45));
      }
      placed.push(p, r.getPointAtLength(len));   // おわり（★）とも かさねない
      const g = el("g", {});
      g.append(el("circle", { cx: p.x, cy: p.y, r: 14, fill: "#B89A78", stroke: "#fff", "stroke-width": 3 }));
      const t = el("text", { x: p.x, y: p.y + 6, "text-anchor": "middle", "font-size": 17, "font-weight": 800, fill: "#fff" });
      t.textContent = i + 1;
      g.append(t);
      badges.push(g);
    });
  }
  Object.assign(trace, { roads, doneLayer, badges, inks: [], sstats: [] });   // inks・sstats：せんせい が みる（かいた せん と かく ごと の ようす）
  if (!lesson.char) addLinePics(lesson, roads);   // せんかき：絵 から 絵 へ（2026-11-28 代表：2さい でも わかる ように）
  setupStroke(0);
  // 字 の 1かいめ は、さいしょ に かきじゅん の おてほん を 見せる（2026-11-28 代表）。かきはじめたら とめて けす
  if (lesson.char && charRound === 1) playTraceDemo(lesson, roads);

  showScreen("trace");
  fitTraceView(lesson);
  const first = again ? null
    : lesson.review ? `にがて を やっつけよう！「${lesson.char}」を ゆっくり ていねい に かこう`
    : lesson.char ? `「${lesson.char}」を かこう！ ●から ★へ なぞってね`
    : trace.linePics ? lineSay(trace.linePics.pics[0].pair) : pick(VOICE.start);   // せんかき は 絵 の なまえ で（2026-11-28）
  if (first) setTimeout(() => say(traceBubble, first, true), 300);
}

/* かきじゅん の おてほん（2026-11-28 代表：さいしょ に おてほん → そのあと じぶん で かく）
   ・ひらがな・カタカナ・すうじ・アルファベット・にがて の 1かいめ だけ。かく を 1つ ずつ オレンジ の 線 で のばして 見せる
   ・おてほん の とちゅう で かきはじめたら すぐ とめて けす（stopTraceDemo） */
function playTraceDemo(lesson, roads) {
  stopTraceDemo();
  const layer = el("g", { class: "trace-demo", "pointer-events": "none" });
  traceSvg.append(layer);
  const demo = { layer, anims: [], timers: [] };
  trace.demo = demo;
  let at = 600;   // ことば を すこし きいて から
  roads.forEach((r, i) => {
    const len = r.getTotalLength();
    const dur = Math.max(550, Math.min(1400, len * 3.2));
    const p = el("path", { d: lesson.strokes[i], fill: "none", stroke: "#FF8A5B", "stroke-width": trace.roadWidth * 0.42,
      "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.9, "stroke-dasharray": `${len} ${len + 20}`, "stroke-dashoffset": len });
    layer.append(p);
    demo.timers.push(setTimeout(() => {
      if (trace.demo !== demo) return;
      demo.anims.push(p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: dur, easing: "ease-in-out", fill: "forwards" }));
    }, at));
    at += dur + 250;
  });
  // さいご まで 見せたら、すこし のこして から きえる
  demo.timers.push(setTimeout(() => {
    if (trace.demo !== demo) return;
    demo.anims.push(layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" }));
    demo.timers.push(setTimeout(stopTraceDemo, 520));
  }, at + 500));
}
function stopTraceDemo() {
  const demo = trace && trace.demo;
  if (!demo) return;
  trace.demo = null;
  demo.timers.forEach(clearTimeout);
  demo.anims.forEach((a) => { try { a.cancel(); } catch (e) {} });
  demo.layer.remove();
}
traceSvg.addEventListener("pointerdown", stopTraceDemo, true);   // かきはじめ たら とめる（ほか の しょり より さき に）

/* せんかき の 絵（2026-11-28 代表：2さい でも「絵 から 絵 へ 線 を かく」）
   ・はじまり の ● の よこ に はじまり の 絵、★ の かわり に ゴール の 絵。問題 ごと に きまった くみあわせ
   ・かけたら はじまり の 絵 が 線 の 上 を とおって ゴール へ（lineArrive） */
// アイコン と 色 の くみあわせ は line-icons.js（フリー素材 MDI。絵文字 は つかわない：2026-11-28 代表）
// 1つ の 絵：白い まる の 上 に 色 を つけた アイコン（外 の g が いち、中 の g が ぴょん の うごき）
function linePicEl(name, color, x, y, size) {
  const outer = el("g", { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
  const inner = el("g", {});
  const r = size / 2;
  if (LINE_IMAGES.has(name)) {   // ChatGPT の 絵（まる の わく なし・すこし 大きく）
    const big = size * 1.3;
    inner.append(el("image", { href: `img/line/${name}.webp`, x: -big / 2, y: -big / 2, width: big, height: big }));
  } else {
    inner.append(el("circle", { r, fill: "#fff", stroke: color, "stroke-width": 3, opacity: 0.95 }));
    const k = (size * 0.72) / 24;
    inner.append(el("path", { d: LINE_ICONS[name], fill: color, transform: `translate(${-12 * k} ${-12 * k}) scale(${k})` }));
  }
  outer.append(inner);
  return { outer, inner };
}
function addLinePics(lesson, roads) {
  const layer = el("g", { class: "line-pics", "pointer-events": "none" });
  const pics = roads.map((r, i) => {
    const d = lesson.strokes[i];
    let h = 0; for (const c of d) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const [a, ca, b, cb] = LINE_PAIRS[h % LINE_PAIRS.length];
    const len = r.getTotalLength();
    const p0 = r.getPointAtLength(0), p1 = r.getPointAtLength(Math.min(24, len)), pe = r.getPointAtLength(len);
    // はじまり の 絵 は 線 の そと がわ（すすむ のと はんたい むき）に すこし はなして
    const dx = p0.x - p1.x, dy = p0.y - p1.y, n = Math.hypot(dx, dy) || 1;
    const vb = lesson.pair ? 360 + LINE_PAIR_DX : 360;
    // うしろ → よこ（うえ・した）の じゅん に、画面 から はみ出ない ところ に おく（● に かさならない ように 60 はなす）
    const ux = dx / n, uy = dy / n, D = 60;
    const inside = ([x, y]) => x >= 30 && x <= vb - 30 && y >= 30 && y <= 450;
    const spot = [[p0.x + ux * D, p0.y + uy * D], [p0.x - uy * D, p0.y + ux * D], [p0.x + uy * D, p0.y - ux * D]].find(inside)
      || [Math.min(vb - 30, Math.max(30, p0.x + ux * D)), Math.min(450, Math.max(30, p0.y + uy * D))];
    let [sx, sy] = spot, gx = pe.x, gy = pe.y;
    // まるい 線（はじまり と おわり が ちかい）は、ゴール の 絵 を 線 の 外 がわ に 出し、
    // はじまり の 絵 は ゴール から いちばん はなれた ところ に（絵 が かさならない ように。2026-11-28）
    if (Math.hypot(pe.x - p0.x, pe.y - p0.y) < 120 || Math.hypot(sx - pe.x, sy - pe.y) < 80) {
      // 形 の まんなか（中心）を もとめ、絵 は 形 の 外 がわ で、● から も おたがい から も はなれた ところ に
      let cx = 0, cy = 0; const N = 24;
      for (let j = 0; j < N; j++) { const q = r.getPointAtLength(len * j / N); cx += q.x / N; cy += q.y / N; }
      const around = (p, dist) => Array.from({ length: 12 }, (_, j) => [p.x + Math.cos(j * Math.PI / 6) * dist, p.y + Math.sin(j * Math.PI / 6) * dist]).filter(inside);
      const far = (q, x, y) => Math.hypot(q[0] - x, q[1] - y);
      const g = around(pe, 60).sort((m, n) => (Math.min(far(n, p0.x, p0.y), 120) + far(n, cx, cy) * 0.5) - (Math.min(far(m, p0.x, p0.y), 120) + far(m, cx, cy) * 0.5))[0];
      if (g) [gx, gy] = g;
      const st = around(p0, 60).sort((m, n) => (Math.min(far(n, gx, gy), 140) + far(n, cx, cy) * 0.5) - (Math.min(far(m, gx, gy), 140) + far(m, cx, cy) * 0.5))[0];
      if (st) [sx, sy] = st;
    }
    const from = linePicEl(a, ca, sx, sy, 56);
    const to = linePicEl(b, cb, gx, gy, 62);
    to.inner.setAttribute("class", "line-goal");
    layer.append(from.outer, to.outer);
    return { from, to, road: r, pair: LINE_PAIRS[h % LINE_PAIRS.length] };
  });
  traceSvg.append(layer);
  trace.linePics = { layer, pics };
}
function lineArrive(k) {
  const lp = trace.linePics && trace.linePics.pics[k];
  if (!lp) return;
  const len = lp.road.getTotalLength(), t0 = performance.now(), dur = 900;
  const step = (now) => {
    if (!lp.from.outer.isConnected) return;
    const f = Math.min(1, (now - t0) / dur);
    const p = lp.road.getPointAtLength(len * f);
    lp.from.outer.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    if (f < 1) requestAnimationFrame(step);
    else { lp.from.outer.remove(); lp.to.inner.classList.add("arrived"); }
  };
  requestAnimationFrame(step);
}

// 字 の れんしゅう は、マス目（360×480）の なか の 字 の ところ だけ を 大きく 見せる（2026-11-12 代表：みほん を 大きく）
// せんかき は いままで どおり ぜんたい を 出す。座標 は viewBox の なか なので 判定 は かわらない
function fitTraceView(lesson) {
  traceSvg.setAttribute("viewBox", lesson.pair ? `0 0 ${360 + LINE_PAIR_DX} 480` : "0 0 360 480");
  if (!lesson.char) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  trace.roads.forEach((r) => { const b = r.getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); });
  if (!isFinite(x0) || x1 - x0 < 1) return;
  const pad = trace.roadWidth / 2 + 30;   // みち の はば と、★・ばんごう が きれない ぶん
  let w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  w = Math.max(w, 240); h = Math.max(h, 240);   // 1かく の 字 でも 大きく しすぎない
  traceSvg.setAttribute("viewBox", `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
}

// k ばんめの かく を じゅんびする
function setupStroke(k) {
  const { lesson, roads } = trace;
  if (trace.layer) trace.layer.remove();
  const d = lesson.strokes[k];
  const road = roads[k];
  // これから かく 道は うすく、いまの 道は はっきり
  roads.forEach((r, i) => r.setAttribute("opacity", i === k ? 1 : (i > k ? 0.45 : 1)));
  // ばんごう：おわった かく は うすく、いまの かく は ●に 出すので かくす
  trace.badges.forEach((b, i) => {
    b.setAttribute("opacity", i < k ? 0.35 : 1);
    b.style.display = i === k ? "none" : "";
  });

  const layer = el("g", {});
  const done = el("path", roadAttrs(d, "#FFD27A"));
  const guide = el("path", { d, fill: "none", stroke: "#D9BFA0", "stroke-width": 5, "stroke-dasharray": "2 12", "stroke-linecap": "round" });
  const ink = el("path", { d: "", fill: "none", stroke: "#FF8A5B", "stroke-width": INK_WIDTH, "stroke-linecap": "round", "stroke-linejoin": "round" });
  const penInk = el("g", { class: "pen-ink" });   // ペン で かいた とき の 太さ が かわる 線（penSeg）
  layer.append(done, guide, ink, penInk);
  if (trace.pen) ink.setAttribute("stroke-opacity", 0);

  // 線の上に3ずつ間をあけて点を並べ、判定に使う
  const len = road.getTotalLength();
  const samples = [];
  for (let s = 0; s <= len; s += 3) samples.push(road.getPointAtLength(s));
  samples.push(road.getPointAtLength(len));
  const startPt = samples[0];
  const endPt = samples[samples.length - 1];

  // スタートの● と ゴールの★
  const star = el("text", { x: endPt.x, y: endPt.y + 16, "text-anchor": "middle", "font-size": 46, fill: "#FFB938", stroke: "#C98A1E", "stroke-width": 1.5 });
  star.textContent = "★";
  const dot = el("circle", { cx: startPt.x, cy: startPt.y, r: 17, fill: "#FF8A5B", stroke: "#fff", "stroke-width": 4 });
  const ring = el("circle", { cx: startPt.x, cy: startPt.y, r: 17, fill: "none", stroke: "#FF8A5B", "stroke-width": 3 });
  ring.innerHTML = `<animate attributeName="r" values="17;34" dur="1.2s" repeatCount="indefinite"/>
                    <animate attributeName="opacity" values="0.8;0" dur="1.2s" repeatCount="indefinite"/>`;
  layer.append(...(lesson.char ? [star] : []), ring, dot);   // せんかき は ★ の かわり に ゴール の 絵（addLinePics）
  // 2かく いじょう ある字は、●に ばんごう を つける
  if (lesson.strokes.length > 1) {
    const num = el("text", { x: startPt.x, y: startPt.y + 7, "text-anchor": "middle", "font-size": 20, "font-weight": 800, fill: "#fff" });
    num.textContent = k + 1;
    layer.append(num);
  }
  traceSvg.append(layer);
  traceSvg.append(...trace.badges); // ばんごう は いちばん うえに
  if (!lesson.char && trace.linePics) traceSvg.append(trace.linePics.layer);   // 絵 は 線 より うえ に（2026-11-28）
  done.setAttribute("stroke-dasharray", `0 ${len + 10}`);

  Object.assign(trace, {
    cur: { on: 0, off: 0, lifts: 0, t0: 0, t80: 0, tEnd: 0 },   // この かく の ようす
    strokeIndex: k, layer, samples, len, done, ink, penInk, ring, penLast: null,
    progress: 0,        // どこまで進んだか（samples の番号）
    pointerId: null,    // 今描いている指
    inkD: "",
    offCount: 0,
    cheered: false,
  });
}


/* ゆび で かく ばしょ（.draw-surface）は、iPhone の Safari では タッチ イベント で うけとる（2026-11-11）
   ・Safari の ポインター イベント は、画面 を まわしたり 拡大 した とき に「スクロール かも」と とちゅう で
     キャンセル される ことが あり、マウス では かけるのに ゆび では かけなく なった
   ・touchstart で スクロール を とめて、おなじ ばしょ に ポインター イベント を つくって わたす
     → かく しくみ（pointerdown / move / up）は そのまま つかえる。マウス・ペン は いままで どおり
   ・data-bridge-only="セレクタ" が ある ばしょ（おやつとどけ）は、その セレクタ の もの を さわった とき だけ うけとり、
     pointerdown は さわった もの そのもの に とどける（どの ブロック を もったか わかる ように）。
     ほか（スタート・けす ボタン など）は ふつう の タップ の まま（2026-11-15：ブロック が とちゅう で かたまる の を なおす） */
(function bridgeTouchToPointer() {
  const owner = new Map();   // ゆび の ばんごう → その ゆび が さわった .draw-surface
  const send = (el, type, t) => el.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 1000 + t.identifier, pointerType: t.touchType === "stylus" ? "pen" : "touch", isPrimary: owner.size <= 1,
    clientX: t.clientX, clientY: t.clientY, screenX: t.screenX, screenY: t.screenY, width: 1, height: 1,
    // Apple Pencil は force（0〜1）が 筆圧（2026-12-01）。ゆび は いままで どおり 0.5
    pressure: t.touchType === "stylus" && t.force > 0 ? Math.min(1, t.force) : 0.5,
    button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
  }));
  // ほんもの の タッチ の ポインター イベント は、.draw-surface には とどけない（2かい かかない ように）
  ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach((type) => window.addEventListener(type, (e) => {
    if (!e.isTrusted || e.pointerType !== "touch" || !e.target || !e.target.closest) return;
    const el = e.target.closest(".draw-surface");
    if (el && (!el.dataset.bridgeOnly || e.target.closest(el.dataset.bridgeOnly))) e.stopImmediatePropagation();
  }, true));
  document.addEventListener("touchstart", (e) => {
    const el = e.target && e.target.closest && e.target.closest(".draw-surface");
    if (!el) return;
    const only = el.dataset.bridgeOnly;
    const hit = only ? e.target.closest(only) : el;
    if (!hit || !el.contains(hit)) return;   // ボタン など は ふつう の タップ
    e.preventDefault();
    for (const t of e.changedTouches) { owner.set(t.identifier, el); send(only ? hit : el, "pointerdown", t); }
    // さわった もの が とちゅう で 画面 から けされる（ブロック を もちあげて ならびなおす など）と、
    // その あと の タッチ は document に とどかない → さわった もの にも ききみみ を たてて おく
    const tg = e.target;
    if (!tg._bridgeEars) {
      tg._bridgeEars = true;
      const ear = (fn) => (ev) => { if (!handled.has(ev)) fn(ev); };
      const mv = ear(onTouchMove), up = ear(finish("pointerup")), cc = ear(finish("pointercancel"));
      const off = () => { tg.removeEventListener("touchmove", mv); tg.removeEventListener("touchend", up2); tg.removeEventListener("touchcancel", cc2); tg._bridgeEars = false; };
      const up2 = (ev) => { up(ev); if (!ev.touches || ![...ev.touches].some((t) => t.target === tg)) off(); };
      const cc2 = (ev) => { cc(ev); off(); };
      tg.addEventListener("touchmove", mv, { passive: false });
      tg.addEventListener("touchend", up2, { passive: false });
      tg.addEventListener("touchcancel", cc2, { passive: false });
    }
  }, { passive: false, capture: true });
  const handled = new WeakSet();   // document で もう うけとった タッチ（2かい とどけない）
  function onTouchMove(e) {
    handled.add(e);
    let used = false;
    for (const t of e.changedTouches) { const el = owner.get(t.identifier); if (el) { used = true; send(el, "pointermove", t); } }
    if (used) e.preventDefault();
  }
  document.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
  function finish(type) { return (e) => {
    handled.add(e);
    for (const t of e.changedTouches) { const el = owner.get(t.identifier); if (el) { owner.delete(t.identifier); send(el, type, t); } }
  }; }
  document.addEventListener("touchend", finish("pointerup"), { passive: false, capture: true });
  document.addEventListener("touchcancel", finish("pointercancel"), { passive: false, capture: true });
})();

// 画面上の指の位置を、SVGのマス目（360×480）の座標に変換する
function toSvgPoint(e) { return svgXY(traceSvg, e.clientX, e.clientY); }

// 今の進み具合の近くで、一番近い点を探す（ぐるぐるの線で別の場所に飛ばないように範囲をしぼる）
function nearest(p) {
  const { samples, progress } = trace;
  const from = Math.max(0, progress - 10);
  const to = Math.min(samples.length - 1, progress + 40);
  let best = -1, bestD = Infinity;
  for (let i = from; i <= to; i++) {
    const d = Math.hypot(samples[i].x - p.x, samples[i].y - p.y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: bestD };
}

// いまの かく だけ けして、その かく の ●から
function eraseStroke() {
  trace.progress = 0;
  trace.inkD = "";
  trace.ink.setAttribute("d", "");
  trace.penInk.textContent = "";
  trace.penLast = null;
  trace.done.setAttribute("stroke-dasharray", `0 ${trace.len + 10}`);
  trace.ring.style.display = "";
  trace.cheered = false;
  trace.offCount = 0;
}

// 消しゴム：ぜんぶ けして、1かくめの ●から やりなおす
function eraseTrace() {
  if (!trace || trace.finished) return;
  trace.stats.erases += 1;
  trace.doneLayer.innerHTML = "";
  setupStroke(0);
}

traceSvg.addEventListener("pointerdown", (e) => {
  if (!trace || trace.finished || trace.pointerId !== null) return; // 2本目の指は無視
  // 手のひらなど、大きく触れたものは無視（対応端末のみ）
  if (e.width > 60 && e.height > 60) return;

  const p = toSvgPoint(e);
  const here = trace.samples[trace.progress];
  const start = trace.samples[0];
  const near = (q) => Math.hypot(q.x - p.x, q.y - p.y) <= TOLERANCE * 1.6;
  if (near(here)) {
    // つづきの場所から → そのまま つづける
  } else if (near(start)) {
    // とちゅうまで かいていても、●を さわったら 自動で けして はじめから
    if (trace.progress > 0) trace.stats.erases += 1;
    eraseStroke();
  } else {
    say(traceBubble, trace.progress === 0 ? "●から はじめてね" : "つづきか ●から かけるよ");
    return;
  }
  trace.pointerId = e.pointerId;
  if (!trace.stats.t0) trace.stats.t0 = Date.now();
  if (!trace.cur.t0) trace.cur.t0 = Date.now();
  try { traceSvg.setPointerCapture(e.pointerId); } catch (err) {}
  trace.ring.style.display = "none";
  trace.inkD += `M${p.x.toFixed(1)} ${p.y.toFixed(1)} `;
  trace.ink.setAttribute("d", trace.inkD);
  // ペン（Apple Pencil・S ペン など）で 筆圧 が とれる とき は、線 の 太さ を 筆圧 で かえる（2026-12-01 代表 ためし）
  if (e.pointerType === "pen" && e.pressure > 0) {
    if (!trace.pen) { trace.pen = true; trace.ink.setAttribute("stroke-opacity", 0); }
  }
  // いちど ペン で かいた もんだい は、とちゅう で ゆび に かえても その 線 で（ゆび は ふつう の 太さ）
  if (trace.pen) {
    const pr = penPressure(e);
    trace.penLast = { x: p.x, y: p.y, w: penWidth(pr) };
    penSeg(p, pr);
  } else trace.penLast = null;
});

/* 筆圧 → 線 の 太さ。ゆび の 線（INK_WIDTH 14）を まんなか に、よわい と 6 くらい・つよい と 22 くらい
   ・ゆび では 筆圧 が とれない ので つかわない（いつも INK_WIDTH の 1本 の 線）
   ・きろく（trace.inkD）は いままで どおり 1本 の 線。AI・せんせい の カード は そちら を つかう */
const penPressure = (e) => (e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5);
const penWidth = (pr) => INK_WIDTH * (0.45 + 1.1 * Math.max(0, Math.min(1, pr)));
function penSeg(p, pr) {
  const a = trace.penLast;
  if (!a) return;
  const w = a.w * 0.6 + penWidth(pr) * 0.4;   // きゅう に かわらない ように ならす
  trace.penInk.append(el("line", { x1: a.x.toFixed(1), y1: a.y.toFixed(1), x2: p.x.toFixed(1), y2: p.y.toFixed(1),
    stroke: "#FF8A5B", "stroke-width": w.toFixed(1), "stroke-linecap": "round" }));
  trace.penLast = { x: p.x, y: p.y, w };
}

traceSvg.addEventListener("pointermove", (e) => {
  if (!trace || e.pointerId !== trace.pointerId) return;
  // すばやく動かしたときに とびとびにならないよう、間の点も 全部つかう
  const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  (events.length ? events : [e]).forEach((ev) => {
    if (trace.pointerId !== null && !trace.finished) {
      const p = toSvgPoint(ev);
      if (trace.penLast) penSeg(p, penPressure(ev));
      traceMove(p);
    }
  });
});

function traceMove(p) {
  trace.inkD += `L${p.x.toFixed(1)} ${p.y.toFixed(1)} `;
  trace.ink.setAttribute("d", trace.inkD);

  const { index, dist } = nearest(p);
  if (dist <= TOLERANCE * 0.5) { trace.stats.on += 1; trace.cur.on += 1; } else { trace.stats.off += 1; trace.cur.off += 1; }   // まっすぐさ（みち の まんなか を とおった わりあい）
  if (dist <= TOLERANCE) {
    // 道の上 → 進める
    if (index > trace.progress) trace.progress = index;
    if (!trace.cur.t80 && trace.progress >= trace.samples.length * 0.8) trace.cur.t80 = Date.now();
    const doneLen = (trace.progress / (trace.samples.length - 1)) * trace.len;
    trace.done.setAttribute("stroke-dasharray", `${doneLen} ${trace.len + 10}`);

    // 1本の線のときは、半分まで来たら1回ほめる
    if (!trace.cheered && (trace.lesson.strokes.length === 1 || trace.lesson.pair) && trace.progress > trace.samples.length * 0.5) {
      trace.cheered = true;
      say(traceBubble, pick(VOICE.good));
      playAnim($("mini-pet"), "bounce", 600);
    }
  }
  // ゴール：道の さいごまで なぞったら
  if (trace.progress >= trace.samples.length - 3) {
    completeStroke();
    return;
  }
  if (dist > TOLERANCE) {
    // 道からはずれた → すぐに応援
    trace.offCount += 1;
    // はずれたときの応援は、ほかの声より優先して出す（ただし1.5秒に1回まで）
    const now = Date.now();
    if (now - (trace.lastOffAt || 0) > 1500) {
      trace.lastOffAt = now;
      say(traceBubble, pick(VOICE.off), true);
    }
  }
}

// 1かく おわった
function completeStroke() {
  const k = trace.strokeIndex;
  if (!trace.lesson.char) lineArrive(k);
  trace.cur.tEnd = Date.now();
  trace.sstats.push(trace.cur);
  trace.inks.push(trace.inkD);
  const total = trace.lesson.strokes.length;
  if (k + 1 >= total) { finishTrace(); return; }
  // かけた かく を のこして、つぎの かく へ
  trace.doneLayer.append(el("path", roadAttrs(trace.lesson.strokes[k], "#FFD27A")), trace.ink, trace.penInk);
  setupStroke(k + 1);
  // せんかき の 2もんめ は つぎ の 絵 の なまえ で よびかける（2026-11-28）
  const nextPic = !trace.lesson.char && trace.linePics && trace.linePics.pics[k + 1];
  say(traceBubble, nextPic ? lineSay(nextPic.pair) : `いいね！ つぎは ${k + 2}ばんめ`, true);
  playAnim($("mini-pet"), "bounce", 600);
}

function endTraceStroke(e) {
  if (!trace || e.pointerId !== trace.pointerId) return;
  trace.pointerId = null;
  if (!trace.finished && trace.progress > 0) {
    trace.cur.lifts += 1;
    say(traceBubble, pick(VOICE.resume));
  }
}
traceSvg.addEventListener("pointerup", endTraceStroke);
traceSvg.addEventListener("pointercancel", endTraceStroke);

function finishTrace() {
  trace.finished = true;
  trace.pointerId = null;
  const lesson = trace.lesson;
  const st = trace.stats;
  // 字 の 1かいめ・2かいめ：おなじ 字 を もういちど（すすみ・きろく・ごほうび は 3かいめ で）
  if (lesson.char && charRound < CHAR_REPEAT) {
    say(traceBubble, VOICE.again[Math.min(charRound, VOICE.again.length) - 1], true);
    playAnim($("mini-pet"), "bounce", 600);
    charRound += 1;
    setTimeout(() => { if (trace && trace.lesson === lesson && $("screen-trace").classList.contains("active")) startTrace(traceMode, true); }, 1400);
    return;
  }
  const better = recordItem(traceMode, {
    key: `${traceMode}:${lesson.char || lesson.label.replace(/<br>/g, " ／ ")}`,
    ms: Date.now() - (st.t0 || Date.now()), len: trace.lesson.strokes.length,
    acc: st.on / Math.max(1, st.on + st.off), erases: st.erases,
  });
  const done = lesson.char ? `「${lesson.char}」が かけたね！` : pick(VOICE.clear);
  say(traceBubble, better ? `${done} ${better}` : withName(done, 0.4), true);
  playAnim($("mini-pet"), "bounce", 600);

  if (lesson.review) { /* にがて れんしゅう は すすみ を かえない */ }
  else if (traceMode === "line") advanceItem("line", lesson.pair ? 2 - (progOf("line") % 2) : 1);
  else advanceItem(traceMode);   // 2もん すすむ（はんぱ な ばんごう から でも 2もんめ の つぎ へ）
  saveState();
  const type = lesson.review ? "review" : traceMode;
  reviewTarget = null;

  setTimeout(() => {
    if (lesson.char) { showWords(lesson, () => itemDone(type), senseiReview(lesson)); return; }
    itemDone(type, lesson.pair ? 2 : 1);   // せんかき は 2もん ぶん
  }, 1200);
}

// 1日の上限までは、ごほうび（おやつ 1こ）がもらえる。もらえたら その しゅるい（"food"／"water"）、もらえなければ false
// 2026-11-28 代表：まえ は みず と ごはん の 2つ を いっぺん に もらえて、すぐ レベルアップ して しまった
// → 1こ ずつ（ごはん → みず → ごはん …）に して、1セット を みじかく して もらえる 回数 を ふやした
function grantReward() {
  ensureDaily();
  const canReward = state.daily.rewards < DAILY_REWARD_LIMIT && !snackStopToday();
  let kind = false;
  if (canReward) {
    state.daily.rewards += 1;
    kind = state.nextSnack === "water" ? "water" : "food";
    state[kind] += 1;
    state.nextSnack = kind === "food" ? "water" : "food";
  }
  saveState();
  return kind;
}
const snackArt = (kind) => (kind === "water" ? makeWaterSVG() : makeFoodSVG());
// ごはん の なまえ は あいぼう ごと の 絵 に あわせる（2026-12-12：ガソリン の 絵 なのに「ごはん」と 出て いた）
const FOOD_NAMES = { animal: "おにぎり", car: "ガソリン", veggie: "おひさま" };
const snackName = (kind) => (kind === "water" ? "みず" : FOOD_NAMES[state.petType] || "ごはん");

// ごほうびの お知らせ
function showRewardModal(canReward, title = "", again) {
  if (canReward) {
    const who = callName();
    const g = growthToSay();   // まえより できるように なったこと を かならず 1つ
    showModal(snackArt(canReward), `${title}${who ? who + "、" : ""}おやつ（${snackName(canReward)}）を<br>もらったよ！<span class="growth-line">${g}</span>`, "あいぼうに あげる", () => goHome(),
      again ? "もっと やる" : "", again);
    setTimeout(() => speak(g), 400);
  } else {
    const g = growthToSay();
    setTimeout(() => speak(g), 400);
    showModal(
      `<div class="big-pet">${makePetSVG(state.petType, state.stage)}</div>`,
      snackStopToday()
        ? `きょうは たくさん あそんだね！<br>おやつは また あした<span class="growth-line">${g}</span>`
        : `きょうの ごはんは おしまい！<br>ボール や おはなしで<br>あそべるよ<span class="growth-line">${g}</span>`,
      "ホームに もどる",
      () => goHome()
    );
  }
}

/* ---------------------------------------------------------
   せんせい の ひとこと（2026-11-07 代表：「AIせんせい」の しさく）
   ・かいた 字 を みて、はなまる／◎／○ と、ほめる こと 1つ ＋ コツ 1つ（ひつよう な とき だけ）
   ・みる ところ：みち の まんなか を とおれたか（かく ごと）、とちゅう で ゆび を はなしたか、
     さいご まで ゆっくり ていねい か（さいご の 2わり の はやさ）
   ・※ いまは きまり（ルール）で みている。アプリ化 の あと に 手がき認識 の AI（ML Kit）を くみあわせる よてい
   --------------------------------------------------------- */
function senseiReview(lesson) {
  const ss = trace.sstats;
  if (!ss.length) return null;
  const acc = (x) => x.on / Math.max(1, x.on + x.off);
  const accAll = ss.reduce((a, x) => a + x.on, 0) / Math.max(1, ss.reduce((a, x) => a + x.on + x.off, 0));
  const lifts = ss.reduce((a, x) => a + x.lifts, 0);
  // さいご まで ていねい：さいご の 2わり に かけた 時間 が、ぜんたい の 1.5わり いじょう
  const careful = ss.filter((x) => x.t0 && x.t80 && x.tEnd && (x.tEnd - x.t80) >= (x.tEnd - x.t0) * 0.15).length;
  const worst = ss.length > 1 ? ss.map((x, i) => ({ i, a: acc(x) })).sort((a, b) => a.a - b.a)[0] : null;
  const best = ss.length > 1 ? ss.map((x, i) => ({ i, a: acc(x) })).sort((a, b) => b.a - a.a)[0] : null;

  const mark = accAll >= 0.9 ? "hanamaru" : accAll >= 0.7 ? "double" : "single";
  // ほめる こと（いちばん よい ところ を 1つ）
  const praises = [];
  if (accAll >= 0.9) praises.push("みち の まんなか を とおって かけたね");
  if (best && best.a >= 0.9) praises.push(`${best.i + 1}ばんめ の せん が とっても きれい`);
  if (!lifts) praises.push(ss.length > 1 ? "どの せん も いっき に かけたね" : "いっき に かけたね");
  if (careful >= Math.ceil(ss.length / 2)) praises.push("さいご まで ていねい に かけたね");
  if (!praises.length) praises.push("さいご まで かけたね");
  const praise = pick(praises.slice(0, 2));
  // コツ（はなまる じゃない とき だけ。いちばん なおすと よい ところ を 1つ）
  let tip = "";
  if (mark !== "hanamaru") {
    if (worst && acc(ss[worst.i]) < 0.7) tip = `${worst.i + 1}ばんめ の せん を ゆっくり なぞって みよう`;
    else if (lifts >= 2) tip = "ゆび を はなさずに かいて みよう";
    else tip = "こんどは みち の まんなか を ゆっくり とおって みよう";   // 2026-11-21 声 に あわせて「こんどは」
  }
  // AI が かいた 字 を よむ（ひらがな だけ。ブラウザ の なか で うごく）
  let aiLine = "";
  if (traceMode === "hira" && typeof AIReader !== "undefined" && AIReader.ready) {
    const res = AIReader.read(trace.inks.flatMap((d) => AIReader.parsePath(d)));
    trace.aiRead = res.slice(0, 3);   // たしかめ用
    if (res[0] && res[0].char === lesson.char) aiLine = `${petName()} も「${lesson.char}」って よめたよ`;   // 2026-11-21 代表：「AIせんせい」→ あいぼう の なまえ
  }
  const markHTML = mark === "hanamaru" ? HANAMARU : `<span class="sensei-mark">${mark === "double" ? "◎" : "○"}</span>`;
  const markWord = mark === "hanamaru" ? "はなまる！" : mark === "double" ? "にじゅうまる！" : "いいね！";   // 2026-11-21 代表：「まる」は 声 が さがる → いいね！（画面 の しるし は ○ の まま）
  // かいた 字 を そのまま みせる
  const inks = trace.inks.map((d) => `<path d="${d}" fill="none" stroke="#FF8A5B" stroke-width="${INK_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
  const roads = lesson.strokes.map((d) => `<path d="${d}" fill="none" stroke="#EADBC4" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
  const html = `<div class="sensei">
      <div class="sensei-paper"><svg viewBox="20 60 320 380">${roads}${inks}</svg><div class="sensei-markbox">${markHTML}</div></div>
      <div class="sensei-talk"><span class="sensei-name">せんせい</span><b>${markWord}</b><br>${praise}${aiLine ? `<br><span class="sensei-ai">${aiLine}</span>` : ""}${tip ? `<br><span class="sensei-tip">${tip}</span>` : ""}</div>
    </div>`;
  return { html, say: `${markWord} ${praise}。${aiLine ? aiLine + "。" : ""}${tip ? tip : ""}`, mark, praise, tip, aiLine };
}

// ひらがな が かけたら、その字で はじまる ことば を ならべる（さわると よみあげ）
function showWords(lesson, next, review) {
  const cards = lesson.words.map((w, i) =>
    `<button class="word-card" data-i="${i}"><span class="word-icon${[...w.icon].length > 2 ? " many" : ""}">${w.icon}</span><span class="word-text${w.en ? " en" : ""}">${w.en ? w.word.replace(new RegExp(lesson.char, "i"), (m) => `<b>${m}</b>`) : w.word.split(lesson.char).join(`<b>${lesson.char}</b>`)}</span></button>`
  ).join("");
  showModal(
    (review ? review.html : "") + `<div class="word-cards">${cards}</div>`,
    `「${lesson.char}」の ことば を さわってみよう`,
    "つぎへ",
    next
  );
  // せんせい は ひだり、ことばカード は みぎ に ならべる（たて に つむと 画面 から はみだす）
  $("modal").querySelector(".modal-card").classList.add("has-words");
  if (review) setTimeout(() => speak(review.say), 300);
  document.querySelectorAll(".word-card").forEach((b) => {
    b.onclick = () => {
      const w = lesson.words[b.dataset.i];
      if (w.en) speakEn(w.word, true);
      else if (w.voice) speakOwn(w.voice, w.word, true);   // すうじ の カード：かぞえる 声 は つかわない
      else speak(w.word, true);
      b.classList.remove("tapped"); void b.offsetWidth; b.classList.add("tapped");
    };
  });
}

$("btn-back").onclick = () => goHome();
$("btn-erase").onclick = () => {
  eraseTrace();
  say(traceBubble, "けしたよ！ ●から かいてね", true);
};

/* ---------------------------------------------------------
   5. いっしょに よもう
   ・ことばの 絵と、ひらがなの カードが ならぶ
   ・ひだりから じゅんばんに カードを さわると、1もじずつ よむ
   ・ぜんぶ さわったら、あいぼうと「せーの！」で ことば を よむ
   ・「いっしょに よんで」で、あいぼうが おてほんを よむ
   --------------------------------------------------------- */
let reading = null;
const readBubble = $("read-bubble");

function startRead() {
  const i = itemIndex("read", READS);
  const r = READS[i];
  const chars = [...r.word.replace(/ /g, "")];
  reading = { r, chars, next: 0, done: false, timers: [], t0: Date.now(), miss: 0 };
  $("read-label").textContent = `よもう ${i + 1}\u00a0/\u00a0${READS.length}`;   // 「1 / 12」の とちゅう で 折り返さない
  $("read-pet").innerHTML = makePetSVG(state.petType, state.stage, true, true);
  $("read-pic").textContent = r.icon;
  const box = $("read-tiles");
  box.innerHTML = "";
  box.classList.toggle("long", chars.length >= 5);
  box.classList.toggle("sentence", r.word.includes(" "));
  // ことば ごとに まとめて ならべる（ぶん のときは ことば の あいだが あく）
  let k = 0;
  r.word.split(" ").forEach((w) => {
    const group = document.createElement("div");
    group.className = "read-word";
    [...w].forEach((c) => {
      const idx = k++;
      const b = document.createElement("button");
      b.className = "read-tile";
      b.textContent = c;
      b.onclick = () => tapTile(idx);
      group.appendChild(b);
    });
    box.appendChild(group);
  });
  markNext();
  preloadAudio(chars.map((c) => kanaAudioId(c)));   // さわったら すぐ 鳴る ように
  showScreen("read");
  setTimeout(() => say(readBubble, "いっしょに よもう！ ひだりから さわってね", true, 3000), 300);
}

function tiles() { return [...document.querySelectorAll(".read-tile")]; }

function markNext() {
  tiles().forEach((t, k) => t.classList.toggle("next", !reading.done && k === reading.next));
}

function flash(t) { t.classList.remove("say"); void t.offsetWidth; t.classList.add("say"); }

function tapTile(k) {
  if (!reading || reading.done) return;
  const t = tiles()[k];
  if (k > reading.next) {
    reading.miss += 1;
    say(readBubble, "こっちから よもう", true);
    playAnim($("read-pet"), "bounce", 600);
    return;
  }
  speakId(kanaAudioId(reading.chars[k]), kanaVoiceChar(reading.chars[k]), true);
  flash(t);
  if (k === reading.next) {
    t.classList.add("lit");
    reading.next += 1;
    markNext();
    if (reading.next >= reading.chars.length) finishRead();
  }
}

// あいぼうが 1もじずつ ひかりながら よんで、さいごに ことば を よむ
function readAlong() {
  if (!reading) return;
  reading.timers.forEach(clearTimeout);
  reading.timers = [];
  const ts = tiles();
  ts.forEach((t, k) => reading.timers.push(setTimeout(() => { flash(t); speakId(kanaAudioId(reading.chars[k]), kanaVoiceChar(reading.chars[k])); }, 700 * k)));
  reading.timers.push(setTimeout(() => {
    say(readBubble, reading.r.word, true);
    $("read-tiles").classList.remove("wave"); void $("read-tiles").offsetWidth; $("read-tiles").classList.add("wave");
  }, 700 * ts.length + 200));
}

function finishRead() {
  reading.done = true;
  reading.timers.forEach(clearTimeout);
  recordItem("read", { key: `read:${reading.r.word}`, ms: Date.now() - reading.t0, miss: reading.miss });
  advanceItem("read");
  saveState();
  // 2026-11-22 代表：「せーの！」の あと の 間 が ながい → きまった 時間 で なく、声 が おわったら すぐ つぎ
  const r = reading;
  const here = () => reading === r && $("screen-read").classList.contains("active");   // とちゅう で もどったら やめる
  const next = (minMs, fn) => setTimeout(() => whenQuiet(() => { if (here()) fn(); }), minMs);
  setTimeout(() => {
    if (!here()) return;
    say(readBubble, "せーの！", true);
    next(450, () => {
      say(readBubble, `${r.r.word}！`, true, 2500);
      $("read-tiles").classList.add("wave");
      $("read-pic").classList.add("pop");
      playAnim($("read-pet"), "bounce", 600);
      next(700, () => {
        say(readBubble, withName(pick(VOICE.clear), 0.4), true);
        next(900, () => itemDone("read"));
      });
    });
  }, 500);
}

$("btn-read-along").onclick = () => readAlong();
$("btn-read-back").onclick = () => {
  if (reading) reading.timers.forEach(clearTimeout);
  goHome();
};

/* ---------------------------------------------------------
   6. ものがたり（じょうきゅう）
   ・えほん の ように たてがき。みぎの ぎょう から よむ
   ・もじ の みぎよこ の せん を ゆびで うえから なぞりながら よむ
   ・よめない もじ は、さわったまま とまる（または タップ）と、あいぼうが その ことば を よむ
   --------------------------------------------------------- */
let story = null;
const storyBubble = $("story-bubble");
const HELP_WAIT = 1200;  // ゆびが この時間 とまったら よんであげる

const petName = () => PET_TYPES[state.petType].name;
// {name}＝いまの あいぼう、{animal}{car}{veggie}＝それぞれの あいぼう の なまえ
// 2026-11-29 代表：ものがたり の 中 の なまえ は ひらがな（「キャロ」の 1もじ の 声 が 出なかった → 「きゃろ」）
const hiraName = (n) => String(n).replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const fillNames = (t) => t.replace(/{(\w+)}/g, (m, k) => (k === "name" ? hiraName(petName()) : (PET_TYPES[k] ? hiraName(PET_TYPES[k].name) : m)));
const storyTitle = (st) => fillNames(st.title);
const isMark = (c) => /[、。！？「」 ]/.test(c);

function startStory() {
  const st = STORIES[itemIndex("story", STORIES)];
  story = { st, page: 0, t0: Date.now(), helps: 0 };
  $("story-pet").innerHTML = makePetSVG(state.petType, state.stage, true, true);
  showScreen("story");
  renderPage();
  setTimeout(() => say(storyBubble, "みぎうえ から せんを なぞって よもう", true, 3500), 300);
}

function renderPage() {
  const page = story.st.pages[story.page];
  const text = fillNames(page.text);
  $("story-label").textContent = `${storyTitle(story.st)}　${story.page + 1}\u00a0/\u00a0${story.st.pages.length}`;
  showStoryPic(page);
  $("btn-story-next").classList.add("hidden");

  // ぎょう（たての れつ）ごとに、1もじずつ の はこ を つくる
  // 2026-11-28 代表：もじ が 画面 の 下 から はみ出して いた → れつ に 入りきらない ときは ことば の きれめ で つぎ の れつ へ
  //   （絵 は のこり の はば に なる ので、れつ が ふえる と 絵 が すこし 小さく なる）
  const box = $("story-text");
  box.innerHTML = "";
  box.style.removeProperty("--sch");
  const chars = [];       // { el, ch, word }
  const pageEl = box.closest(".story-page");
  const cs = getComputedStyle(pageEl);
  const room = pageEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const build = (chH, spH) => {
    box.innerHTML = ""; chars.length = 0;
    const maxN = Math.max(3, Math.floor((room + 1) / chH));   // 1れつ に 入る もじ の かず
    let cols = 0;
    text.split("/").forEach((line) => {
      let col = null, used = 0;
      const newCol = () => { col = document.createElement("div"); col.className = "story-col"; box.appendChild(col); used = 0; cols++; };
      newCol();
      line.split(" ").forEach((w, wi) => {
        const word = w.replace(/[、。！？「」]/g, "");
        const need = [...w].length;
        if (wi > 0) {
          if (used > 0 && used + spH / chH + need > maxN) newCol();   // つぎ の れつ へ（あいだ の すきま は いらない）
          else {
            const sp = document.createElement("span");
            sp.className = "story-ch space";
            col.appendChild(sp);
            chars.push({ el: sp, ch: " ", word: "" });
            used += spH / chH;
          }
        }
        [...w].forEach((c) => {
          if (used + 1 > maxN + 0.01) newCol();   // 1つ の ことば が 1れつ より ながい とき だけ ことば の とちゅう で かえる
          const span = document.createElement("span");
          span.className = "story-ch" + (isMark(c) ? " mark" : "");
          span.textContent = c;
          col.appendChild(span);
          chars.push({ el: span, ch: c, word });
          used += 1;
        });
      });
    });
    return cols;
  };
  // れつ が おおすぎて 絵 が せまく なる ときは、もじ を すこし 小さく
  const cols = build(40, 20);
  if (room > 0 && cols * 72 > pageEl.clientWidth * 0.6) {
    const size = Math.max(30, Math.floor((pageEl.clientWidth * 0.6 / cols) - 32));
    box.style.setProperty("--sch", size + "px");
    build(size, size / 2);
  }
  Object.assign(story, { text: text.replace(/\//g, " "), chars, progress: -1, done: false, pointerId: null, helpTimer: null, lastIdx: -1, timers: [],
    sayQ: [], saying: false, colored: -1, fingerDone: false, run: {} });
  markStoryNext();
}

/* ものがたり の 絵（2026-11-22 代表：イラスト に したい）
   ・kids-app/img/story/<おはなし の id>-p01.webp の ように ページ ばんごう で おく と、えもじ の かわり に 出る
   ・おなじ 絵 を つかう ページ は levels.js の その ページ に pic: "osanpo-p03" の ように 書く
   ・ファイル が ない ページ は いままで どおり えもじ。いちらん は docs/story-illustrations.md */
function showStoryPic(page) {
  const box = $("story-pic");
  // 2026-11-29 代表：絵 が 出る まえ に えもじ が ぱかっと 出る → えもじ は 絵 が ない と わかった とき だけ。
  // 絵 を よんで いる あいだ は まえ の ページ の 絵 を そのまま（まっしろ に しない）。はじめ の ページ は から
  if (story.page === 0 || !box.querySelector(".story-img")) box.textContent = "";
  const own = `${story.st.id}-p${String(story.page + 1).padStart(2, "0")}`;   // この ページ の ばんごう の 絵
  const name = page.pic || own;
  const pageNow = story.page, st = story.st;
  const img = new Image();
  img.className = "story-img";
  img.alt = "";
  // しゅじんこう が えらんだ あいぼう で かわる おはなし（「{name}の おさんぽ」）は、あいぼう ごと の 絵 を さがす（2026-11-28 代表）
  //   ・<なまえ>-<animal|car|veggie>.webp が あれば それ
  //   ・なまえ だけ の 絵 は こぐまん が かいて ある ので、こぐまん の とき だけ。ほか は えもじ の まま
  const pet = state.petType || "animal";
  //   ・pic で まえ の ページ の 絵 を つかう ページ でも、その ページ だけ の 絵（osanpo-p04-car など）が あれば そちら（2026-11-28）
  const names = own === name ? [name] : [own, name];
  const tries = /\{name\}/.test(st.title || "") ? [...names.map((n) => `${n}-${pet}`), ...(pet === "animal" ? names : [])] : names;
  img.onload = () => { if (story && story.st === st && story.page === pageNow) { box.textContent = ""; box.append(img); } };
  img.onerror = () => {
    tries.shift();
    if (tries.length) img.src = `img/story/${tries[0]}.webp`;
    else if (story && story.st === st && story.page === pageNow) box.textContent = page.icon;   // 絵 が ない ページ だけ えもじ
  };
  img.src = `img/story/${tries[0]}.webp`;
}

// つぎに よむ もじ に しるし
function markStoryNext() {
  story.chars.forEach((c, i) => c.el.classList.toggle("next", !story.done && i === nextReadable()));
}
function nextReadable() {
  let i = story.progress + 1;
  while (i < story.chars.length && isMark(story.chars[i].ch)) i++;
  return i;
}

// ゆびの いちに ある もじ（もじ の はこ と、その みぎの せん の あたり）
// 2026-11-22 代表：せん を なぞっても 反応 しない → 画面 の 拡大（最大 2.2ばい）・たて もち の 90ど まわし を
// もどした #app の なか の いち で くらべる（まえ は 画面 の いち で くらべて いて、せん が はんい の そと だった）
function charAt(cx, cy) {
  const [x, y] = appXY(cx, cy);
  for (let i = 0; i < story.chars.length; i++) {
    const el = story.chars[i].el;
    const [l, t] = appPos(el);
    if (x >= l - 6 && x <= l + el.offsetWidth + 34 && y >= t && y <= t + el.offsetHeight) return i;
  }
  return -1;
}
// なぞった もじ を よむ（2026-11-22 代表：せん を ひいた もじ を よむ）。きゃ など は 2もじ で 1つ の 音
const SMALL_KANA = /[ゃゅょぁぃぅぇぉャュョァィゥェォ]/;
function readStoryChar(i) {
  const c = story.chars[i];
  if (!c || isMark(c.ch) || c.ch === "ー" || SMALL_KANA.test(c.ch)) return;
  const nx = story.chars[i + 1];
  const two = nx && SMALL_KANA.test(nx.ch) ? c.ch + nx.ch : "";
  if (two && kanaAudioId(two)) { speakId(kanaAudioId(two), kanaVoiceChar(two), true); return; }
  // ことば の さいご の「は」「へ」は「わ」「え」と よむ（きょうは・あひるは・おうちへ）
  let ch = c.ch;
  const last = c.word.length > 1 && (!nx || nx.word !== c.word || isMark(nx.ch) || nx.ch === " ");
  if (last && ch === "は") ch = "わ";
  else if (last && ch === "へ") ch = "え";
  const id = kanaAudioId(ch);
  if (id) speakId(id, kanaVoiceChar(ch), true);
}

/* なぞった 字 を、声 に あわせて 1もじ ずつ じゅんばん に よむ（2026-12-10 代表：はやく なぞると 字 を とばして いた）
   ・ゆび が さき に いって も、声 は 1もじ ずつ さいご まで よむ（まえ の 声 を きらない・とばした 字 も よむ）
   ・字 の 色 は その 字 の 声 が はじまった とき に かわる
   ・ゆび が 声 より 4もじ いじょう さき に いったら、「つぎ の 字」の しるし は 声 が おいつく まで まつ
   ・ページ の さいご の 字 を よみおわって から「いいね！」と「つぎの ページ」 */
const SAY_AHEAD = 4;      // ゆび が 声 より さき に いける 字 の かず
const SAY_MIN_MS = 200;   // 1もじ の あいだ の みじかい めやす（音 なし の とき も 1もじ ずつ 色 が かわる）
const isVoiceUnit = (k) => { const c = story.chars[k]; return c && !isMark(c.ch) && c.ch !== "ー" && !SMALL_KANA.test(c.ch); };
function queueStoryVoice(from, to) {
  for (let k = from; k <= to; k++) if (isVoiceUnit(k)) story.sayQ.push(k);
  pumpStoryVoice();
}
function colorStoryTo(k) {
  // その 字 の あと の ゃ・ー も いっしょ に
  while (k + 1 < story.chars.length && (SMALL_KANA.test(story.chars[k + 1].ch) || story.chars[k + 1].ch === "ー")) k++;
  for (let j = story.colored + 1; j <= k; j++) story.chars[j].el.classList.add("read");
  story.colored = Math.max(story.colored, k);
}
function pumpStoryVoice() {
  if (story.saying) return;
  const run = story.run;
  const alive = () => story && story.run === run && $("screen-story").classList.contains("active");
  if (!story.sayQ.length) {
    if (story.fingerDone && !story.done) { colorStoryTo(story.chars.length - 1); whenQuiet(() => { if (alive() && !story.done) pageDone(); }); }
    return;
  }
  const k = story.sayQ.shift();
  story.saying = true;
  colorStoryTo(k);
  readStoryChar(k);
  const t0 = Date.now();
  whenQuiet(() => {
    if (!alive()) return;
    setTimeout(() => {
      if (!alive()) return;
      story.saying = false;
      markStoryNext();
      pumpStoryVoice();
    }, Math.max(0, SAY_MIN_MS - (Date.now() - t0)));
  });
}
const storyBusy = () => story && (story.saying || story.sayQ.length > 0);

function helpRead(i) {
  if (storyBusy()) return;   // じゅんばん に よんで いる あいだ は ことば を よまない（声 が きれる ので）
  const c = story.chars[i];
  if (!c || !c.word) return;
  speak(c.word, true);
  story.helps += 1;
  say(storyBubble, `「${c.word}」だよ`, true);
  // その ことば を ひからせる
  story.chars.forEach((o) => { if (o.word === c.word) { o.el.classList.remove("help"); void o.el.offsetWidth; o.el.classList.add("help"); } });
}

function storyPointer(e, type) {
  if (!story) return;
  if (story.done && type === "move") return;   // ページ を よみおわったら、タップ で 1もじ よむ だけ
  if (type === "down") {
    if (story.pointerId !== null) return;
    story.pointerId = e.pointerId;
    story.downAt = { x: e.clientX, y: e.clientY, t: Date.now(), progress: story.progress };
    if (story.done) { story.downAt.progress = story.chars.length; return; }
    try { $("story-text").setPointerCapture(e.pointerId); } catch (err) {}
  }
  if (e.pointerId !== story.pointerId) return;
  if (type === "up") {
    clearTimeout(story.helpTimer);
    story.pointerId = null;
    // ほとんど うごかさずに はなした → タップ（2026-11-28 代表：2かい よまれる）
    //   ・まだ せん を ひいて いない もじ：おした とき に すすんで よんだ ので、ここ では よまない
    //   ・もう せん を ひいた もじ：その もじ だけ もういちど よむ（ことば では なく 1もじ）
    const d = story.downAt;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 && Date.now() - d.t < 500) {
      let i = charAt(e.clientX, e.clientY);
      const hit = i;   // おした 字 そのもの
      if (i > 0 && SMALL_KANA.test(story.chars[i].ch)) i -= 1;   // ゃ など は まえ の 字 と いっしょ に
      // 2026-12-10 代表：しょべるん・きゃろ・ちょうちょ の「ょ」「ゃ」を おすと「しょ」が 2かい よまれた
      //   → まえ の 字 で なく、おした 小さい 字 が もう せん を ひいて あった とき だけ もういちど よむ
      if (i >= 0 && hit <= d.progress && !storyBusy()) readStoryChar(i);   // じゅんばん に よんで いる あいだ は まつ
    }
    return;
  }
  const i = charAt(e.clientX, e.clientY);
  if (i < 0) return;
  // ゆびが とまったら（おなじ もじ に いつづけたら）よんであげる
  if (i !== story.lastIdx) {
    story.lastIdx = i;
    clearTimeout(story.helpTimer);
    story.helpTimer = setTimeout(() => helpRead(i), HELP_WAIT);
  }
  // じゅんばん どおり（つぎ の もじ から 3もじ さき まで）なら すすむ
  // 2026-12-10 代表：はやく なぞると 字 を とばして いた → 色 と 声 は pumpStoryVoice が 1もじ ずつ（とばした 字 も よむ）
  //   ゆび が 声 より SAY_AHEAD もじ さき に いって いたら、声 が おいつく まで すすまない
  const ahead = story.sayQ.length + (story.saying ? 1 : 0);
  if (i > story.progress && i <= nextReadable() + 3 && ahead < SAY_AHEAD) {
    const before = story.progress;
    story.progress = i;
    queueStoryVoice(before + 1, i);
    markStoryNext();
    if (nextReadable() >= story.chars.length) { story.fingerDone = true; pumpStoryVoice(); }
  }
}
const stx = () => $("story-text");
stx().classList.add("draw-surface");   // ゆび で なぞって よむ
stx().addEventListener("pointerdown", (e) => storyPointer(e, "down"));
stx().addEventListener("pointermove", (e) => storyPointer(e, "move"));
stx().addEventListener("pointerup", (e) => storyPointer(e, "up"));
stx().addEventListener("pointercancel", (e) => storyPointer(e, "up"));

function pageDone() {
  story.done = true;
  clearTimeout(story.helpTimer);
  story.chars.forEach((c) => c.el.classList.add("read"));
  markStoryNext();
  say(storyBubble, pick(VOICE.good), true);
  playAnim($("story-pet"), "bounce", 600);
  $("story-pic").classList.remove("pop"); void $("story-pic").offsetWidth; $("story-pic").classList.add("pop");
  const last = story.page + 1 >= story.st.pages.length;
  $("btn-story-next").textContent = last ? "おしまい！" : "つぎの ページ ▶";
  $("btn-story-next").classList.remove("hidden");
}

$("btn-story-next").onclick = () => {
  if (story.page + 1 < story.st.pages.length) {
    story.page += 1;
    renderPage();
    return;
  }
  // さいごまで よめた
  recordItem("story", { key: `story:${story.st.title}`, ms: Date.now() - story.t0, helps: story.helps });
  advanceItem("story");
  saveState();
  say(storyBubble, withName("おしまい！ さいごまで よめたね！", 0.6), true);
  setTimeout(() => itemDone("story"), 1500);
};

// おてほん：あいぼうが ぶん を よみながら、もじ を じゅんばんに ひからせる
// 2026-11-28 代表：よみ と 色 が あって いない → 声 が 鳴りはじめた とき に、その 声 の ながさ に あわせて ひからせる
//   ・字 の おもさ：ふつう 1・ちいさい ゃゅょっ 0.5・、 は 間 1.5・。！？ は 間 2.5（ことば の あいだ の すきま も 0.4）
//   ・録音 が ない（声 が 出ない）とき は いままで どおり 0.28びょう ずつ
$("btn-story-along").onclick = () => {
  if (!story) return;
  story.timers.forEach(clearTimeout);
  story.timers = [];
  const st = story;
  const light = (c) => { c.el.classList.remove("help"); void c.el.offsetWidth; c.el.classList.add("help"); };
  const weightOf = (ch) => /[ゃゅょぁぃぅぇぉっャュョァィゥェォッ]/.test(ch) ? 0.5
    : /[、,]/.test(ch) ? 1.5 : /[。！？!?]/.test(ch) ? 2.5 : /\s/.test(ch) ? 0.4 : isMark(ch) ? 0.3 : 1;
  let started = false;
  const fixedPace = () => {
    if (started || story !== st) return;
    started = true;
    st.chars.filter((c) => !isMark(c.ch)).forEach((c, k) => st.timers.push(setTimeout(() => light(c), 280 * k)));
  };
  const fb = setTimeout(fixedPace, 2500);
  st.timers.push(fb);
  speak(st.text, false, { onStart: (dur, lead) => {
    if (started || story !== st) return;
    started = true;
    clearTimeout(fb);
    const total = st.chars.reduce((a, c) => a + weightOf(c.ch), 0) || 1;
    let w = 0;
    st.chars.forEach((c) => {
      const at = (lead + (w / total) * dur) * 1000;
      if (!isMark(c.ch)) st.timers.push(setTimeout(() => light(c), Math.max(0, at)));
      w += weightOf(c.ch);
    });
  } });
};
$("btn-story-back").onclick = () => {
  if (story) { story.timers.forEach(clearTimeout); clearTimeout(story.helpTimer); }
  goHome();
};

/* ---------------------------------------------------------
   7. べんきょう を えらぶ ・ セット ・ きょうの おけいこ
   ・1セット（せんかき10・ひらがな5・よみ5・ものがたり1 など）おわるごとに おやつ1こ
   ・「きょうの おけいこ」は その子に あわせた くみあわせ。ぜんぶ できたら おやつ1こ
     （すきな もの ばかり に ならないように）
   --------------------------------------------------------- */
const STUDY = {
  line:  { name: "せんかき",     icon: "〰️", set: 6, base: true,  start: () => startTrace("line"),
           sub: () => { const r = ageStageRange("line", kidBand()); const i = itemIndex("line", LEVELS);
             return r && !freeLimited("line") ? `${i - r[0] + 1} / ${r[1] - r[0] + 1}もんめ` : `${i + 1} / ${LEVELS.length}もんめ`; } },
  hira:  { name: "ひらがな",     icon: "あ",  set: 3,  base: true,  start: () => startTrace("hira"),
           sub: () => `つぎは「${HIRAGANA[itemIndex("hira", HIRAGANA)].char}」` },
  read:  { name: "いっしょに よもう", icon: "📕", set: 3, base: true, start: () => startRead(),
           sub: () => `つぎは「${READS[itemIndex("read", READS)].word}」` },
  story: { name: "ものがたり",   icon: "📖", set: 1,  base: true,  start: () => startStory(),
           sub: () => `じょうきゅう ・「${storyTitle(STORIES[itemIndex("story", STORIES)])}」` },
  kata:  { name: "カタカナ",     icon: "ア",  set: 3,  start: () => startTrace("kata"),
           sub: () => `つぎは「${KATAKANA[itemIndex("kata", KATAKANA)].char}」` },
  num:   { name: "すうじ を かく", icon: "1",  set: 3,  start: () => startTrace("num"),
           sub: () => `つぎは「${NUMBERS[itemIndex("num", NUMBERS)].char}」` },
  free:  { name: "おてほん なしで かく", icon: "✍️", set: 2, start: () => startGame("free"),
           sub: () => "AIせんせい が よんで くれるよ" },
  maze:  { name: "めいろ",       icon: "🌀", set: 2,  start: () => startGame("maze") },
  count: { name: "かず を かぞえる", icon: "🍎", set: 3, start: () => startGame("count") },
  dots:  { name: "てんつなぎ",   icon: "✏️", set: 2,  start: () => startGame("dots") },
  road:  { name: "みち つなぎ",  icon: "🛣️", set: 2,  start: () => startGame("road") },
  review: { name: "にがて れんしゅう", icon: "💪", set: 2, start: () => startReview(),
           sub: () => `「${weakItems(3).map((w) => w.char).join("」「")}」を もういちど` },
  balance: { name: "てんびん",   icon: "⚖️", set: 2,  start: () => startGame("balance") },
  clock: { name: "とけい",       icon: "🕒", set: 2,  start: () => startGame("clock") },
  // 2026-11-08 しんさく
  draw:  { name: "おえかき",     icon: "🖍️", set: 1,  start: () => startGame("draw"),
           sub: () => "2さい から ・ てくび を つかって かこう" },
  calc:  { name: "たしざん・ひきざん", icon: "➕", set: 3, start: () => startGame("calc"),
           sub: () => "おはなし で かず を かんがえる" },
  code:  { name: "おやつ とどけ", icon: "🧩", set: 2, start: () => startGame("code"),
           sub: () => "ブロック を ならべて おやつ へ" },
  // 2026-11-09 くうかん（空間把握）
  shape: { name: "かたち うつし", icon: "🔷", set: 2, start: () => startGame("shape"),
           sub: () => "おなじ かたち・かがみ で かたち を みる ちから" },
  abc:   { name: "アルファベット", icon: "A", set: 3, start: () => startTrace("abc"),
           sub: () => `つぎは「${ALPHABET[itemIndex("abc", ALPHABET)].char}」` },
  eng:   { name: "えいご の ことば", icon: "🔤", set: 3, start: () => startGame("eng"),
           sub: () => "えいご を きいて え を えらぶ" },
};
// 絵文字 の かわり に つかう アイコン（2026-11-14 代表：絵文字 は 機種 で 見え方 が ちがう ので、
// フリー素材（Twemoji・CC BY 4.0）の 絵 を kids-app/img/study-icons/<なまえ>.svg に おいて つかう。
// あ・ア・1・A（ひらがな・カタカナ・すうじ・アルファベット の サンプル文字）は 絵文字 では ないので そのまま
const STUDY_ICON_IMG = new Set([
  "line", "read", "story", "free", "maze", "count", "dots", "road",
  "review", "balance", "clock", "draw", "calc", "code", "shape", "eng",
]);
function studyIconHTML(type, cls) {
  const t = STUDY[type];
  if (STUDY_ICON_IMG.has(type)) return `<img class="${cls} study-icon-img" src="img/study-icons/${type}.svg" alt="">`;
  return `<span class="${cls}${/^[ぁ-んァ-ンA-Z0-9]$/.test(t.icon) ? " study-icon-text" : ""}">${t.icon}</span>`;
}
/* ---------------------------------------------------------
   にがて を みつける
   ・おなじ 字 の まえ の けっか（state.last）を みて、はみだし が おおい／けしゴム が おおい／
     ほか の 字 より ずっと じかん が かかった 字 を「にがて」に する
   ・つぎ に じょうず に かけたら state.last が かわるので、しぜん に にがて から はずれる
   --------------------------------------------------------- */
function weakItems(max = 3) {
  const list = [];
  const byMode = {};
  for (const [key, r] of Object.entries(state.last)) {
    const [mode, char] = key.split(":");
    if (!MODE_NAME[mode] || !r) continue;
    (byMode[mode] = byMode[mode] || []).push(r.ms || 0);
    list.push({ key, mode, char, r });
  }
  const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)] || 0; };
  const med = {};
  for (const m in byMode) med[m] = median(byMode[m]);
  return list.map((x) => {
    const reasons = [];
    let score = 0;
    if (typeof x.r.acc === "number" && x.r.acc < 0.75) { score += (0.75 - x.r.acc) * 4 + 0.5; reasons.push("はみだし が おおい"); }
    if ((x.r.erases || 0) >= 2) { score += 0.4 + x.r.erases * 0.1; reasons.push("なんども けした"); }
    if (med[x.mode] && x.r.ms > med[x.mode] * 1.8 && byMode[x.mode].length >= 4) { score += 0.4; reasons.push("じかん が かかった"); }
    return { ...x, score, reasons };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, max);
}
function startReview() {
  // おけいこ の なか なら その日 の リスト、そうでなければ いま の にがて
  const step = inCourse ? courseStep() : null;
  const keys = step && step.type === "review" ? step.keys : weakItems(3).map((w) => w.key);
  if (!keys.length) { goHome(); return; }
  const k = keys[((step ? step.done : state.sets.review) || 0) % keys.length];
  const [mode, char] = k.split(":");
  reviewTarget = { mode, char };
  startTrace(mode);
}

const TRIAL_TYPES = ["draw", "calc", "code", "abc", "eng", "shape", "free", "kata", "num", "maze", "count", "balance", "dots", "road", "clock"];
let inCourse = false;   // いま「きょうの おけいこ」で やっているか

function startType(type) {
  if (needRest()) { showRest(() => STUDY[type].start()); return; }
  STUDY[type].start();
}

/* その子に あわせて きょうの おけいこ を つくる（2026-11-12 代表：年れい ごと に・親 が えらべる）
   ・中身 は 年れい ごと の おすすめ（course-presets.js の COURSE_BANDS）。保護者メニュー で 年れい を えらぶ
   ・さらに 保護者メニュー の「中身を変える」で、その 子 だけ の 中身 に できる（state.coursePlan.steps）
   ・字 を ひととおり おえた 子 は 自動 で つぎ へ：せんかき は かず を はんぶん／ひらがな → カタカナ／よもう → ものがたり
   ・にがて が あれば、字 の れんしゅう の あと に 1〜2こ（2026-11-07 代表）
   ・fun が ON なら さいご に、ためしの あそび の うち いちばん やっていない もの を 1こ（おたのしみ） */
function coursePlan() {
  const p = state.coursePlan || {};
  const band = courseBand(p.band);
  return { band, steps: p.steps || band.steps, fun: typeof p.fun === "boolean" ? p.fun : band.fun, custom: !!p.steps || typeof p.fun === "boolean" };
}
function buildCourse() {
  const plan = coursePlan();
  const steps = plan.steps.filter(([t, n]) => STUDY[t] && n > 0).map(([type, count]) => {
    if (type === "line" && state.level >= LEVELS.length) return { type, count: Math.max(1, Math.ceil(count / 2)) };
    if (type === "hira" && state.hiraLevel >= HIRAGANA.length) return { type: "kata", count };
    if (type === "read" && state.readLevel >= READS.length) return { type: "story", count: 1 };
    return { type, count };
  });
  const weak = Plan.can("review") ? weakItems(2) : [];
  const lastWrite = steps.map((x) => ["line", "hira", "kata", "num", "abc"].includes(x.type)).lastIndexOf(true);
  if (weak.length && lastWrite >= 0) steps.splice(lastWrite + 1, 0, { type: "review", count: weak.length, keys: weak.map((w) => w.key) });
  if (plan.fun) {
    const fun = TRIAL_TYPES.filter((t) => !steps.some((x) => x.type === t))
      .sort((a, b) => (state.played[a] || 0) - (state.played[b] || 0))[0];
    if (fun) steps.push({ type: fun, count: 1, fun: true });
  }
  if (!steps.length) steps.push({ type: "line", count: 5 });
  return steps.map((x) => ({ ...x, done: 0 }));
}
// 設定 を かえたら、きょう の おけいこ を つくりなおす（もう やった ぶん は のこす）
function rebuildCourseToday() {
  const old = state.course && state.course.date === todayKey() ? state.course : null;
  const steps = buildCourse();
  if (old) steps.forEach((x) => { const o = old.steps.find((y) => y.type === x.type); if (o) x.done = Math.min(o.done, x.count); });
  state.course = { date: todayKey(), steps, rewarded: old ? old.rewarded : false };
  saveState();
}

function ensureCourse() {
  if (!state.course || state.course.date !== todayKey()) {
    state.course = { date: todayKey(), steps: buildCourse(), rewarded: false };
    saveState();
  }
  return state.course;
}
const courseStep = () => ensureCourse().steps.find((x) => x.done < x.count);

function startCourse() {
  const step = courseStep();
  if (!step) {
    showModal(`<div class="big-pet">${makePetSVG(state.petType, state.stage)}</div>`,
      "きょうの おけいこ は<br>ぜんぶ できたよ！<br>また あした ね", "ホームに もどる", () => goHome());
    return;
  }
  inCourse = true;
  startType(step.type);
}

// 1こ おわった（どの しゅるい からも ここに くる）
// がんばり カレンダー と きょう の きろく に つける
function markDay(courseDone = false) {
  const k = todayKey();
  const d = state.days[k] || (state.days[k] = { n: 0, c: false });
  if (courseDone) d.c = true; else d.n += 1;
}
function itemDone(type, n = 1) {
  state.played[type] = (state.played[type] || 0) + n;
  ensureDaily().log[type] = (state.daily.log[type] || 0) + n;
  markDay();
  if (inCourse) { courseItemDone(type, n); return; }

  const size = STUDY[type].set;
  state.sets[type] = Math.min(size, (state.sets[type] || 0) + n);
  if (state.sets[type] >= size) {
    state.sets[type] = 0;
    const can = grantReward();
    showRewardModal(can, `${STUDY[type].name} 1セット できた！<br>`, () => startType(type));
    return;
  }
  saveState();
  const left = size - state.sets[type];
  showModal(starsArt(state.sets[type], size), `できた！<br>あと ${left}こ で おやつ`, "つぎへ", () => startType(type),
    "ホームに もどる", () => goHome());
}

function courseItemDone(type, n = 1) {
  const c = ensureCourse();
  const step = courseStep();
  if (step && step.type === type) step.done = Math.min(step.count, step.done + n);
  saveState();
  const next = courseStep();
  if (!next) {
    inCourse = false;
    if (!c.rewarded) {
      // 2026-12-12 代表：さいご まで やったら みち の 画面 で あいぼう が たからばこ まで すすみ、ぱかっと ひらいて とくべつ な おやつ
      c.rewarded = true;
      grantSpecial();
      markDay(true);
      openCourse({ from: c.steps.indexOf(step), finish: true });
    } else goHome();
    return;
  }
  const total = c.steps.reduce((a, x) => a + x.count, 0);
  const done = c.steps.reduce((a, x) => a + x.done, 0);
  // 1つ の あそび が おわる ごと に おやつ 1こ（2026-11-28 代表：もらえる 回数 を ふやす）
  let snack = false;
  if (next !== step && step && !step.snack) { step.snack = true; snack = grantReward(); }
  // 1つ の あそび が おわった：みち の 画面 に もどって、あいぼう が つぎ の マス へ あるく（2026-12-12 代表）
  if (next !== step) { inCourse = false; openCourse({ from: c.steps.indexOf(step), snack }); return; }
  const msg = next !== step
    ? `${STUDY[step.type].name} おわり！${snack ? `<br>おやつ（${snackName(snack)}）を もらったよ！` : ""}<br>つぎは ${STUDY[next.type].name}${next.fun ? "（おたのしみ）" : ""}`
    : `できた！<br>${STUDY[next.type].name} あと ${next.count - next.done}こ`;
  showModal((snack ? snackArt(snack) : "") + starsArt(done, total), msg, "つづける", () => startType(next.type),
    "ひとやすみ", () => { inCourse = false; goHome(); });
}

// すすみぐあい を ほし で みせる（おおいときは バー）
function starsArt(done, total) {
  if (total <= 10) {
    return `<div class="stars">${Array.from({ length: total }, (_, i) => `<span class="${i < done ? "on" : ""}">★</span>`).join("")}</div>`;
  }
  return `<div class="progress-bar"><span style="width:${Math.round(done / total * 100)}%"></span></div><div class="progress-num">${done} / ${total}</div>`;
}

function renderStudyMenu() {
  inCourse = false;
  const c = ensureCourse();
  $("course-steps").innerHTML = c.steps.map((x) =>
    `<span class="course-chip ${x.done >= x.count ? "done" : ""}">${STUDY[x.type].name}${x.fun ? "（おたのしみ）" : ""} ${x.done}/${x.count}</span>`).join("");
  const allDone = !courseStep();
  $("course-sub").textContent = allDone ? "ぜんぶ できた！ また あした" : "1つ おわる ごと に おやつ 1こ";
  $("study-course").classList.toggle("done", allDone);

  // 1まい の タイル：大きな アイコン と なまえ。おやつ まで の のこり は ●（ぬれた ぶん が できた かず）
  const tile = (type, cls) => {
    const t = STUDY[type];
    const done = (state.sets[type] || 0) % t.set;
    const pips = t.set <= 10 ? `<span class="study-pips">${"●".repeat(done)}${"○".repeat(t.set - done)}</span>` : "";
    return `<button class="study-tile ${cls}${Plan.can(type) ? "" : " plan-off"}" data-type="${type}">
      ${isNew(type) ? `<span class="new-badge">NEW</span>` : ""}${!Plan.can(type) ? lockIcon() : ""}
      ${studyIconHTML(type, "study-icon")}
      <span class="study-name">${t.name}</span>${pips}</button>`;
  };
  // にがて れんしゅう は 苦手 な 字 が ある とき だけ。無料 は いつも 灰色 で 見せる（2026-11-24 代表：有料 で できる こと を 見せる）
  const base = (weakItems(1).length || !Plan.can("review") ? ["review"] : []).concat(Object.keys(STUDY).filter((k) => STUDY[k].base));
  const all = base.map((k) => tile(k, "base")).concat(TRIAL_TYPES.map((k) => tile(k, "trial")));
  const grid = $("study-grid");
  grid.style.setProperty("--cols", Math.ceil(all.length / 4));
  grid.innerHTML = all.join("");
  const r = latestRelease();
  $("study-release").textContent = r ? `🎁 ${r.label} の しんさく ${r.count}こ` : "";
  grid.querySelectorAll(".study-tile[data-type]").forEach((b) => {
    b.onclick = () => { inCourse = false; openStudy(b.dataset.type); };
  });
  showScreen("study");
}
$("btn-study").onclick = () => renderStudyMenu();
$("btn-course").onclick = () => openCourse();   // 2026-12-11：ホーム から 1タップ で おけいこ
$("btn-study-back").onclick = () => goHome();
$("study-course").onclick = () => openCourse();

/* ---------------------------------------------------------
   8. できるように なったこと（2026-11-07 代表：かならず 書く＆言う）
   ・1もん ごとに はやさ・まっすぐさ・けしゴム・まちがい・おたすけ を きろく
   ・「きょう」と「まえに やった ひ」を くらべて、よく なった こと だけ を ことば に する
   ・よく なった こと が なくても、あたらしく できた こと や つみかさね を かならず 1つ 出す
   --------------------------------------------------------- */
const TRACE_TYPES = ["line", "hira", "kata", "num", "abc"];
const GAME_TYPES = ["maze", "count", "balance", "dots", "road", "clock", "draw", "calc", "code", "eng", "shape"];

// 1もん おわった とき に よぶ。おなじ もんだい の まえ の けっか より よければ ひとこと を かえす
function recordItem(type, r) {
  const day = todayKey();
  const all = state.stats[day] || (state.stats[day] = {});
  const t = all[type] || (all[type] = { n: 0, ms: 0, acc: 0, accN: 0, era: 0, miss: 0, helps: 0 });
  t.n += 1;
  t.ms += Math.min(r.ms || 0, 10 * 60000) / (r.len || 1);   // 1かく あたり
  if (typeof r.acc === "number") { t.acc += r.acc; t.accN += 1; }
  t.era += r.erases || 0;
  t.miss += r.miss || 0;
  t.helps += r.helps || 0;
  // あたらしく できた もの
  if (r.key && !state.firsts[r.key]) state.firsts[r.key] = day;
  // おなじ もんだい の まえ の けっか と くらべる
  let better = "";
  const prev = r.key && state.last[r.key];
  if (prev && TRACE_TYPES.includes(type)) {
    if (typeof r.acc === "number" && r.acc >= prev.acc + 0.05) better = "まえより まっすぐ かけたね！";
    else if (r.ms && prev.ms && r.ms <= prev.ms * 0.85) better = "まえより はやく かけたね！";
    else if ((r.erases || 0) < (prev.erases || 0)) better = "まえより けしゴム が へったね！";
  }
  if (r.key) state.last[r.key] = { acc: r.acc, ms: r.ms, erases: r.erases || 0, miss: r.miss || 0, helps: r.helps || 0 };
  // 30日 より まえ の きろく は けす
  const keys = Object.keys(state.stats);
  if (keys.length > 30) keys.sort((a, b) => dayNum(a) - dayNum(b)).slice(0, keys.length - 30).forEach((k) => delete state.stats[k]);
  saveState();
  return better;
}
const dayNum = (k) => { const [y, m, d] = k.split("-").map(Number); return y * 10000 + m * 100 + d; };

// きょう より まえ で、その しゅるい を やった いちばん ちかい ひ
function prevStat(type) {
  const today = dayNum(todayKey());
  const days = Object.keys(state.stats).filter((k) => dayNum(k) < today && state.stats[k][type])
    .sort((a, b) => dayNum(b) - dayNum(a));
  return days.length ? state.stats[days[0]][type] : null;
}
const avg = (t, k, n = t.n) => (n ? t[k] / n : 0);

// きょう の「できるように なったこと」の いちらん（さいご は かならず 1つ ある）
function growthList() {
  const out = [];
  const today = state.stats[todayKey()] || {};
  const name = (type) => (STUDY[type] ? STUDY[type].name : type);
  for (const [type, t] of Object.entries(today)) {
    const p = prevStat(type);
    if (!p) continue;
    const nm = name(type);
    if (TRACE_TYPES.includes(type)) {
      const verb = type === "line" ? "まっすぐ ひけるように" : "はみださないで かけるように";
      if (t.accN && p.accN && avg(t, "acc", t.accN) >= avg(p, "acc", p.accN) + 0.03) out.push({ text: `${nm}：まえより ${verb} なったね`, p: [nm, type === "line" ? "前よりまっすぐ引けるようになりました" : "前よりはみ出さずに書けるようになりました"] });
      if (avg(t, "ms") <= avg(p, "ms") * 0.9) out.push({ text: `${nm}：まえより はやく かけるように なったね`, p: [nm, "前より速く書けるようになりました"] });
      if (avg(p, "era") > 0 && avg(t, "era") < avg(p, "era")) out.push({ text: `${nm}：けしゴム を つかう のが へったね`, p: [nm, "消しゴムを使う回数が減りました"] });
    } else if (type === "read" || type === "story") {
      if (avg(t, "ms") <= avg(p, "ms") * 0.9) out.push({ text: `${nm}：まえより すらすら よめるように なったね`, p: [nm, "前よりすらすら読めるようになりました"] });
      if (avg(p, "helps") > 0 && avg(t, "helps") < avg(p, "helps")) out.push({ text: `${nm}：ひとりで よめる ことば が ふえたね`, p: [nm, "ひとりで読めることばが増えました"] });
      if (avg(p, "miss") > 0 && avg(t, "miss") < avg(p, "miss")) out.push({ text: `${nm}：じゅんばん に よめるように なったね`, p: [nm, "順番どおりに読めるようになりました"] });
    } else {
      if (avg(t, "ms") <= avg(p, "ms") * 0.9) out.push({ text: `${nm}：まえより はやく できるように なったね`, p: [nm, "前より速くできるようになりました"] });
      if (avg(p, "miss") > 0 && avg(t, "miss") < avg(p, "miss")) out.push({ text: `${nm}：まえより まちがい が へったね`, p: [nm, "前よりまちがいが減りました"] });
    }
    if (t.n > p.n) out.push({ text: `${nm}：まえより たくさん できたね（${p.n}こ → ${t.n}こ）`, p: [nm, `前回より多く取り組みました（${p.n}問 → ${t.n}問）`] });
  }
  // あたらしく できた もじ
  const day = todayKey();
  const newChars = Object.entries(state.firsts).filter(([k, d]) => d === day && /^(hira|kata|num|abc):/.test(k)).map(([k]) => k.split(":")[1]);
  if (newChars.length) out.push({ text: `あたらしく「${newChars.slice(-3).join("」「")}」が かけるように なったね`, p: ["新しく書けた字", newChars.join("　")] });
  const newWords = Object.entries(state.firsts).filter(([k, d]) => d === day && k.startsWith("read:")).map(([k]) => k.slice(5));
  if (newWords.length) out.push({ text: `あたらしく「${newWords[newWords.length - 1]}」が よめるように なったね`, p: ["新しく読めたことば", `「${newWords.slice(-3).join("」「")}」`] });
  const newTypes = Object.keys(today).filter((t) => !prevStat(t) && Object.keys(state.stats).length > 1);
  newTypes.forEach((t) => out.push({ text: `はじめて ${name(t)} が できたね`, p: [name(t), "はじめて取り組みました"] }));
  // かならず 1つ：つみかさね
  if (!out.length) {
    const chars = Object.keys(state.firsts).filter((k) => /^(hira|kata|num|abc):/.test(k)).length;
    const playedDays = Object.values(state.days).filter((r) => r.n).length;
    if (chars) out.push({ text: `ぜんぶ で ${chars}この もじ が かけるように なったよ`, p: ["これまで", `全部で${chars}字が書けるようになりました`] });
    else if (playedDays > 1) out.push({ text: playedDays <= 10 ? `${countWord(playedDays, "にち")} も がんばってるね` : "まいにち がんばってるね！",   // 2026-11-21 代表：ふつか・みっか と ただしく よむ。11日 から は「まいにち」
       p: ["これまで", `${playedDays}日続けて取り組んでいます`] });
    else out.push({ text: "はじめて の べんきょう、できたね", p: ["", "はじめての学習ができました"] });
  }
  return out;
}
// あいぼう が いう ひとこと（おなじ ことば が つづかない ように まわす）
function growthToSay() {
  const list = growthList();
  const d = ensureDaily();
  d.said = d.said || [];
  const fresh = list.find((x) => !d.said.includes(x.text)) || list[0];
  d.said.push(fresh.text);
  saveState();
  // 「せんかき：〜」の かたち を、はなしことば に
  const [head, body] = fresh.text.includes("：") ? fresh.text.split("：") : ["", fresh.text];
  return head ? `${head}、${body}！` : `${body}！`;
}

/* ---------------------------------------------------------
   9. おうち の ひと へ の 週 の レポート（2026-11-07 代表）
   ・さいきん 7日 と、その まえ の 7日 を くらべる
   ・できるように なったこと／よく やった もの／にがて と おうち で できる こと／ひとこと
   ・ぜんぶ 端末 の なか の きろく から つくる（外 には 送らない）
   --------------------------------------------------------- */
function dayKeyOf(offset) {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function weekSum(from) {   // from 日 まえ から 7日 ぶん
  const keys = [];
  for (let i = from; i < from + 7; i++) keys.push(dayKeyOf(i));
  return sumDays(keys);
}
// 日 の しるし（"2026-11-26"）の ならび の きろく を たす（週 の レポート・トライアル の まとめ）
function sumDays(keys) {
  const out = { days: 0, ms: 0, n: 0, types: {}, keys: [...keys] };
  for (const k of keys) {
    const d = state.days[k];
    if (d && d.n) out.days += 1;
    if (d && d.ms) out.ms += d.ms;
    const st = state.stats[k] || {};
    for (const [type, t] of Object.entries(st)) {
      const a = out.types[type] || (out.types[type] = { n: 0, ms: 0, acc: 0, accN: 0, era: 0, miss: 0, helps: 0 });
      for (const f of Object.keys(a)) a[f] += t[f] || 0;
      out.n += t.n;
    }
  }
  return out;
}
// prev → now で よく なった こと（[見出し, 中身]）。くらべる もの が なければ 出さない
function growRows(now, prev) {
  const name = (t) => (STUDY[t] ? STUDY[t].name : t);
  const grow = [];
  for (const [type, t] of Object.entries(now.types)) {
    const p = prev.types[type];
    if (!p || !p.n || !t.n) continue;
    const nm = name(type);
    if (t.accN && p.accN && t.acc / t.accN >= p.acc / p.accN + 0.03)
      grow.push([nm, `はみださずになぞれた割合　${Math.round(p.acc / p.accN * 100)}% → <b>${Math.round(t.acc / t.accN * 100)}%</b>`]);
    if (t.ms / t.n <= (p.ms / p.n) * 0.9)
      grow.push([nm, `1問にかかる時間　${Math.round(p.ms / p.n / 1000)}秒 → <b>${Math.round(t.ms / t.n / 1000)}秒</b>`]);
    if (p.miss / p.n > 0 && t.miss / t.n < p.miss / p.n) grow.push([nm, "まちがいが減りました"]);
    if (p.helps / p.n > 0 && t.helps / t.n < p.helps / p.n) grow.push([nm, "ひとりで読めることばが増えました"]);
    if (p.era / p.n > 0 && t.era / t.n < p.era / p.n) grow.push([nm, "消しゴムを使う回数が減りました"]);
  }
  return grow;
}
// keys の あいだ に はじめて できた 字・ことば
function firstsIn(keys) {
  const newKeys = Object.entries(state.firsts).filter(([, d]) => keys.includes(d)).map(([k]) => k);
  return {
    chars: newKeys.filter((k) => /^(hira|kata|num|abc):/.test(k)).map((k) => k.split(":")[1]),
    words: newKeys.filter((k) => k.startsWith("read:")).map((k) => k.slice(5)),
    all: newKeys.length,
  };
}
const charChips = (chars, max = 12) => `<span class="rep-chars">${chars.slice(0, max).map((c) => `<i>${c}</i>`).join("")}</span>${chars.length > max ? `ほか${chars.length - max}字` : ""}`;
// 保護者 むけ の 文 を、ことば の きれめ だけ で 改行 させる（2026-11-08 代表：へんな ところ で 改行 される）
// ・CSS の word-break: keep-all で 字 の とちゅう の 改行 を とめ、ここ で 入れた <wbr> の ところ だけ で 改行 する
// ・きれめ：ひらがな の あと に 漢字・数字・「 が くる ところ、、。・）」→ の あと
function jpBreaks(html) {
  return html.replace(/(^|>)([^<]+)/g, (m, open, text) => open + text
    .replace(/([ぁ-ゖー])(?=[一-龯々0-9０-９「（A-Za-z])/g, "$1<wbr>")
    .replace(/([、。・）」→　])/g, "$1<wbr>"));
}
function weeklyReport() {
  // 2026-11-08：保護者 が 読む ので、ふつう の 文（わかちがき の スペース なし）。スペース の ところ で へんに 改行 されない ように
  const now = weekSum(0), prev = weekSum(7);
  const name = (t) => (STUDY[t] ? STUDY[t].name : t);
  const who = callName() || "お子さま";
  const grow = growRows(now, prev);   // [見出し, 中身]
  const { chars: newChars, words: newWords } = firstsIn(now.keys);
  if (newChars.length) grow.push(["新しく書けた字", charChips(newChars)]);
  if (newWords.length) grow.push(["新しく読めたことば", `${newWords.length}つ（「${newWords.slice(-3).join("」「")}」など）`]);
  if (now.days > prev.days && prev.days) grow.push(["勉強した日", `${prev.days}日 → <b>${now.days}日</b>に増えました`]);
  if (!grow.length) grow.push(["", now.n ? `今週は${now.n}問に取り組みました。続けていることが、いちばんの成長です` : "今週はまだ記録がありません"]);

  const top = Object.entries(now.types).sort((a, b) => b[1].n - a[1].n).slice(0, 3);
  const weak = weakItems(3);
  const hiraDone = Object.keys(state.firsts).filter((k) => k.startsWith("hira:")).length;
  const REASON = { "はみだし が おおい": "はみ出しが多い", "なんども けした": "何度も消した", "じかん が かかった": "時間がかかった" };

  // ひとこと（きまり で えらぶ）
  const tips = [];
  if (now.days <= 2) tips.push("1日5分でも、毎日さわると字がしっかり身につきます。あいぼうのごはんの時間を決めるのもおすすめです。");
  if (weak.length) tips.push(`にがてな「${weak.map((w) => w.char).join("」「")}」は、おうちで大人がゆっくり書いて見せ、指でなぞってもらうと覚えやすくなります。`);
  const kinds = Object.keys(now.types).length;
  if (kinds === 1) tips.push("ひとつのあそびがお気に入りのようです。「きょうの おけいこ」で、ほかの種類にもふれられます。");
  if (now.ms / 60000 > 150) tips.push("今週はたくさんあそびました。目を休める時間もとってあげてください。");
  if (!tips.length) tips.push("この調子です！ できたところを、いっしょにほめてあげてください。");

  const card = (title, body) => `<section class="rep-card"><h3>${title}</h3>${body}</section>`;
  const rows = (a) => `<dl class="rep-rows">${a.map(([k, v]) => `<div>${k ? `<dt>${k}</dt>` : ""}<dd>${v}</dd></div>`).join("")}</dl>`;
  const ps = (a) => a.map((x) => `<p>${x}</p>`).join("");
  const was = (b, unit) => b ? `<span class="rep-prev">先週 ${b}${unit}</span>` : `<span class="rep-prev">&nbsp;</span>`;
  return `
    <p class="rep-lead">${who}の最近7日間のようす</p>
    <div class="rep-nums">
      <div><span class="rep-k">勉強した日</span><b>${now.days}</b>日${was(prev.days, "日")}</div>
      <div><span class="rep-k">遊んだ時間</span><b>${Math.round(now.ms / 60000)}</b>分${was(Math.round(prev.ms / 60000), "分")}</div>
      <div><span class="rep-k">取り組んだ数</span><b>${now.n}</b>問${was(prev.n, "問")}</div>
    </div>
    ${card("🌱 できるようになったこと", rows(grow))}
    ${card("⭐ よくやったもの", top.length ? rows(top.map(([t, x]) => [name(t), `${x.n}問`])) : "<p>まだありません</p>")}
    ${card("💪 にがてと、おうちでできること", weak.length ? rows(weak.map((w) => [`${MODE_NAME[w.mode]}「${w.char}」`, w.reasons.map((r) => REASON[r] || r).join("・")])) + "<p class=\"rep-note\">「きょうの おけいこ」に自動で入れて練習します。</p>" : "<p>いまは特にありません</p>")}
    ${card("💬 ひとこと", ps(tips))}
    <p class="rep-note">ひらがな：46字のうち${hiraDone}字を書きました。記録はこの端末の中だけにあり、外には送っていません。</p>`;
}
const weeklyReportHTML = () => jpBreaks(weeklyReport());
function showReport() {
  $("parent-menu").classList.add("hidden");
  $("report-body").innerHTML = weeklyReportHTML();
  showScreen("report");
}

/* ---------------------------------------------------------
   9-2. トライアル の まとめ「3日間のようす」（2026-11-26 代表：トライアル を 3日 に。続けたい・続けさせたい と 思える 画面）
   ・トライアル の 日 の きろく だけ で つくる（外 には 送らない）
   ・① 数字 ② 1日め と さいご の 日 を くらべて できるように なった こと ③ 夢中 に なった あそび
     ④ あいぼう の 育ち ⑤ 続けると この子 に できる こと（この子 の きろく から）⑥ 無料 でも できる こと（せめない・正直 に）
   ・最終日 は 保護者メニュー・料金 の 画面 から、おわった あと は ひらいた とき に あいぼう が「おうちの ひとに みせてね」
   --------------------------------------------------------- */
function trialDayKeys() {
  const rec = Plan.load();
  if (typeof rec.trialStart !== "number") return [];
  const keys = [], start = new Date(rec.trialStart), today = todayKey();
  for (let i = 0; i < Plan.TRIAL_DAYS; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const k = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    keys.push(k);
    if (k === today) break;
  }
  return keys;
}
function trialSummary() {
  const keys = trialDayKeys();
  const sum = sumDays(keys);
  const who = callName() || "お子さま";
  const studied = keys.filter((k) => (state.days[k] || {}).n);
  const ended = Plan.current() === "free";
  const name = (t) => (STUDY[t] ? STUDY[t].name : t);
  const card = (title, body, cls = "") => `<section class="rep-card ${cls}"><h3>${title}</h3>${body}</section>`;
  const rows = (a) => `<dl class="rep-rows">${a.map(([k, v]) => `<div>${k ? `<dt>${k}</dt>` : ""}<dd>${v}</dd></div>`).join("")}</dl>`;

  // ② できるように なった こと：さいしょ に やった 日 → さいご に やった 日
  const grow = studied.length >= 2 ? growRows(sumDays([studied[studied.length - 1]]), sumDays([studied[0]])) : [];
  const f = firstsIn(keys);
  if (f.chars.length) grow.unshift(["新しく書けた字", charChips(f.chars)]);
  if (f.words.length) grow.push(["新しく読めたことば", `${f.words.length}つ（「${f.words.slice(-3).join("」「")}」など）`]);
  const kinds = Object.keys(sum.types).length;
  if (kinds >= 2) grow.splice(Math.min(grow.length, 4), 0, ["ためした遊び", `<b>${kinds}種類</b>の遊びにふれました`]);
  grow.splice(5);   // 長く なりすぎない ように（字 が さいしょ）
  if (!grow.length) grow.push(["", sum.n ? `${sum.n}問に取り組みました。毎日少しずつさわることが、いちばんの成長です` : "まだ記録がありません。きょう5分だけでも遊んでみてください"]);

  // ③ 夢中 に なった あそび
  const top = Object.entries(sum.types).sort((a, b) => b[1].n - a[1].n).slice(0, 3);

  // ⑤ 続けると（この子 の きろく から）
  const nextList = [];
  const hiraDone = Object.keys(state.firsts).filter((k) => k.startsWith("hira:")).length;
  if (hiraDone < 46) nextList.push(["ひらがな", `いま${hiraDone}字 → <b>46字ぜんぶ</b>まで、書き順つきで進めます`]);
  const pet = state.petType ? PET_TYPES[state.petType] : null;
  if (pet) nextList.push([`あいぼう（${pet.name}）`, state.stage >= MAX_STAGE ? "レベル10まで育ちました！ ほかの2体も育てられます"
    : `いまレベル${state.stage} → <b>レベル10</b>まで育ちます（無料プランはレベル5まで）`]);
  const weak = weakItems(2);
  if (weak.length) nextList.push(["にがて練習", `にがての「${weak.map((w) => w.char).join("」「")}」を、きょうのおけいこで自動で練習します`]);
  nextList.push(["週のレポート", "毎週、できるようになったことを数字でお届けします"]);
  nextList.push(["毎月の新作", "新しい遊びが毎月5つ、あいぼうも毎月1体ずつ増えます（きょうだい3人・端末5台まで）"]);

  const P = Plan.PRICES;
  const perDay = Math.round(P.monthly / 30);
  const html = `
    <div class="rep-nums trial-nums">
      <div><span class="rep-k">遊んだ日</span><b>${sum.days}</b>/${keys.length ? Plan.TRIAL_DAYS : 0}日</div>
      <div><span class="rep-k">遊んだ時間</span><b>${Math.round(sum.ms / 60000)}</b>分</div>
      <div><span class="rep-k">取り組んだ数</span><b>${sum.n}</b>問</div>
    </div>
    ${card("🌱 3日間でできるようになったこと", rows(grow), "trial-grow")}
    ${top.length ? card("⭐ 夢中になった遊び", rows(top.map(([t, x]) => [name(t), `${x.n}問`]))) : ""}
    ${card(`🔓 続けると、${who}は`, rows(nextList), "trial-next")}
    ${card("💴 料金", `<p>月額 <b>${yen(P.monthly)}円</b>（1日あたり約${perDay}円）／ 年額 <b>${yen(P.yearly)}円</b>（2か月分おトク）。税込・いつでも解約できます。</p>`)}
    ${card("🌼 無料プランでも", `<p>それぞれの遊びの最初のステージは、ずっと遊べます。あいぼうと記録は消えません。あとから有料にしても、続きから始められます。</p>`)}
    <p class="rep-note">記録はこの端末の中だけにあり、外には送っていません。${hasSiblings() ? "きょうだいのようすは、保護者メニューで子どもを切りかえると見られます。" : ""}</p>`;

  // ひだり：あいぼう と レベル の のび
  const snap = Plan.load().trialSnap;
  const petNote = !pet ? "" : snap && snap.pet === state.petType && snap.stage < state.stage
    ? `${pet.name}　レベル${snap.stage} → <b>${state.stage}</b>` : `${pet.name}　レベル<b>${state.stage}</b>`;
  return {
    lead: `${who}の${Plan.TRIAL_DAYS}日間のようす${ended ? "（トライアルは終わりました）" : `（トライアル あと${Plan.daysLeft()}日）`}`,
    html, petNote, ended,
  };
}
function showTrialSummary() {
  $("parent-menu").classList.add("hidden");
  $("plan-modal").classList.add("hidden");
  const t = trialSummary();
  $("trial-lead").textContent = t.lead;
  $("trial-body").innerHTML = jpBreaks(t.html);
  $("trial-pet").innerHTML = state.petType ? makePetSVG(state.petType, state.stage) : "";
  $("trial-pet-note").innerHTML = t.petNote;
  $("trial-buy").textContent = t.ended ? "有料プランで続ける" : "有料プランを見る";
  $("trial-free").textContent = t.ended ? "無料プランで続ける" : "もどる";
  const rec = Plan.load();
  if (t.ended && !rec.trialSummarySeen) { rec.trialSummarySeen = true; Plan.save(rec); }
  Track.track("trial_summary", { s: t.ended ? 1 : 0 });
  showScreen("trial");
}
$("trial-buy").onclick = () => openPlanModal("trialEnd");
$("trial-free").onclick = () => goHome();

/* ---------------------------------------------------------
   保護者メニュー：歯車を2秒長押しでデータをリセット
   （子どもが間違えて押しても消えないように長押しにしています）
   --------------------------------------------------------- */
// はぐるま（.parent-gate）を 2びょう ながおし で ひらく。おしている あいだ わっか が たまる
document.querySelectorAll(".parent-gate").forEach((btn) => {
  let timer = null;
  const stop = () => { clearTimeout(timer); btn.classList.remove("holding"); };
  let opened = false;
  // iPhone は ながおし を「とくべつな そうさ」と うけとり、そのあと の 1タップ目 を すてて しまう。
  // 指 が ふれた しゅんかん に それを とめる（タップ の 処理 は 下の pointerup で じぶんで する）
  btn.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  btn.addEventListener("pointerdown", () => {
    opened = false;
    btn.classList.add("holding");
    timer = setTimeout(() => { stop(); opened = true; openGate(); }, 2000);
  });
  ["pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, stop));
  // ちょっと さわった だけ なら、ながおし の ヒント を 出す
  btn.addEventListener("pointerup", () => {
    const wasHolding = btn.classList.contains("holding");
    stop();
    if (opened || !wasHolding) return;
    const h = $("gate-hint");
    h.classList.remove("hidden");
    clearTimeout(h._t);
    h._t = setTimeout(() => h.classList.add("hidden"), 2200);
  });
});
// カギ の ボタン は 指 が ふれた しゅんかん に うごかす（iPhone で 1タップ目 が すてられても 入るように）。
// キーボード で おしたとき（click の detail が 0）も うごく
function onTap(el, fn) {
  el.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); fn(); });
  el.addEventListener("click", (e) => { if (e.detail === 0) fn(); });
}

/* 保護者のカギ：ながおし のあと かけざん に正解したら 保護者メニュー。
   まちがえたら 別の問題に かえる（あてずっぽう を くりかえさせない）。数字は よみあげない */
let gateQ = null, gateIn = "";
function newGateQuestion() {
  gateQ = window.ParentGate.makeGateQuestion();
  gateIn = "";
  $("gate-question").textContent = gateQ.text;
  $("gate-input").textContent = "";
}
let gateAfter = null;
function openGate(after) {
  gateAfter = typeof after === "function" ? after : null;
  newGateQuestion();
  $("gate-error").classList.add("hidden");
  $("gate-modal").classList.remove("hidden");
}
document.querySelectorAll(".gate-key[data-key]").forEach((k) => {
  onTap(k, () => {
    if (gateIn.length >= 2) return;
    gateIn += k.dataset.key;
    $("gate-input").textContent = gateIn;
  });
});
onTap($("gate-del"), () => { gateIn = gateIn.slice(0, -1); $("gate-input").textContent = gateIn; });
let gateWrong = { wrong: 0, lockUntil: 0 };  // とじても のこる（とじて ひらきなおしても リセットしない）
onTap($("gate-ok"), () => {
  const PG = window.ParentGate, err = $("gate-error");
  if (PG.isLocked(gateWrong, Date.now())) {
    err.textContent = "しばらく まってから もう一度どうぞ";
    err.classList.remove("hidden");
    return;
  }
  if (PG.checkGateAnswer(gateQ, gateIn)) {
    gateWrong = { wrong: 0, lockUntil: 0 };
    // 2026-12-06 代表：OK を おした 指 の「あと から くる クリック」が、下 に 出た 保護者メニュー の
    // 「データをすべて消す」に 当たって 確認 が 出た → 0.6秒 だけ クリック を すてる
    const swallow = (e) => { if (e.detail > 0) { e.stopPropagation(); e.preventDefault(); } };
    document.addEventListener("click", swallow, true);
    setTimeout(() => document.removeEventListener("click", swallow, true), 600);
    $("gate-modal").classList.add("hidden");
    const next = gateAfter; gateAfter = null;
    (next || openParentMenu)();
  } else {
    gateWrong = PG.registerWrong(gateWrong, Date.now());
    err.textContent = PG.isLocked(gateWrong, Date.now())
      ? "3回まちがえました。30秒たってから もう一度どうぞ" : "ちがいます。もう一度どうぞ";
    err.classList.remove("hidden");
    newGateQuestion();
  }
});
$("gate-close").onclick = () => $("gate-modal").classList.add("hidden");

// 感想フォーム（代表が Google フォームを作ったら URL を入れる。空のあいだは ボタンを出さない）
const FEEDBACK_URL = "https://docs.google.com/forms/d/e/1FAIpQLSfcUNZ2oCO5owYlCpuJOX5DVbhiSPrJ2mr5kQS-IjkbaSd7DA/viewform";
if (FEEDBACK_URL) {
  $("parent-feedback").classList.remove("hidden");
  $("parent-feedback").onclick = () => window.open(FEEDBACK_URL, "_blank", "noopener");
}

function openParentMenu() {
  const left = rewardsLeftToday();
  $("parent-info").textContent = snackStopToday()
    ? `遊ぶ時間の目安の2倍遊んだので、今日のおやつはおしまいです（また明日）`
    : `今日のごほうび：あと${left}回（1日${DAILY_REWARD_LIMIT}回まで。レベルアップは1日1回まで。目安の時間の2倍遊ぶと、その日のおやつはおしまい）`;
  renderParentKids();
  renderPlanNote();
  $("parent-name").value = state.child.name || "";
  $("parent-suffix").value = state.child.suffix || "";
  $("parent-limit").value = String(state.playLimit);
  renderParentCourse();
  const d = ensureDaily();
  const mins = Math.round(d.playMs / 60000);
  const log = Object.entries(d.log).map(([t, n]) => `${STUDY[t] ? STUDY[t].name : t} ${n}問`).join("・");
  $("parent-today").innerHTML = jpBreaks(`<b>今日の記録</b>　${mins}分<br>${log ? log : "まだ学習していません"}`);
  const gl = growthList();
  $("parent-growth").innerHTML = jpBreaks(`<b>前よりできるようになったこと</b><dl class="rep-rows">${gl.map((x) => { const [k, v] = x.p || ["", x.text]; return `<div>${k ? `<dt>${k}</dt>` : ""}<dd>${v}</dd></div>`; }).join("")}</dl>`);
  $("parent-menu").classList.remove("hidden");
}
$("parent-report").onclick = () => (Plan.can("weeklyReport") ? showReport() : openPlanModal("report"));
$("btn-report-back").onclick = () => goHome();
$("parent-close").onclick = () => {
  $("parent-menu").classList.add("hidden");
  // 2026-11-26 代表：保護者メニュー で きょうだい を 足して もどっても「だれが あそぶ？」に 出なかった → 閉じたら 出しなおす
  renderKidBadge();
  if (currentScreenIs("select")) renderKidPicker();
};
$("parent-reward").onclick = () => {
  // 試してもらうとき用：きょうの回数を 0 にもどす
  ensureDaily();
  state.daily.rewards = 0;
  saveState();
  $("parent-menu").classList.add("hidden");
};
// 保護者メニュー：きょうだい（3人まで）。タブ で 子ども を えらぶ と、その下 の 設定（お名前・おけいこ・時間）は その子 の もの に なる
function renderParentKids() {
  const box = $("parent-kids");
  box.innerHTML = "";
  family.kids.forEach((k, i) => {
    const s = peekKid(k.id);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "kid-tab" + (k.id === family.cur ? " current" : "");
    b.textContent = kidLabel(s, i);
    b.onclick = () => { if (i >= Plan.limits().kids) { openPlanModal("kid"); return; } switchKid(k.id); openParentMenu(); };
    box.appendChild(b);
  });
  if (family.kids.length < MAX_KIDS) {
    const add = document.createElement("button");
    add.type = "button";
    add.className = "kid-tab kid-add";
    const canAdd = family.kids.length < Plan.limits().kids;
    add.textContent = canAdd ? "＋ きょうだいを足す" : "＋ きょうだいを足す（有料）";
    add.onclick = () => {
      if (!canAdd) { openPlanModal("kid"); return; }
      addKid(); openParentMenu(); setTimeout(() => $("parent-name").focus(), 50);
    };
    box.appendChild(add);
  }
  $("parent-kid-remove").classList.toggle("hidden", !hasSiblings());
}
$("parent-kid-remove").onclick = () => {
  const i = family.kids.findIndex((k) => k.id === family.cur);
  if (!confirm(`【保護者の方へ】「${kidLabel(state, i)}」の記録とあいぼうを消しますか？（元に戻せません）`)) return;
  removeKid(family.cur);
  openParentMenu();
};

$("parent-wipe").onclick = () => {
  if (confirm("【保護者の方へ】データをすべて消して、最初からやり直しますか？（きょうだい全員の記録が消えます。元に戻せません）")) {
    family.kids.forEach((k) => { if (k.id !== "k1") { try { localStorage.removeItem(kidKey(k.id)); } catch (e) {} } });
    family = { kids: [{ id: "k1" }], cur: "k1" };
    saveFamily();
    state = defaultState();
    saveState();
    $("parent-menu").classList.add("hidden");
    renderSelect();
  }
};

/* 記録 を とっておく・もどす（2026-11-21 代表：記録 が 消えて リセット に ならない ように）
   この アプリ の 記録（家族 の 一覧 と 子ども ごと の 記録）を 1つ の ファイル に する。外 には 送らない */
const BACKUP_AT_KEY = "bunyu-backup-at";
const isAppKey = (k) => k === FAMILY_KEY || k === SAVE_KEY || k.startsWith(SAVE_KEY + "-");
function backupLastText() {
  let at = null;
  try { at = localStorage.getItem(BACKUP_AT_KEY); } catch (e) {}
  if (!at) return "まだ一度もとっておいていません。";
  const d = new Date(at);
  return `最後にとっておいた日：${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}
$("parent-backup").onclick = () => {
  $("backup-last").textContent = backupLastText();
  $("backup-msg").textContent = "";
  $("backup-modal").classList.remove("hidden");
};
$("backup-close").onclick = () => $("backup-modal").classList.add("hidden");
$("backup-save").onclick = async () => {
  saveState(); saveFamily();
  const data = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isAppKey(k)) data[k] = localStorage.getItem(k); } } catch (e) {}
  const now = new Date();
  const json = JSON.stringify({ app: "bunyu", version: 1, savedAt: now.toISOString(), data });
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const name = `bunyu-kiroku-${ymd}.json`;
  const file = new File([json], name, { type: "application/json" });
  let ok = false;
  try {
    // iPhone・Android：「ファイルに保存」などを えらべる 画面 を だす
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "ぶにゅう の 記録" });
      ok = true;
    }
  } catch (e) {
    if (e && e.name === "AbortError") { $("backup-msg").textContent = "やめました。"; return; }
  }
  if (!ok) {
    // パソコン など：ダウンロード
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  try { localStorage.setItem(BACKUP_AT_KEY, now.toISOString()); } catch (e) {}
  $("backup-last").textContent = backupLastText();
  $("backup-msg").textContent = `「${name}」をとっておきました。「ファイル」アプリなどに保存してください。`;
};
$("backup-load").onclick = () => { $("backup-file").value = ""; $("backup-file").click(); };
$("backup-file").onchange = async () => {
  const f = $("backup-file").files[0];
  if (!f) return;
  let b;
  try { b = JSON.parse(await f.text()); } catch (e) { b = null; }
  if (!b || b.app !== "bunyu" || !b.data || typeof b.data !== "object" || !Object.keys(b.data).some(isAppKey)) {
    $("backup-msg").textContent = "このファイルは、ぶにゅうの記録ではないようです。";
    return;
  }
  const d = new Date(b.savedAt);
  const when = isNaN(d) ? "" : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日の`;
  if (!confirm(`【保護者の方へ】${when}記録にもどしますか？\n今の記録（きょうだい全員）は、このファイルの記録に置きかわります。`)) return;
  try {
    const old = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isAppKey(k)) old.push(k); }
    window.__restoring = true;
    old.forEach((k) => localStorage.removeItem(k));
    Object.entries(b.data).forEach(([k, v]) => { if (isAppKey(k) && typeof v === "string") localStorage.setItem(k, v); });
  } catch (e) {
    window.__restoring = false;
    $("backup-msg").textContent = "もどせませんでした。もう一度ためしてください。";
    return;
  }
  location.reload();   // よみなおして、もどした 記録 で はじめる
};

// 保護者メニュー：おなまえ・あそぶ 時間
$("parent-name").addEventListener("change", () => {
  state.child.name = $("parent-name").value.replace(/\s/g, "").slice(0, 8);
  $("parent-name").value = state.child.name;
  saveState();
  renderParentKids();
});
$("parent-suffix").addEventListener("change", () => { state.child.suffix = $("parent-suffix").value; saveState(); renderParentKids(); });
$("parent-limit").addEventListener("change", () => { state.playLimit = Number($("parent-limit").value); saveState(); });

/* 今日のおけいこ の 設定（2026-11-12 代表）
   ・年齢 を えらぶ と その おすすめ（course-presets.js）に なる（その 子 だけ の 中身 は リセット）
   ・「中身を見る・変える」で 1つずつ ＋／− できる。足した じゅん に やる */
const stepsText = (steps) => steps.filter(([t, n]) => STUDY[t] && n > 0).map(([t, n]) => `${STUDY[t].name}${n}`).join("・");
function renderParentCourse() {
  const plan = coursePlan();
  $("parent-band").innerHTML = COURSE_BANDS.map((b) => `<option value="${b.id}">${b.label}</option>`).join("");
  $("parent-band").value = plan.band.id;
  $("parent-course-now").innerHTML = jpBreaks(`${plan.custom ? "この子用に変えた中身" : "おすすめ"}：${stepsText(plan.steps)}${plan.fun ? "・おたのしみ1" : ""}`)
    + `<br>${state.coursePlan && state.coursePlan.band ? "遊びの難しさも、この年齢に合わせます" : "年齢を選ぶと、遊びの難しさも年齢に合わせます"}`;
}
$("parent-band").addEventListener("change", () => {
  state.coursePlan = { band: $("parent-band").value };
  rebuildCourseToday();
  renderParentCourse();
});
let courseEdit = null;   // { steps: [[type, n]], fun }
const COURSE_EDIT_TYPES = () => Object.keys(STUDY).filter((t) => t !== "review");
const stepOf = (t) => (t === "line" ? 5 : 1);
function renderCourseEdit() {
  const plan = coursePlan();
  $("course-edit-band").innerHTML = jpBreaks(`年齢のめやす：${plan.band.label}。数字は1日の問題の数です。0にすると入りません。足した順に進みます。`);
  $("course-edit-grid").innerHTML = COURSE_EDIT_TYPES().map((t) => {
    const i = courseEdit.steps.findIndex(([x]) => x === t);
    const n = i >= 0 ? courseEdit.steps[i][1] : 0;
    return `<div class="course-edit-item ${n ? "on" : ""}" data-type="${t}">
      ${n ? `<span class="course-edit-order">${i + 1}</span>` : ""}
      <span class="course-edit-name">${studyIconHTML(t, "course-edit-icon")}${STUDY[t].name}</span>
      <span class="course-edit-step"><button type="button" data-d="-1">−</button><b>${n}</b><button type="button" data-d="1">＋</button></span></div>`;
  }).join("");
  $("course-edit-fun").checked = courseEdit.fun;
  const total = courseEdit.steps.reduce((a, [, n]) => a + n, 0) + (courseEdit.fun ? 1 : 0);
  $("course-edit-total").textContent = `合計 ${total}問`;
}
$("parent-course-edit").onclick = () => {
  if (!Plan.can("courseEdit")) { openPlanModal("course"); return; }
  const plan = coursePlan();
  courseEdit = { steps: plan.steps.map(([t, n]) => [t, n]), fun: plan.fun };
  renderCourseEdit();
  $("course-modal").classList.remove("hidden");
};
$("course-edit-grid").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-d]");
  if (!b) return;
  const t = b.closest(".course-edit-item").dataset.type;
  const i = courseEdit.steps.findIndex(([x]) => x === t);
  const n = Math.max(0, Math.min(30, (i >= 0 ? courseEdit.steps[i][1] : 0) + Number(b.dataset.d) * stepOf(t)));
  if (i >= 0 && n === 0) courseEdit.steps.splice(i, 1);
  else if (i >= 0) courseEdit.steps[i][1] = n;
  else if (n > 0) courseEdit.steps.push([t, n]);
  renderCourseEdit();
});
$("course-edit-fun").addEventListener("change", () => { courseEdit.fun = $("course-edit-fun").checked; renderCourseEdit(); });
$("course-edit-reset").onclick = () => {
  const b = coursePlan().band;
  courseEdit = { steps: b.steps.map(([t, n]) => [t, n]), fun: b.fun };
  renderCourseEdit();
};
$("course-edit-ok").onclick = () => {
  const b = coursePlan().band;
  const same = JSON.stringify(courseEdit.steps) === JSON.stringify(b.steps) && courseEdit.fun === b.fun;
  state.coursePlan = same ? { band: b.id } : { band: b.id, steps: courseEdit.steps, fun: courseEdit.fun };
  rebuildCourseToday();
  renderParentCourse();
  $("course-modal").classList.add("hidden");
};
$("parent-name-try").onclick = () => {
  state.child.name = $("parent-name").value.replace(/\s/g, "").slice(0, 8);
  saveState();
  // 「だいすき！」は あいぼう ごと の 声。その あいぼう の 録音 が まだ なら、なまえ だけ を 録音 で よむ（2026-11-20）
  const n = callName(), love = `${n}、だいすき！`;
  speak(!n ? "おなまえ が はいって いないよ" : recordedIds(love) ? love : n);
};

/* ---------------------------------------------------------
   あそぶ 時間の めやす（やめどき）
   ・アプリを ひらいて いる あいだ だけ 時間を かぞえる
   ・めやす を こえたら、つぎ の べんきょう を はじめる まえ に「ひとやすみ しよう」
     （むりやり とめない。「もうすこし」で 10分 のばせる）
   --------------------------------------------------------- */
const TICK = 15000;
setInterval(() => {
  if (document.visibilityState !== "visible" || !state.petType) return;
  ensureDaily().playMs += TICK;
  const dk = state.days[todayKey()] || (state.days[todayKey()] = { n: 0, c: false });
  dk.ms = (dk.ms || 0) + TICK;   // 週 の レポート 用
  if (state.daily.playMs % 60000 === 0) saveState();
}, TICK);
function needRest() {
  if (!state.playLimit) return false;
  const d = ensureDaily();
  return d.playMs >= state.playLimit * 60000 && d.playMs >= (d.restAt || 0);
}
// めやす の 2ばい ちかく あそんだ ら、あいぼう が ねむく なる（2026-11-27 代表：やめどき を あいぼう が つたえる）
function sleepyNow() {
  return !!state.playLimit && ensureDaily().playMs >= state.playLimit * 2 * 60000;
}
function showRest(onMore) {
  const d = ensureDaily();
  const who = callName();
  const g = growthToSay();
  if (sleepyNow()) {
    // ねむい あいぼう：目 を とじて Zzz。「もうすこし」も のこす（むりやり とめない）
    const text = `${who ? who + "、" : ""}ふわぁ… ねむいよ〜<br>きょうは たくさん がんばったね！<br>おやすみ しようね<span class="growth-line">${g}</span>`;
    speak(`${who ? who + "、" : ""}ふわぁ… ねむいよ〜 きょうは たくさん がんばったね！ ${g} おやすみ しようね`);
    showModal(`<div class="big-pet sleepy sleeping">${makePetSVG(state.petType, state.stage)}<span class="zzz" aria-hidden="true"><i>Z</i><i>z</i><i>z</i></span></div>`, text, "おやすみ する",
      () => { inCourse = false; goHome(); },
      "もうすこし やる", () => { d.restAt = d.playMs + 10 * 60000; saveState(); onMore(); });
    setPetFace($("modal-art"), "blink");
    return;
  }
  const text = `${who ? who + "、" : ""}きょうは たくさん がんばったね！<br>そろそろ ひとやすみ しよう<span class="growth-line">${g}</span>`;
  speak(`${who ? who + "、" : ""}きょうは たくさん がんばったね！ ${g} そろそろ ひとやすみ しよう`);
  showModal(`<div class="big-pet sleepy">${makePetSVG(state.petType, state.stage)}</div>`, text, "ホームに もどる",
    () => { inCourse = false; goHome(); },
    "もうすこし やる", () => { d.restAt = d.playMs + 10 * 60000; saveState(); onMore(); });
}

/* ---------------------------------------------------------
   がんばり カレンダー：べんきょう した 日 に はなまる
   ・「きょうの おけいこ」ぜんぶ できた 日 は ほし つき
   --------------------------------------------------------- */
let calMonth = null;   // { y, m }
const HANAMARU = (() => {
  // ふちが なみなみ の まる ＋ まんなか の うずまき（てがき ふう）
  let d = "";
  const N = 10, R = 20, r = 16;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, b = ((i + 0.5) / N) * Math.PI * 2;
    const x = 24 + Math.cos(a) * r, y = 24 + Math.sin(a) * r;
    d += i === 0 ? `M${x.toFixed(1)} ${y.toFixed(1)}` : ` Q${(24 + Math.cos(b - Math.PI / N) * R * 1.12).toFixed(1)} ${(24 + Math.sin(b - Math.PI / N) * R * 1.12).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `<svg viewBox="0 0 48 48" class="hanamaru"><path d="${d}" fill="none" stroke="#E8604C" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M24 24 m-3 0 a3 3 0 1 1 6 0 a6 6 0 1 1 -12 0 a9 9 0 1 1 18 0" fill="none" stroke="#E8604C" stroke-width="2.4" stroke-linecap="round"/></svg>`;
})();
function renderCalendar() {
  const now = new Date();
  if (!calMonth) calMonth = { y: now.getFullYear(), m: now.getMonth() };
  const { y, m } = calMonth;
  $("cal-title").textContent = `${m + 1}がつ`;
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  let html = ["にち", "げつ", "か", "すい", "もく", "きん", "ど"].map((w, i) => `<div class="cal-week ${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${w}</div>`).join("");
  for (let i = 0; i < first; i++) html += `<div class="cal-cell empty"></div>`;
  let count = 0;
  const streakDays = new Set(calWelcome ? studyStreak().keys : []);
  for (let d = 1; d <= days; d++) {
    const rec = state.days[`${y}-${m + 1}-${d}`];
    const isToday = y === now.getFullYear() && m === now.getMonth() && d === now.getDate();
    if (rec && rec.n) count += 1;
    html += `<div class="cal-cell ${isToday ? "today" : ""} ${streakDays.has(`${y}-${m + 1}-${d}`) ? "streak" : ""}"><span class="cal-day">${d}</span>${rec && rec.n ? HANAMARU : ""}${rec && rec.c ? `<span class="cal-star">★</span>` : ""}</div>`;
  }
  $("cal-grid").innerHTML = html;
  const who = callName();
  $("cal-sum").textContent = count ? `${who ? who + "、" : ""}${m + 1}がつ は ${count}にち がんばったね！` : "べんきょう した ひ に はなまる が つくよ";
}
$("btn-calendar").onclick = () => {
  calMonth = null;
  renderCalendar();
  showScreen("calendar");
  const n = Object.values(state.days).filter((r) => r.n).length;
  if (n) setTimeout(() => speak($("cal-sum").textContent), 300);
};
$("btn-cal-back").onclick = () => { if (calWelcome) endDayWelcome(); else goHome(); };

/* ---------------------------------------------------------
   その日 はじめて ひらいた とき（2026-11-24 代表）
   きょうだい が いる とき：だれが あそぶ？ → カレンダー → あいぼう を えらぶ
   ひとり の とき：カレンダー → あいぼう を えらぶ
   カレンダー では なまえ を よんで、なんにち つづけて がんばって いるか を ほめる。
   べんきょう した 日 が まだ 1日 も ない 子・あいぼう を まだ えらんで いない 子 は カレンダー を とばす
   --------------------------------------------------------- */
let calWelcome = false;      // いま「きょう はじめて」の カレンダー を 出して いる
let welcomeMsg = "";         // まだ 声 に して いない あいさつ（iPhone は さいしょ の タップ まで 音 が 出ない）
let userTapped = false;
document.addEventListener("pointerdown", () => { userTapped = true; }, true);

// きのう まで（きょう も やって いれば きょう まで）なんにち つづけて べんきょう したか
function studyStreak() {
  const keys = [];
  let i = (state.days[dayKeyOf(0)] || {}).n ? 0 : 1;
  while ((state.days[dayKeyOf(i)] || {}).n) { keys.push(dayKeyOf(i)); i++; }
  return { n: keys.length, keys };
}
function needDayWelcome() {
  return !!state.petType && state.openDay !== todayKey() && Object.values(state.days || {}).some((r) => r && r.n);
}
function startOpen() {
  if (hasSiblings()) { renderWho(); return; }
  afterKid();
}
function afterKid() {
  if (needDayWelcome()) { showDayWelcome(); return; }
  state.openDay = todayKey(); saveState();
  renderSelect();
}
// だれが あそぶ？ だけ の 画面（あいぼう の カード は かくす）
function renderWho() {
  renderSelect();
  $("screen-select").classList.add("who-only");
  if (userTapped) speak("だれが あそぶ？", true);
}
function dayWelcomeText() {
  const who = callName();
  const h = new Date().getHours();
  const greet = h < 10 ? "おはよう" : h < 17 ? "こんにちは" : "こんばんは";
  const { n } = studyStreak();
  const head = `${who ? who + "、" : ""}${greet}！`;
  // 2026-11-24：声 は 部品（あいさつ＋〇にち つづけて＋すごい！…）。32にち から は「ずっと」（録音 は 31にち まで）
  if (n > 31) return `${head} ずっと つづけて がんばってるね！ すごすぎる！ きょうも いっしょに やろう`;
  if (n >= 7) return `${head} ${n}にち も つづけて がんばってるね！ すごすぎる！ きょうも いっしょに やろう`;
  if (n >= 2) return `${head} ${n}にち つづけて がんばってるね！ すごい！ きょうも いっしょに やろう`;
  if (n === 1) return `${head} きのうも がんばったね！ きょうも やったら 2にち つづけて だよ`;
  return `${head} また あえて うれしいな！ きょうも いっしょに がんばろう`;
}
function showDayWelcome() {
  state.openDay = todayKey(); saveState();
  calWelcome = true;
  justOpened = false;   // あいぼう を えらんだ あと の「おはよう」は もう いわない（「おかえり」に する）
  calMonth = null;
  renderCalendar();
  welcomeMsg = dayWelcomeText();
  $("cal-sum").textContent = welcomeMsg;
  // まだ 音 が 出せない（さいしょ の タップ まえ）とき は「さわってね」を そえる
  if (!userTapped) $("cal-sum").insertAdjacentHTML("beforeend", `<span id="cal-tap-hint" class="cal-tap-hint">👆 がめんを さわると きこえるよ</span>`);
  $("btn-cal-go").classList.remove("hidden");
  $("screen-calendar").classList.add("welcome");
  showScreen("calendar");
  if (userTapped) { setTimeout(() => speak(welcomeMsg), 300); welcomeMsg = ""; }
}
function endDayWelcome() {
  calWelcome = false; welcomeMsg = "";
  $("btn-cal-go").classList.add("hidden");
  $("screen-calendar").classList.remove("welcome");
  renderSelect();
}
$("btn-cal-go").onclick = () => {
  // まだ 音 が 出せなかった（タップ まえ）ときは、さいしょ の タップ で あいさつ を きかせる
  if (welcomeMsg) { const t = welcomeMsg; welcomeMsg = ""; speak(t, true); const h = $("cal-tap-hint"); if (h) h.remove(); return; }
  endDayWelcome();
};
// 画面 の どこ を さわって も あいさつ を よむ（2026-11-24 代表：つぎへ を おさなくて も）。
// iPhone の まわした 画面 では pointer が とどかない こと が ある ので touchend・click でも うける
function speakWelcomeNow(e) {
  if (!welcomeMsg || !calWelcome || e.target.closest("#btn-cal-go")) return;
  const t = welcomeMsg; welcomeMsg = ""; speak(t, true);
  const h = $("cal-tap-hint"); if (h) h.remove();
}
["touchend", "pointerup", "click"].forEach((t) => document.addEventListener(t, speakWelcomeNow, true));
// アプリ を ひらいた まま 日 を こえた（つぎ の 朝 ホーム画面 から もどった）とき も、はじめ から
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !state.openDay || state.openDay === todayKey()) return;
  if (!$("parent-menu").classList.contains("hidden")) return;
  $("modal").classList.add("hidden");
  justOpened = true;
  startOpen();
});
$("btn-cal-prev").onclick = () => { calMonth.m -= 1; if (calMonth.m < 0) { calMonth.m = 11; calMonth.y -= 1; } renderCalendar(); };
$("btn-cal-next").onclick = () => { calMonth.m += 1; if (calMonth.m > 11) { calMonth.m = 0; calMonth.y += 1; } renderCalendar(); };

/* ---------------------------------------------------------
   はじめに
   --------------------------------------------------------- */
$("icon-water").innerHTML = makeWaterSVG();
document.querySelectorAll("[data-icon]").forEach((e) => { e.innerHTML = UI_ICONS[e.dataset.icon]; });
$("icon-food").innerHTML = makeFoodSVG();
$("icon-special").innerHTML = makeSpecialSVG();

// 長押しメニューやダブルタップ拡大を防ぐ
document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

// ひらいたら さいしょ は いつも あいぼう を えらぶ 画面（2026-11-12 代表）。あいさつ は えらんだ とき
// その日 はじめて なら（きょうだい → ）カレンダー → あいぼう（2026-11-24 代表）
startOpen();

// オフラインでも動くようにする（サービスワーカー）
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").then((reg) => {
      // アプリ に もどって きた とき も 新しい 版 が ないか 見る（2026-12-12 代表：Android で 新しい 版 が 出なかった。
      // ホーム画面 の アプリ は とじた つもり でも うしろ で ひらいた まま の ことが あり、よみなおさない）
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => {});
  });
  // 新しい 版 に かわったら 1かい だけ よみなおす。あそんで いる とちゅう は きらない よう に、
  // あいぼう を えらぶ 画面 に いる とき か、つぎ に その 画面 に もどった とき・アプリ に もどって きた とき
  const hadSw = !!navigator.serviceWorker.controller;
  let swNew = false, swReloaded = false;
  const swReload = () => { if (swNew && !swReloaded) { swReloaded = true; location.reload(); } };
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadSw) return;   // はじめて ひらいた とき は よみなおさない
    swNew = true;
    if ($("screen-select").classList.contains("active")) swReload();
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") swReload(); });
  window.swReloadOnSelect = swReload;
}

// 保護者 画面 の うごかない 文 も、ことば の きれめ で 改行（jpBreaks）
document.querySelectorAll("#parent-menu .parent-note, #parent-menu .parent-credit, #gate-modal .parent-info").forEach((el) => { el.innerHTML = jpBreaks(el.innerHTML); });
