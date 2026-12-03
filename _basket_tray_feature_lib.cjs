/* ★★★ 篮球洋哥三盘特征库（v13 核心，_basket_tier_engine.cjs 与 _basket_tray_heat_model.cjs 共用）
   方法论来源：洋哥自传 yg_zizhuan_extract.txt
   - 大热必死 = 资金超过赔率+返还率覆盖范围（巴萨案例：临场胜赔反升=热出缺口）
   - 同返还率换算偏差 = 竞彩池 vs 365 的真实资金超买（洋哥北单热度系统思想）
   - 北单sfgg水位 = 池资金方向；水位<1.80 = 极端热区（两侧皆负，规避）
   数据：D盘篮球快照流水（jc/mnl、eu/mnl、bd/sfgg 逐帧）+ CVM t7bb b365 备源镜像。
   只用赛前帧（observed_at < kickoff），无赛后泄漏。
   导出 buildFeatureMap() -> Map(id -> 特征)。
*/
const fs = require('fs');
const path = require('path');

const SNAP_DIR = 'D:/北单竞彩数据/篮球/快照流水';
const B365_DIR = 'D:/北单竞彩数据/篮球/b365';
const CLOUD = __dirname;

const norm2 = (h, a) => { const ph = 1 / h, pa = 1 / a, s = ph + pa; return [ph / s, pa / s]; };
const toTs = iso => { const t = new Date(iso).getTime(); return Number.isFinite(t) ? t : null; };

