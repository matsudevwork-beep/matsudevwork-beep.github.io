// プラン（無料／トライアル／有料）の判定のテスト。実行：node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const P0 = require("../kids-app/plan.js");
// 下の テスト は 無料プランを 始めた あと（live）の 判定 を みる
const P = { ...P0, planOf: (r, n, o = {}) => P0.planOf(r, n, { live: true, ...o }) };

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 1);

test("何もなければ 無料", () => {
  assert.strictEqual(P.planOf({}, NOW), "free");
});

test("トライアルは 3日間だけ、すぎたら 無料に もどる", () => {
  const rec = { trialStart: NOW };
  assert.strictEqual(P.TRIAL_DAYS, 3);
  assert.strictEqual(P.planOf(rec, NOW + 2 * DAY), "trial");
  assert.strictEqual(P.planOf(rec, NOW + 3 * DAY - 1), "trial");
  assert.strictEqual(P.planOf(rec, NOW + 3 * DAY), "free");
  assert.strictEqual(P.trialDaysLeft(rec, NOW + 0.5 * DAY), 3);
  assert.strictEqual(P.trialDaysLeft(rec, NOW + 2.5 * DAY), 1);
  assert.strictEqual(P.trialDaysLeft(rec, NOW + 4 * DAY), 0);
});

test("トライアルは 1台で 1回だけ", () => {
  const rec = {};
  assert.strictEqual(P.startTrial(rec, NOW), true);
  assert.strictEqual(P.startTrial(rec, NOW + 30 * DAY), false);
  assert.strictEqual(rec.trialStart, NOW);
});

test("有料の しるし が 期限内なら 有料（トライアルより 強い）", () => {
  const rec = { trialStart: NOW, paid: { until: NOW + 40 * DAY } };
  assert.strictEqual(P.planOf(rec, NOW + 1 * DAY), "paid");
  assert.strictEqual(P.planOf(rec, NOW + 41 * DAY), "free");
});

test("開発用の切りかえは localhost のときだけ きく", () => {
  const rec = { devPlan: "paid" };
  assert.strictEqual(P.planOf(rec, NOW, { dev: false }), "free");
  assert.strictEqual(P.planOf(rec, NOW, { dev: true }), "paid");
  assert.strictEqual(P.planOf({ devPlan: "zzz" }, NOW, { dev: true }), "free");
  assert.strictEqual(P.isDevHost("localhost"), true);
  assert.strictEqual(P.isDevHost("127.0.0.1"), true);
  assert.strictEqual(P.isDevHost("bunyu.pages.dev"), false);
  assert.strictEqual(P.isDevHost("localhost.evil.com"), false);
});

test("上限：無料は 子ども1人・あいぼう1体・レベル5、有料とトライアルは 3・3・10", () => {
  assert.deepStrictEqual(
    [P.limitsOf("free").kids, P.limitsOf("free").pets, P.limitsOf("free").maxStage, P.limitsOf("free").offline],
    [1, 1, 5, false]);
  for (const p of ["trial", "paid"]) {
    const l = P.limitsOf(p);
    assert.deepStrictEqual([l.kids, l.pets, l.maxStage, l.offline], [3, 3, 10, true]);
  }
});

test("値段は 1か所に まとまっている", () => {
  assert.deepStrictEqual(P.PRICES, { monthly: 780, yearly: 7800, founderMonthly: 580, founderYearly: 5800, founderSeats: 50 });
});

test("19ジャンル ぜんぶに ステージ1 の はんい が ある", () => {
  const types = ["line", "read", "story", "draw", "hira", "kata", "num", "maze", "clock", "calc", "code",
    "abc", "eng", "shape", "free", "count", "balance", "dots", "road"];
  assert.strictEqual(types.length, 19);
  for (const t of types) assert.ok(P.FREE_STAGE[t], t);
});

