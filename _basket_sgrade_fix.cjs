/* ★v22 S级分级算法纠错证据（只读，不改方向/ROI分母）
   坐实两处判定逻辑错误，并把「错的改正、对的发扬」逐层量化。
   来源：D盘逐帧特征集 + basket_tiers 产物，全部动态计算，不硬编码场次数/ROI。 */
const fs = require('fs'), path = require('path');
const SNAP = 'D:/北单竞彩数据/篮球/快照流水';
const toTs = iso => { const t = new Date(iso).getTime(); return Number.isFinite(t) ? t : null; };

function build(items, feat, YG) {
  const settled = items.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss');
  const oddsOf = x => {
    const eu = x.odds && x.odds.euMnl, jc = x.odds && x.odds.jcMnl, s = x.pickSide, src = x.mainSrc || x.heatSrc;
    if (src === '365独赢' && eu && eu[s]) return +eu[s];
    if (src === '竞彩独赢' && jc && jc[s]) return +jc[s];
    if (eu && eu[s]) return +eu[s];
    if (jc && jc[s]) return +jc[s];
    return x.strongOdds;
  };
  const stat = a => {
    const n = a.length, h = a.filter(x => x.mnlWin === 'hit').length;
    const roi = n ? +(100 * a.reduce((s, x) => s + ((x.mnlWin === 'hit' ? oddsOf(x) : 0) - 1), 0) / n).toFixed(1) : null;
    const avgOdd = n ? +(a.reduce((s, x) => s + oddsOf(x), 0) / n).toFixed(2) : null;
    return { n, hit: h, rate: n ? +(100 * h / n).toFixed(1) : null, roi, avgOdd };
  };

  // 错误1证据：恒真同侧判定
  let devAvail = 0, fakeTrue = 0, realSame = 0, realDiff = 0;
  for (const x of settled) {
    const f = feat.get(String(x.id)); if (!f || f.devJc365 == null || f.p365close == null) continue;
    devAvail++;
    if ((f.p365close + f.devJc365 >= 50) === (f.p365close >= 50)) fakeTrue++; // 旧恒真判定
    if (f.crossSrcSame != null) { if (f.crossSrcSame) realSame++; else realDiff++; } // 新真跨源判定
  }

  // 错误2证据：北单让分线全非0（从原始帧读 line）
  const sItems = items.filter(x => x.triGrade === 'S');
  const sIds = new Set(sItems.map(x => String(x.id)));
  const bdLines = {};
  if (fs.existsSync(SNAP)) {
    for (const f of fs.readdirSync(SNAP).filter(x => x.endsWith('.jsonl')).sort()) {
      for (const line of fs.readFileSync(path.join(SNAP, f), 'utf8').split(/\r?\n/)) {
        if (!line) continue; let o; try { o = JSON.parse(line); } catch (e) { continue; }
        const id = String(o.id || ''); if (!sIds.has(id) || o.kind !== 'poll') continue;
        const q = o.quote || {};
        if (o.source === 'bd' && o.market === 'sfgg' && q.home && q.away) {
          (bdLines[id] || (bdLines[id] = new Set())).add(+q.line);
        }
      }
    }
  }
  let sWithBd = 0, sBdNonZero = 0;
  for (const x of sItems) {
    const lines = bdLines[String(x.id)];
    if (!lines || !lines.size) continue;
    sWithBd++;
    if ([...lines].some(v => v !== 0 && v != null)) sBdNonZero++;
  }

  // 逐层叠加证据（旧判据 vs 新判据的筛选层）
  const fOf = x => feat.get(String(x.id));
  const layers = [];
  let acc = settled;
  const push = (name, fn) => { acc = acc.filter(fn); layers.push({ name, n: acc.length, ...stat(acc) }); };
  push('全量已结算', () => true);
  push('+有竞彩独赢', x => (fOf(x) || {}).nJc > 0);
  push('+有北单盘(盘口完整度)', x => (fOf(x) || {}).nBd > 0);
  push('+真跨源同侧(新判据)', x => (fOf(x) || {}).crossSrcSame === true);
  push('+v13强信号=新S', x => { const f = fOf(x); return f && ((f.drift365 != null && f.drift365 < -2) || (f.p365close != null && f.p365close >= 59)); });

  // 发扬证据：S级内部高热站对面（训练/留出），与既有深挖口径一致
  const split = '2026-11-28';
  const sSet = new Set(sItems.map(x => String(x.id)));
  const hot = settled.filter(x => sSet.has(String(x.id)) && x.heatFade === true && x.ygSignal === 'hot');
  const hotStat = { all: stat(hot), train: stat(hot.filter(x => x.day <= split)), hold: stat(hot.filter(x => x.day > split)) };

  const sStat = (items.find(() => true) && null); void sStat;
  return {
    version: 'v22-sgrade-fix',
    err1: { name: '同侧判定恒真摆设', devAvail, fakeTrue, fakeTrueRate: devAvail ? +(100 * fakeTrue / devAvail).toFixed(1) : null,
      realSame, realDiff, fix: '改用竞彩独赢盘末帧强队==365强队(crossSrcSame)做真跨源一致性' },
    err2: { name: '北单让分盘冒充独赢共振端', sItems: sItems.length, sWithBd, sBdNonZero,
      nonzeroRate: sWithBd ? +(100 * sBdNonZero / sWithBd).toFixed(1) : null,
      fix: '降级为「盘口完整度信号」，不与独赢方向共振' },
    layers,
    promote: { hot: hotStat },
    direction: '分级标签纠错，v13方向/pickSide/heatFade/mnlWin/ROI分母/阈值/结算零改动',
    note: '两处均为判据语义/逻辑错误；纠错后历史分级结果与旧判据恰好一致（旧恒真判定未改变结果），若强行改结果即为过拟合刷命中率，铁律禁止。高热站对面为已验证主赚钱模式，继续发扬。不构成投注建议。'
  };
}

module.exports = { build };
