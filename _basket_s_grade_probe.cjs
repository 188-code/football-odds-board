/* 篮球 v18：S 级深挖探针（只读展示层，不改方向/ROI 主口径）
   输入：_basket_tier_engine.cjs 构造完成的 items + oddsForPick/roiOf + 训练/留出 id 集
   输出：summary.triGradeProbe，供 basket_heat.js 与独立报告消费。
   所有阈值/分桶都是对既有 S 样本的描述性切片，不是新方向规则。 */
'use strict';

function r1(v) { return Math.round(v * 10) / 10; }
function r2(v) { return Math.round(v * 100) / 100; }

function wilson(hit, n) {
  if (!n) return null;
  const z = 1.96, p = hit / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d;
  const h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return { lo: r1(100 * (c - h)), hi: r1(100 * (c + h)) };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build(items, opts) {
  const oddsForPick = opts.oddsForPick;
  const roiOf = opts.roiOf;
  const trainIds = new Set((opts.trainIds || []).map(String));
  const testIds = new Set((opts.testIds || []).map(String));
  const S = items.filter(x => x.triGrade === 'S');
  const done = S.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss');
  const ret = x => roiOf(x);

  function stats(list) {
    const n = list.length;
    if (!n) return { n: 0, hit: 0, rate: null, hitCI: null, roi: null, se: null, z: null, avgOdds: null, breakEven: null };
    const hit = list.filter(x => x.mnlWin === 'hit').length;
    const rs = list.map(ret);
    const mean = rs.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(rs.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0;
    const se = sd / Math.sqrt(n);
    const avgOdds = r2(list.reduce((s, x) => s + oddsForPick(x), 0) / n);
    return {
      n, hit, rate: r1(100 * hit / n), hitCI: wilson(hit, n),
      roi: r1(100 * mean), se: r1(100 * se), z: se ? r2(mean / se) : null,
      avgOdds, breakEven: avgOdds ? r1(100 / avgOdds) : null
    };
  }

  const base = stats(done);
  const byDayMap = new Map();
  for (const x of done) {
    const k = String(x.day || '未知日');
    if (!byDayMap.has(k)) byDayMap.set(k, []);
    byDayMap.get(k).push(x);
  }
  const dayKeys = Array.from(byDayMap.keys()).sort();
  const byDay = dayKeys.map(k => {
    const st = stats(byDayMap.get(k));
    return { day: k, n: st.n, hit: st.hit, rate: st.rate, roi: st.roi };
  });

  // 按日整簇 bootstrap：同一天场次高度相关，不能当独立抛硬币。
  const dayArrays = dayKeys.map(k => byDayMap.get(k));
  const rng = mulberry32(20261204);
  const boot = [];
  for (let i = 0; i < 4000; i++) {
    let sum = 0, cnt = 0;
    for (let g = 0; g < dayArrays.length; g++) {
      const arr = dayArrays[Math.floor(rng() * dayArrays.length)];
      for (const x of arr) { sum += ret(x); cnt++; }
    }
    if (cnt) boot.push(100 * sum / cnt);
  }
  boot.sort((a, b) => a - b);
  const q = p => boot.length ? r1(boot[Math.min(boot.length - 1, Math.floor(p * boot.length))]) : null;
  const bootROI = { method: '按日整簇 bootstrap 4000 次', lo95: q(0.025), hi95: q(0.975), positiveShare: boot.length ? r1(100 * boot.filter(v => v > 0).length / boot.length) : null };

  // 留一日 ROI：检验是否靠单日驱动。
  const looDay = dayKeys.map(k => {
    const st = stats(done.filter(x => String(x.day) !== k));
    return { excludedDay: k, roi: st.roi, n: st.n };
  }).sort((a, b) => (a.roi == null ? -1e9 : a.roi) - (b.roi == null ? -1e9 : b.roi));

  // 单场杠杆：最高/最低贡献与去极值后的 ROI。
  const ranked = done.map(x => ({ id: String(x.id), day: x.day, name: x.home + ' vs ' + x.away, odds: oddsForPick(x), ret: r2(ret(x)) }))
    .sort((a, b) => b.ret - a.ret);
  const dropRoi = keep => stats(done.filter(x => keep.has(String(x.id)))).roi;
  const allIds = new Set(done.map(x => String(x.id)));
  const without = id => { const s2 = new Set(allIds); s2.delete(String(id)); return s2; };
  const leverage = {
    topContribution: ranked[0] || null,
    worstContribution: ranked[ranked.length - 1] || null,
    dropTop1Roi: ranked[0] ? dropRoi(without(ranked[0].id)) : null,
    dropWorst1Roi: ranked.length > 1 ? dropRoi(without(ranked[ranked.length - 1].id)) : null,
    top1RoiPoints: ranked[0] && done.length ? r1(100 * ranked[0].ret / done.length) : null
  };
  let peak = 0, cum = 0, maxDD = 0, streak = 0, maxStreak = 0;
  for (const x of done.slice().sort((a, b) => String(a.day).localeCompare(String(b.day)) || String(a.id).localeCompare(String(b.id)))) {
    cum += ret(x); peak = Math.max(peak, cum); maxDD = Math.min(maxDD, cum - peak);
    streak = x.mnlWin === 'hit' ? 0 : streak + 1; maxStreak = Math.max(maxStreak, streak);
  }
  const path = { maxDrawdownUnits: r2(maxDD), longestMissStreak: maxStreak, endingUnits: r2(cum) };

  function sliceBy(keyFn) {
    const m = new Map();
    for (const x of done) {
      const k = keyFn(x);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    }
    return Array.from(m.entries()).map(([k, arr]) => Object.assign({ key: String(k) }, stats(arr)));
  }
  const slices = {
    signal: sliceBy(x => x.ygSignal || '未知'),
    src365: sliceBy(x => x.ygSrc365 || '未知'),
    grade: sliceBy(x => x.triGrade || 'N'),
    oddsBucket: sliceBy(x => { const o = oddsForPick(x); return o < 3 ? '低于3.00' : o < 4 ? '3.00-3.99' : o < 5 ? '4.00-4.99' : '5.00以上'; }),
    p365Bucket: sliceBy(x => { const p = x.ygP365Close; return p == null ? '无值' : p < 70 ? '60-69' : p < 80 ? '70-79' : '80以上'; }),
    driftBucket: sliceBy(x => { const d = x.ygDrift365; return d == null ? '无值' : d < -2 ? 'drift<-2' : d < 0 ? '-2~0' : '>=0'; })
  };

  // 影子口径：只作稳健性展示，绝不切生产 S 定义、绝不进主 ROI 分母。
  const scenarios = [
    { key: '当前生产S', filter: () => true },
    { key: '仅barca信号', filter: x => x.ygSignal === 'barca' },
    { key: '仅hot信号', filter: x => x.ygSignal === 'hot' },
    { key: '仅D盘eu源', filter: x => x.ygSrc365 === 'D盘eu' },
    { key: '仅t7bb备源', filter: x => x.ygSrc365 === 't7bb' },
    { key: '剔除5倍以上赔', filter: x => oddsForPick(x) < 5 },
    { key: '北单帧>=2', filter: x => (x.ygNBd || 0) >= 2 },
    { key: 'p365>=70', filter: x => (x.ygP365Close || 0) >= 70 }
  ].map(sc => Object.assign({ key: sc.key, shadow: sc.key !== '当前生产S' }, stats(done.filter(sc.filter))));

  const context = {
    Aonly: stats(items.filter(x => /^A/.test(String(x.triGrade)))),
    N: stats(items.filter(x => x.triGrade === 'N')),
    allSettled: stats(items.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss'))
  };

  const integrity = {
    sTotal: S.length,
    settled: done.length,
    pending: S.filter(x => x.mnlWin == null).length,
    allFadeTrue: S.every(x => x.heatFade === true),
    noJcOnlySource: S.every(x => x.ygSrc365 !== 'jcOnly'),
    missingThreeFrameCount: S.filter(x => !((x.ygN365 || 0) > 0 && (x.ygNJc || 0) > 0 && (x.ygNBd || 0) > 0)).length,
    train: stats(done.filter(x => trainIds.has(String(x.id)))),
    holdout: stats(done.filter(x => testIds.has(String(x.id)))),
    splitDay: opts.splitDay || null
  };

  return {
    version: 'basket_s_grade_probe_v1_20261204',
    base, integrity, bootROI, looDay, leverage, path, slices, scenarios, context,
    rows: done.map(x => ({
      id: String(x.id), day: x.day, name: x.home + ' vs ' + x.away, tier: x.tier,
      signal: x.ygSignal, src365: x.ygSrc365, drift: x.ygDrift365, p365: r1(x.ygP365Close),
      bdWater: x.ygBdWater, n365: x.ygN365 || 0, nJc: x.ygNJc || 0, nBd: x.ygNBd || 0,
      pick: x.pickSide, odds: oddsForPick(x), result: x.mnlWin, ret: r2(ret(x))
    })),
    honest: 'S级 n=' + done.length + '，命中率 Wilson 95%CI ' + (base.hitCI ? base.hitCI.lo + '~' + base.hitCI.hi + '%' : '—') +
      '；ROI 按日整簇95%CI ' + bootROI.lo95 + '~' + bootROI.hi95 + '%。t7bb为备源、北单sfgg为让分参考，' +
      '全部切片均为样本内描述，不构成新阈值或投注建议；方向仍由v13决定，零漂移。'
  };
}

module.exports = { build };