test("ステージ1 の 中で くりかえす（無料）", () => {
  // かず は 5もん → 6もんめ は 1もんめ に もどる
  assert.strictEqual(P.freeIndex("count", 0), 0);
  assert.strictEqual(P.freeIndex("count", 4), 4);
  assert.strictEqual(P.freeIndex("count", 5), 0);
  assert.strictEqual(P.freeIndex("count", 12), 2);
});

test("字で きめた ステージ1（ひらがな あ行）", () => {
  const list = [{ char: "し" }, { char: "あ" }, { char: "つ" }, { char: "い" }, { char: "う" }, { char: "え" }, { char: "お" }, { char: "か" }];
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map((n) => list[P.freeItemIndex("hira", n, list)].char),
    ["あ", "い", "う", "え", "お", "あ"]);
  assert.strictEqual(P.inFreeStage("hira", list, 1), true);   // あ
  assert.strictEqual(P.inFreeStage("hira", list, 7), false);  // か
});

test("にがて れんしゅう は 無料では つかえない", () => {
  assert.strictEqual(P.canUse("free", "review"), false);
  assert.strictEqual(P.canUse("trial", "review"), true);
  assert.strictEqual(P.canUse("free", "hira"), true);
});

test("2026-12-12 から 有料 スタート：本番 でも 本当 の 判定。live: false なら 無料β", () => {
  assert.strictEqual(P0.FREE_PLAN_LIVE, true);
  assert.strictEqual(P0.planOf({}, NOW), "free");
  assert.strictEqual(P0.planOf({}, NOW, { live: false }), "beta");
  assert.strictEqual(P0.limitsOf("beta").maxStage, 10);
  assert.strictEqual(P0.canUse("beta", "review"), true);
  assert.strictEqual(P0.planOf({}, NOW, { dev: true }), "free");
});

// 2026-12-11 代表（Muse の 依頼 3・案A）：毎月 の 新作 も 無料 は「最初 の ステージ だけ」。
// app.js の STUDY（あそび の 一覧）に 足した のに FREE_STAGE に 入れ忘れる と、
// inFreeStage が「ぜんぶ 無料」と みなして しまう → ここ で 止める
test("あそび の 一覧（STUDY）の すべて に 無料 の ステージ1（FREE_STAGE）が ある", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "../kids-app/app.js"), "utf8");
  const start = src.indexOf("const STUDY = {");
  assert.ok(start >= 0, "app.js に const STUDY = { が 見つからない（名前 が かわった？ この テスト も 直す）");
  const end = src.indexOf("\n};", start);
  const block = src.slice(start, end);
  const keys = [...block.matchAll(/^ {2}([a-zA-Z0-9_]+)\s*:\s*\{/gm)].map((m) => m[1]);
  assert.ok(keys.length >= 19, `STUDY の あそび が ${keys.length}こ しか よめない（よみかた が ずれた？）`);
  // 有料 だけ の 機能（にがて れんしゅう）は ステージ1 が なくて よい
  const genres = keys.filter((k) => !P0.PAID_FEATURES.has(k));
  const missing = genres.filter((k) => !P0.FREE_STAGE[k]);
  assert.deepStrictEqual(missing, [], `FREE_STAGE に 入れ忘れ：${missing.join("・")}（plan.js に ステージ1 を 足して ください）`);
  // ぎゃく：FREE_STAGE に あって STUDY に ない（名前 の まちがい）
  const extra = Object.keys(P0.FREE_STAGE).filter((k) => !genres.includes(k));
  assert.deepStrictEqual(extra, [], `FREE_STAGE に あるのに あそび の 一覧 に ない：${extra.join("・")}`);
  // count か chars の どちらか と、label 2つ
  for (const k of genres) {
    const s = P0.FREE_STAGE[k];
    assert.ok((Number.isInteger(s.count) && s.count > 0) || (typeof s.chars === "string" && s.chars.length > 0), `${k}：count か chars が ない`);
    assert.ok(Array.isArray(s.label) && s.label.length === 2, `${k}：label が [ステージ1, ステージ2〜] に なって いない`);
  }
});