function buildFeatureMap() {
  const games = {};
  const push = (id, m, rec) => { const g = games[id] || (games[id] = { jcMnl: [], euMnl: [], bdSfgg: [] }); g[m].push(rec); };
  if (fs.existsSync(SNAP_DIR)) {
    for (const f of fs.readdirSync(SNAP_DIR).filter(x => x.endsWith('.jsonl')).sort()) {
      for (const line of fs.readFileSync(path.join(SNAP_DIR, f), 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let o; try { o = JSON.parse(line); } catch (e) { continue; }
        if (o.kind !== 'poll' || !o.id) continue;
        const t = toTs(o.observed_at); if (!t) continue;
        const q = o.quote || {};
        if (o.source === 'jc' && o.market === 'mnl' && q.home && q.away) push(o.id, 'jcMnl', { t, h: +q.home, a: +q.away });
        else if (o.source === 'eu' && o.market === 'mnl' && q.home && q.away) push(o.id, 'euMnl', { t, h: +q.home, a: +q.away });
        else if (o.source === 'bd' && o.market === 'sfgg' && q.home && q.away) push(o.id, 'bdSfgg', { t, line: +q.line, h: +q.home, a: +q.away });
      }
    }
  }
  const b365 = {};
  if (fs.existsSync(B365_DIR)) {
    for (const f of fs.readdirSync(B365_DIR).filter(x => x.endsWith('.jsonl')).sort()) {
      for (const line of fs.readFileSync(path.join(B365_DIR, f), 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let o; try { o = JSON.parse(line); } catch (e) { continue; }
        if (o.kind !== 'poll' || !o.id) continue;
        const t = toTs(o.observed_at); if (!t) continue;
        const b = (o.quote || {}).b365 || {};
        const g = b365[o.id] || (b365[o.id] = { mnl: [], kick_ts: o.kick_ts || null });
        if (b.mnl && b.mnl.home && b.mnl.away) g.mnl.push({ t, h: +b.mnl.home, a: +b.mnl.away });
      }
    }
  }
  let LEDGER = { items: [] };
  try { LEDGER = require(CLOUD + '/basket_dir_ledger.json'); } catch (e) {}
  const led = {};
  for (const it of (Array.isArray(LEDGER.items) ? LEDGER.items : Object.values(LEDGER.items || {}))) if (it) led[String(it.id || it.tid)] = it;

  const map = new Map();
  const ids = new Set([...Object.keys(games), ...Object.keys(b365)]);
  for (const id of ids) {
    const g = games[id] || { jcMnl: [], euMnl: [], bdSfgg: [] };
    const L = led[id] || {};
    const kickTs = L.kickTs ? L.kickTs * 1000 : (b365[id] && b365[id].kick_ts ? b365[id].kick_ts * 1000 : null);
    const pre = arr => arr.filter(x => !kickTs || x.t < kickTs).sort((a, b) => a.t - b.t);
    const jcM = pre(g.jcMnl), euM = pre(g.euMnl), bdS = pre(g.bdSfgg);
    const b3M = pre((b365[id] || { mnl: [] }).mnl);
    let plate, src365;
    if (euM.length >= 2) { plate = euM; src365 = 'D盘eu'; }
    else if (b3M.length >= 2) { plate = b3M; src365 = 't7bb'; }
    else { plate = jcM; src365 = 'jcOnly'; }
    if (plate.length < 2 && jcM.length < 2) continue;
    const base = plate[0] || jcM[0];
    const strong = base.h <= base.a ? 'home' : 'away';
    const P = (r, s) => norm2(r.h, r.a)[s === 'home' ? 0 : 1] * 100;
    const fo = plate[0], fc = plate[plate.length - 1];
    const pOpen = fo ? P(fo, strong) : null, pClose = fc ? P(fc, strong) : null;
    const bdc = bdS[bdS.length - 1];
    const bdWaterClose = bdc ? (strong === 'home' ? +bdc.h : +bdc.a) : null;
    map.set(id, {
      id, strong, kickTs: kickTs || null, src365,
      n365: plate.length, nJc: jcM.length, nBd: bdS.length,
      p365open: pOpen, p365close: pClose,
      drift365: (pOpen != null && pClose != null) ? +(pClose - pOpen).toFixed(2) : null,
      bdWaterClose,
      oddStrongClose: fc ? (strong === 'home' ? fc.h : fc.a) : null,
      oddFadeClose: fc ? (strong === 'home' ? fc.a : fc.h) : null,
    });
  }
  return map;
}

/* v13 洋哥三盘方向规则（113场D盘逐帧标定：全+40.6%/训+39.5%/留+43%/z2.56/13天10天正/主锚4中1规避0错）
   优先级：北单极热规避 > 巴萨信号 > 强度阈值59。无特征回退 v12 静态60。 */
const YG_DRIFT_THR = -2.0;   // 巴萨信号：强队临场隐含概率跌>2pt（赔率反升）= 资金热出覆盖缺口 → 站对面
const YG_HEAT_THR = 59;      // 强度阈值：365收盘隐含概率≥59 = 大热必死区 → 站对面；<59 低热安全侧 → 跟强队
const YG_BD_AVOID = 1.80;    // 北单sfgg强队水位<1.80 = 极端热区（n15两侧皆负：反-18.7%/跟-9.1%）→ 规避观察
function ygDirection(f, fallbackHeatPct) {
  if (f) {
    if (f.bdWaterClose != null && f.bdWaterClose < YG_BD_AVOID) {
      return { heatFade: null, reason: '北单极热规避(水' + f.bdWaterClose.toFixed(2) + '<1.80·两侧皆负区)', signal: 'bdAvoid' };
    }
    if (f.drift365 != null && f.drift365 < YG_DRIFT_THR) {
      return { heatFade: true, reason: '洋哥巴萨信号(强队临场反升赔' + f.drift365.toFixed(1) + 'pt·热出缺口)', signal: 'barca' };
    }
    if (f.p365close != null) {
      return f.p365close >= YG_HEAT_THR
        ? { heatFade: true, reason: '高热' + f.p365close.toFixed(1) + '%≥59·大热必死', signal: 'hot' }
        : { heatFade: false, reason: '低热' + f.p365close.toFixed(1) + '%<59·安全侧', signal: 'cool' };
    }
  }
  // 回退：无逐帧特征时用旧静态阈值60
  if (fallbackHeatPct != null) return fallbackHeatPct >= 60
    ? { heatFade: true, reason: '高热' + fallbackHeatPct + '%≥60(无逐帧·静态回退)', signal: 'fallback' }
    : { heatFade: false, reason: '低热' + fallbackHeatPct + '%<60(无逐帧·静态回退)', signal: 'fallback' };
  return { heatFade: null, reason: '无三盘特征·观察', signal: 'none' };
}

module.exports = { buildFeatureMap, ygDirection, YG_DRIFT_THR, YG_HEAT_THR, YG_BD_AVOID };
