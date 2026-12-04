/* ★v21 竞彩资金趋势（一盘）前瞻观察 —— 只读展示层，不改v13方向、不进ROI分母
   洋哥三盘法：一盘竞彩看资金趋势 → 二盘365看操盘 → 三盘北单看真实热度。
   v13 方向只用二盘(drift365/p365close)+三盘(bdWater)，一盘竞彩只取末帧偏差(devJc365)做展示，
   竞彩盘自身的资金趋势(jc首帧→末帧强队概率变化 jcDrift)从未进入判定 —— 这是三盘法的结构性缺口。

   本模块从 D盘快照流水逐帧重建 jcDrift，做训练/留出 + 二维分层，给 S 级逐场加「竞彩趋势确认/分歧」标记。
   纪律：这是看过结果后挖出的候选信号（降温组n=10），按铁律【不得焊成方向阈值、不得回刷命中率、不进ROI主分母】，
   仅作前瞻观察，等新完场验证。若未来前瞻样本仍同向，再由用户拍板是否纳入方向。
*/
const fs = require('fs');
const path = require('path');

const SNAP_DIR = 'D:/北单竞彩数据/篮球/快照流水';
const CLOUD = __dirname;
const norm = (h, a) => { const ph = 1 / h, pa = 1 / a, s = ph + pa; return [ph / s * 100, pa / s * 100]; };
const toTs = iso => { const t = new Date(iso).getTime(); return Number.isFinite(t) ? t : null; };
const SPLIT = '2026-11-28';
const DRIFT_THR = 2.0;

function oddsOf(x) {
  const eu = x.odds && x.odds.euMnl, jc = x.odds && x.odds.jcMnl, s = x.pickSide, src = x.mainSrc || x.heatSrc;
  let o = (src === '365独赢' && eu && eu[s]) ? +eu[s]
    : (src === '竞彩独赢' && jc && jc[s]) ? +jc[s]
    : (eu && eu[s]) ? +eu[s] : (jc && jc[s]) ? +jc[s] : x.strongOdds;
  return o;
}
const stat = a => {
  const n = a.length;
  if (!n) return { n: 0 };
  const hit = a.filter(x => x.mnlWin === 'hit').length;
  const ret = a.reduce((s, x) => s + ((x.mnlWin === 'hit' ? oddsOf(x) : 0) - 1), 0);
  return { n, hit, rate: +(100 * hit / n).toFixed(1), roi: +(100 * ret / n).toFixed(1) };
};

