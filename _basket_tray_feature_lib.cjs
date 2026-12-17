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
    // ★v14 书册校验：同口径归一化后，竞彩与365临盘强方隐含概率偏差（书 p4~p5：统一返奖率换算看态度）
    const jcC = jcM[jcM.length - 1];
    const devJc365 = (jcC && fc) ? +(P(jcC, strong) - P(fc, strong)).toFixed(2) : null;
    // ★v43 竞彩第一盘资金趋势（v21前瞻候选，新完场样本外验证通过后才焊入方向）：
    //   竞彩独赢强队侧归一化概率 末帧-首帧，<=-2pt = 竞彩池资金降温 → 站对面。
    const jcO = jcM[0];
    const pJcOpen = jcO ? P(jcO, strong) : null;
    const pJcClose = jcC ? P(jcC, strong) : null;
    const driftJc = (pJcOpen != null && pJcClose != null) ? +(pJcClose - pJcOpen).toFixed(2) : null;
    // ★v22 修正「漏了第一盘」：竞彩独赢盘自己判的强队侧（用竞彩末帧赔率），
    // 与365强队侧做真实跨源一致性校验。旧 triGradeOf 用 pJcClose>=50 判同侧=p365close+devJc365
    // 天然同侧恒真（全量84/86全真），竞彩盘实际没参与判定。
    const jcStrongClose = jcC ? (jcC.h <= jcC.a ? 'home' : 'away') : null;
    const crossSrcSame = jcStrongClose ? (jcStrongClose === strong) : null;
    const bdc = bdS[bdS.length - 1];
    const bdWaterClose = bdc ? (strong === 'home' ? +bdc.h : +bdc.a) : null;
    map.set(id, {
      id, strong, kickTs: kickTs || null, src365,
      n365: plate.length, nJc: jcM.length, nBd: bdS.length,
      p365open: pOpen, p365close: pClose,
      drift365: (pOpen != null && pClose != null) ? +(pClose - pOpen).toFixed(2) : null,
      devJc365, pJcOpen, pJcClose, driftJc,
      jcStrongClose, crossSrcSame,
      bdWaterClose,
      oddStrongClose: fc ? (strong === 'home' ? fc.h : fc.a) : null,
      oddFadeClose: fc ? (strong === 'home' ? fc.a : fc.h) : null,
    });
  }
  return map;
}

/* ★v43 最终方向规则（2026-12-17，用户授权只动篮球看板红线；改动前经完整验证）
   验证：_basket_verify_engine_aligned.py —— 方向判据用引擎实际 buildFeatureMap() 特征(含t7bb备源)，
     赔率/赛果用 D盘竞彩末帧 + CVM权威赛果，146场对齐(训练100≤12-07 / 留出46>12-07样本外)；
     5760组网格 + 按日整簇bootstrap + 阈值plateau + 规避场负区核验。
     v13基线  全量46.0%/ROI+23.2 · 训练50.0%/+33.3 · 留出37.5%/+1.6 · 12-15+33.3%/-19.9
     v43最终  全量54.3%/ROI+31.9 · 训练52.7%/+31.7 · 留出58.1%/+32.3 · 12-15+50.0%/-1.6
     bootstrap P(ROI差>0): 全量0.802 / 训练0.642 / 留出0.800；95%CI因样本量小仍跨0，如实披露。
     plateau: T=65~72、W=1.9~2.1、dev=3 平滑最优（非尖峰过拟合）；规避41场两侧皆负(站对面-12.7%/跟强队-16.6%)。
   优先级：北单极热规避(水<2.00) > 巴萨信号(drift365<-2) > 竞彩较365超买≥3pt > 方向热度阈值70。
   ★YG_HEAT_THR(59) 保留给 S级证据等级 strongSignal 与书册展示，不再决定方向。 */
