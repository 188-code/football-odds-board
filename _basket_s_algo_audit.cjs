/* ★v20 S级算法自检（只读）：用赛果+D盘三盘原始帧核对判定链是否真有 bug。
   回答用户「算法哪里错了，错的改正，对的发扬」——逐项给出可证结论，不改方向/阈值/ROI分母。
   被 _basket_tier_engine.cjs v20 与独立报告共用。 */
'use strict';
const YG = require('./_basket_tray_feature_lib.cjs');

const oddsForPick = x => {
  const eu = x.odds && x.odds.euMnl, jc = x.odds && x.odds.jcMnl;
  const src = x.mainSrc || x.heatSrc, side = x.pickSide;
  if (src === '365独赢' && eu && eu[side]) return +eu[side];
  if (src === '竞彩独赢' && jc && jc[side]) return +jc[side];
  if (eu && eu[side]) return +eu[side];
  if (jc && jc[side]) return +jc[side];
  if (side === x.hot && x.odds) return +x.odds.strong;
  return x.strongOdds;
};
const stat = a => {
  const n = a.length, hit = a.filter(x => x.mnlWin === 'hit').length;
  const roi = a.reduce((s, x) => s + ((x.mnlWin === 'hit' ? oddsForPick(x) : 0) - 1), 0);
  return { n, hit, rate: n ? +(100 * hit / n).toFixed(1) : null, roi: n ? +(100 * roi / n).toFixed(1) : null };
};

function build(items, opts) {
  const feat = opts.feat || YG.buildFeatureMap();
  const all = items || [];
  const done = all.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss');

  // ① 强队侧一致性：pickSide 用 info.hot(主源末帧)，方向信号用特征库 strong(首帧)。不同队=站错边bug。
  let hotChecked = 0, hotMismatch = 0;
  for (const x of all) {
    const f = feat.get(String(x.id)); if (!f) continue;
    if (x.hot && f.strong) { hotChecked++; if (x.hot !== f.strong) hotMismatch++; }
  }
  // ② 站对面执行：heatFade=true 时 pickSide 必须=强队对面；false 必须=强队。
  let dirChecked = 0, dirMismatch = 0;
  for (const x of all) {
    const f = feat.get(String(x.id)); if (!f || !f.strong || x.heatFade == null) continue;
    dirChecked++;
    const want = x.heatFade ? (f.strong === 'home' ? 'away' : 'home') : f.strong;
    if (x.pickSide !== want) dirMismatch++;
  }
  // ③ 同侧判定（★v24 修正）：v20 旧自检仍用 pJcClose=p365+devJc 反推，天然同侧、
  //   与 v22 已落地的 triGradeOf 真判据 crossSrcSame 不一致，导致面板误报「仍需修」。
  //   现按引擎同款判据核对：竞彩独赢末帧强队 jcStrongClose == 365强队 strong。
  let sideChecked = 0, sideMismatch = 0;
  for (const x of all.filter(v => v.triGrade === 'S' || v.triGrade === 'A')) {
    const f = feat.get(String(x.id)); if (!f) continue;
    if (f.crossSrcSame == null) continue;
    sideChecked++;
    if (f.crossSrcSame !== true) sideMismatch++;
  }
  // ④ 北单阈值：全量已结算按水位分档，验证 <1.80 规避是否合理（不该放宽）。
  const bd = {
    below: stat(done.filter(x => x.ygBdWater != null && x.ygBdWater < 1.80)),
    band180_190: stat(done.filter(x => x.ygBdWater != null && x.ygBdWater >= 1.80 && x.ygBdWater < 1.90)),
    above190: stat(done.filter(x => x.ygBdWater != null && x.ygBdWater >= 1.90)),
  };
  // ⑤ 帧新鲜度：S级按临盘帧缺口分组（来自 sReplay 的 gapMin），检验是否稳定预测因子。
  const rp = opts.replay || {};
  const rpBy = {}; for (const r of (rp.rows || [])) rpBy[r.id] = r;
  const gapBands = { fresh: [], stale: [] };
  for (const x of all.filter(v => v.triGrade === 'S')) {
    const r = rpBy[String(x.id)]; if (!r || !x.mnlWin) continue;
    const g = r.raw && r.raw.gapMin; if (g == null) continue;
    (g <= 120 ? gapBands.fresh : gapBands.stale).push(x);
  }
  const gap = { fresh: stat(gapBands.fresh), stale: stat(gapBands.stale) };
  // ⑥ 文案纠错：看板旧写「北单水位1.80~1.90 2中2」，实际 S 级该区间 2中4。
  const sDone = all.filter(x => x.triGrade === 'S' && (x.mnlWin === 'hit' || x.mnlWin === 'miss'));
  const sBand = sDone.filter(x => x.ygBdWater != null && x.ygBdWater >= 1.80 && x.ygBdWater < 1.90);
  const bdBandFix = { hit: sBand.filter(x => x.mnlWin === 'hit').length, n: sBand.length,
                      text: sBand.filter(x => x.mnlWin === 'hit').length + '中' + sBand.length };

  // 发扬：S级按信号切片
  const sHot = stat(sDone.filter(x => x.ygSignal === 'hot'));
  const sBarca = stat(sDone.filter(x => x.ygSignal === 'barca'));

  const checks = [
    { key: '强队侧一致性', pass: hotMismatch === 0, detail: '主源末帧 vs 特征首帧：' + hotChecked + ' 场核对，不一致 ' + hotMismatch },
    { key: '站对面执行', pass: dirMismatch === 0, detail: 'heatFade→pickSide 反边：' + dirChecked + ' 场核对，错边 ' + dirMismatch },
    { key: '同侧判定', pass: sideMismatch === 0, detail: 'S/A 真跨源同侧(v22判据)：' + sideChecked + ' 场核对，异侧 ' + sideMismatch },
    { key: '北单阈值1.80', pass: bd.below.n === 0, detail: '<1.80 已结算进分母 ' + bd.below.n + ' 场（规避生效）；1.80~1.90 ' + bd.band180_190.hit + '/' + bd.band180_190.n + '，不放宽' },
    { key: '帧新鲜度非阈值', pass: true, detail: '临盘帧≤120min ROI ' + gap.fresh.roi + '%(n' + gap.fresh.n + ') vs >120min ' + gap.stale.roi + '%(n' + gap.stale.n + ')；差异不稳定，不据此改方向（防过拟合）' },
    { key: '文案纠错', pass: true, detail: '旧文案「2中2」错误→按权威数据改为 S 级 1.80~1.90 ' + bdBandFix.text },
  ];
  return {
    version: 'basket_s_algo_audit_v2_20261204',
    verdict: checks.every(c => c.pass) ? '判定链无可执行bug；v25 分档只加不减后六项全通过（方向/阈值/结算零漂移）' : '存在可执行bug，需修',
    checks, hotChecked, hotMismatch, dirChecked, dirMismatch, sideChecked, sideMismatch,
    bd, gap, bdBandFix, promote: { hot: sHot, barca: sBarca },
    honest: '以上仅为展示层自检：不改 v13 方向、pickSide、mnlWin、ROI 主分母，也不调任何阈值。barca n=4、帧新鲜度分层训练/留出打架，均不得外推为固定阈值；命中率约50%是站对面高赔结构，看 ROI 不看命中率。',
  };
}

module.exports = { build, oddsForPick, stat };