function build(items) {
  // 1) 读权威账本开赛时间
  let LOG = { items: [] };
  try { LOG = require(CLOUD + '/basket_dir_ledger.json'); } catch (e) {}
  const led = {};
  const li = Array.isArray(LOG.items) ? LOG.items : Object.values(LOG.items || {});
  for (const it of li) if (it) led[String(it.id || it.tid)] = it;

  // 2) 从D盘逐帧取竞彩独赢（只用赛前帧）
  const need = new Set(items.map(x => String(x.id)));
  const jc = {};
  for (const id of need) jc[id] = [];
  if (fs.existsSync(SNAP_DIR)) {
    for (const f of fs.readdirSync(SNAP_DIR).filter(x => x.endsWith('.jsonl')).sort()) {
      for (const line of fs.readFileSync(path.join(SNAP_DIR, f), 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let o; try { o = JSON.parse(line); } catch (e) { continue; }
        if (o.kind !== 'poll' || !o.id) continue;
        const id = String(o.id);
        if (!need.has(id)) continue;
        const t = toTs(o.observed_at); if (!t) continue;
        const q = o.quote || {};
        if (o.source === 'jc' && o.market === 'mnl' && q.home && q.away) {
          jc[id].push({ t, h: +q.home, a: +q.away });
        }
      }
    }
  }

  // 3) 逐场算 jcDrift = 竞彩强队侧概率(末帧-首帧)
  const rows = items.map(x => {
    const id = String(x.id);
    const kick = led[id] && led[id].kickTs ? led[id].kickTs * 1000 : null;
    const arr = jc[id].filter(r => !kick || r.t < kick).sort((a, b) => a.t - b.t);
    let jcDrift = null;
    if (arr.length >= 2) {
      const strong = x.hot === 'home' ? 0 : x.hot === 'away' ? 1 : null;
      if (strong != null) {
        const f = norm(arr[0].h, arr[0].a)[strong];
        const l = norm(arr[arr.length - 1].h, arr[arr.length - 1].a)[strong];
        jcDrift = +(l - f).toFixed(2);
      }
    }
    let tag = '无竞彩趋势';
    if (jcDrift != null) {
      if (jcDrift <= -DRIFT_THR) tag = '竞彩降温';
      else if (jcDrift >= DRIFT_THR) tag = '竞彩升温';
      else tag = '竞彩走平';
    }
    // 竞彩趋势是否与 v13 方向一致：站对面(fade)时降温=确认、升温=分歧；跟强队(fade=false)时升温=确认、降温=分歧
    let confirm = null;
    if (jcDrift != null && x.heatFade != null) {
      const agree = x.heatFade === true ? (jcDrift <= -DRIFT_THR) : (jcDrift >= DRIFT_THR);
      const neutral = Math.abs(jcDrift) < DRIFT_THR;
      confirm = neutral ? '中性' : (agree ? '确认' : '分歧');
    }
    return {
      id: x.id, day: x.day, jcDrift, tag, confirm,
      heatFade: x.heatFade, signal: x.ygSignal, triGrade: x.triGrade,
      p365: x.ygP365Close != null ? +x.ygP365Close.toFixed(1) : null,
      src365: x.ygSrc365, mnlWin: x.mnlWin || null,
    };
  });

  // 4) 前瞻观察统计（站对面fade场，按竞彩趋势分组；训练/留出）
  const settled = rows.filter(r => r.mnlWin === 'hit' || r.mnlWin === 'miss');
  const asItem = r => items.find(x => String(x.id) === String(r.id));
  const S = a => stat(a.map(asItem).filter(Boolean));
  const fade = settled.filter(r => r.heatFade === true && r.jcDrift != null);
  const seg = {
    cool: fade.filter(r => r.jcDrift <= -DRIFT_THR),   // 竞彩降温
    flat: fade.filter(r => r.jcDrift > -DRIFT_THR && r.jcDrift < DRIFT_THR),
    hot: fade.filter(r => r.jcDrift >= DRIFT_THR),     // 竞彩升温
  };
  const slices = {};
  for (const k of ['cool', 'flat', 'hot']) {
    slices[k] = {
      all: S(seg[k]),
      train: S(seg[k].filter(r => r.day <= SPLIT)),
      hold: S(seg[k].filter(r => r.day > SPLIT)),
    };
  }
  // 二维：竞彩趋势 × 365源
  const bySrc = {};
  for (const src of ['D盘eu', 't7bb']) {
    bySrc[src] = {
      cool: S(seg.cool.filter(r => r.src365 === src)),
      hot: S(seg.hot.filter(r => r.src365 === src)),
    };
  }
  const sRows = rows.filter(r => r.triGrade === 'S');
  const sConfirm = sRows.reduce((o, r) => { const k = r.confirm || '无'; o[k] = (o[k] || 0) + 1; return o; }, {});

  return {
    version: 'jcfc_v21_20261204',
    note: '★前瞻观察（非前瞻证实）：竞彩资金趋势是洋哥三盘法第一盘的固有信号，v13方向漏用。降温组n=' + seg.cool.length +
      '，看过结果后挖出，按铁律不得焊成方向阈值、不回刷命中率、不进ROI主分母；仅展示，等新完场验证后由用户拍板。',
    rule: 'jcDrift=竞彩独赢强队侧概率(末帧-首帧)，强队侧以v13的hot为准；<=-2pt竞彩降温(站对面=确认/跟强队=分歧)，>=+2pt竞彩升温(反向)。只用赛前帧。',
    thr: DRIFT_THR, split: SPLIT,
    slices, bySrc,
    sConfirm,
    rows,
    integrity: { rows: rows.length, settled: settled.length, fadeWithJc: fade.length, sRows: sRows.length },
  };
}

module.exports = { build, oddsOf, stat };