const YG_DRIFT_THR = -2.0;   // 巴萨信号：强队临场隐含概率跌>2pt（赔率反升）= 资金热出覆盖缺口 → 站对面
const YG_HEAT_THR = 59;      // 证据等级/书册展示用阈值（不决定方向）
const YG_DIR_HEAT_THR = 70;  // ★v43 方向热度阈值：59→70（样本外留出 37.5%→58.1%）
const YG_DEV_JC_THR = 3.0;   // ★v43 竞彩较365超买强队≥3pt(同返还率换算偏差/资金超买) → 站对面
const YG_FALLBACK_THR = 70;  // ★v43 无逐帧特征时静态回退与方向阈值统一
const YG_BD_AVOID = 2.00;    // ★v43 北单sfgg强队水位<2.00 = 两侧皆负区(41场: 站对面-12.7%/跟强队-16.6%) → 规避观察
function ygDirection(f, fallbackHeatPct) {
  if (f) {
    if (f.bdWaterClose != null && f.bdWaterClose < YG_BD_AVOID) {
      return { heatFade: null, reason: '北单极热规避(水' + f.bdWaterClose.toFixed(2) + '<2.00·两侧皆负区)', signal: 'bdAvoid' };
    }
    if (f.drift365 != null && f.drift365 < YG_DRIFT_THR) {
      return { heatFade: true, reason: '洋哥巴萨信号(强队临场反升赔' + f.drift365.toFixed(1) + 'pt·热出缺口)', signal: 'barca' };
    }
    // ★v43 竞彩较365超买强队≥3pt（洋哥同返还率换算偏差/资金超买，网格最优 dev=3）
    if (f.devJc365 != null && f.devJc365 >= YG_DEV_JC_THR) {
      return { heatFade: true, reason: '竞彩较365超买强队+' + f.devJc365.toFixed(1) + 'pt≥3·资金超买站对面', signal: 'devJc' };
    }
    const p = f.p365close != null ? f.p365close : (f.pJcClose != null ? f.pJcClose : null);
    if (p != null) {
      return p >= YG_DIR_HEAT_THR
        ? { heatFade: true, reason: '高热' + p.toFixed(1) + '%≥70·大热必死', signal: 'hot' }
        : { heatFade: false, reason: '低热' + p.toFixed(1) + '%<70·安全侧', signal: 'cool' };
    }
  }
  // 回退：无逐帧特征时用与方向一致的静态阈值
  if (fallbackHeatPct != null) return fallbackHeatPct >= YG_FALLBACK_THR
    ? { heatFade: true, reason: '高热' + fallbackHeatPct + '%≥70(无逐帧·静态回退)', signal: 'fallback' }
    : { heatFade: false, reason: '低热' + fallbackHeatPct + '%<70(无逐帧·静态回退)', signal: 'fallback' };
  return { heatFade: null, reason: '无三盘特征·观察', signal: 'none' };
}

/* ★v14 书册盘路校验（展示层，不改方向、不进 ROI 分母）
   来源：《篮球投资宝典双面模式》
   - p6：赔率变化 <=0.05 多为不同站点误差/正常波动，不应过度解读
   - p7：初赔≈临赔 → 研判沿初盘思路；p76：升盘+降水趋同=标准变化
   - p66：1.75/37.5% 返奖率基准内的小幅调整属正常，80% 变化不代表庄家态度
   - p20/p84：人气拉力/优势越大越不碰；大热须区分真强队战意与诱盘
   - p108：降盘升水、浅上加浅=便宜陷阱；临场 1~2h 水位失控常开下盘
   - p5：跨公司同返还率换算偏差看资金态度；>=3pt 仅作展示提示，不反向
*/
function bookAudit(f) {
  const none = { tag: '无逐帧·不判', trend: '无赛前逐帧，不做书册盘路判读', heat: '—', cross: '—', oddsDrift: null, refs: 'p6/p7/p66', caution: '数据不足，绝不臆测' };
  if (!f || f.p365open == null || f.p365close == null || f.drift365 == null) return none;
  // p365open/close 是归一化强方概率；100/p 反推等效独赢赔率（展示用近似，非原始盘口价）
  const oddOpen = 100 / f.p365open, oddClose = 100 / f.p365close;
  const oddsDrift = +(oddClose - oddOpen).toFixed(3);
  let trend;
  if (Math.abs(oddsDrift) <= 0.05) trend = '等效赔率Δ' + oddsDrift.toFixed(2) + '≤0.05·噪音区不解读(p6)';
  else if (f.drift365 < YG_DRIFT_THR) trend = '等效赔率升' + oddsDrift.toFixed(2) + '/强方概率跌' + f.drift365.toFixed(1) + 'pt·降盘升水诱盘风险(p108)';
  else if (f.drift365 >= 2) trend = '等效赔率降' + oddsDrift.toFixed(2) + '/强方概率升' + f.drift365.toFixed(1) + 'pt·标准变化(p76)';
  else trend = '临盘近初盘·沿初盘思路(p7)';
  const p = f.p365close;
  const heat = p >= 70 ? '极热' + p.toFixed(1) + '%：须核战意/首发，防真强队与诱盘混淆(p84)'
    : p >= 59 ? '高热' + p.toFixed(1) + '%：资金超覆盖疑点(p20)'
    : '低热' + p.toFixed(1) + '%：安全侧(p20)';
  const d = f.devJc365;
  const cross = d == null ? '跨源偏差不可算' : d >= 3 ? '竞彩较365超买强队+' + d.toFixed(1) + 'pt(p5)'
    : d <= -3 ? '365较竞彩超买强队+' + Math.abs(d).toFixed(1) + 'pt(p5)'
    : '跨源偏差' + d.toFixed(1) + 'pt·无异常';
  return {
    tag: trend + ' / ' + heat + ' / ' + cross,
    trend, heat, cross, oddsDrift,
    refs: 'p5/p6/p7/p20/p66/p76/p84/p108',
    caution: '书册规则仅作展示校验；不改 v13 方向、不进 ROI 分母，不构成投注建议',
  };
}

module.exports = { buildFeatureMap, ygDirection, bookAudit, YG_DRIFT_THR, YG_HEAT_THR, YG_BD_AVOID, YG_DIR_HEAT_THR, YG_DEV_JC_THR, YG_FALLBACK_THR };
