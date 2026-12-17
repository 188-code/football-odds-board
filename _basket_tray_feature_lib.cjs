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
    // ★v52 口径修正：strong 必须取「临场末帧强队」，不能取首帧强队。
    //   旧口径按首帧定强队，热门翻边时 p365close/drift365/devJc365/bdWaterClose 全挂在旧强队上，
    //   与引擎 heatPct(临场) 出现两套口径（100/205 差>0.5pt、36 场差>3pt）。统一为临场强队。
    const closeF = plate[plate.length - 1] || base;
    const strongOpen = base.h <= base.a ? 'home' : 'away';
    const strong = closeF.h <= closeF.a ? 'home' : 'away';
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
      id, strong, strongOpen, flip: strongOpen !== strong, kickTs: kickTs || null, src365,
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

/* ★v53 三盘热度阈值与 S/A+ 门槛（2026-12-18 深夜定稿；只动篮球看板红线）
   ★口径（用户原话，反复确认）：以「让分盘受让方」为观察主体，用两个客观赛果给历史场次贴标签：
     受让方独赢命中 + 受让方受让分命中  = 真正的 S 级（让方极度过热）
     受让方独赢不中 + 受让方受让分命中  = 真正的 A+ 级（让方大热赢球输盘）
     其余 = 不中（未达级）
   然后「拿这批贴好标签的场次 + D盘三盘数据反推门槛」——即先有标签、再定阈值。
   ★做法：三盘特征统一换算到「让方（临场让分线让分方）」视角（365强队≠让方时取反）：
     devGiver   = 竞彩独赢相对365超买让方(pt)  = 同返还率换算偏差
     pGiver     = 365 让方去水独赢概率(%)
     driftGiver = 365 让方概率 末帧-首帧(pt)
     bdWGiver   = 北单sfgg 让方水位（仅当北单强队侧=让方时有值）
     让方 = line<0 ? home : away；受让方 = 对侧（与 basket_recv_view 同口径）
   ★标签样本：188 场（2026-11-21 ~ 12-17，同时具备 归一让分线 + 权威独赢/让分赛果 + 365临场概率）
     标签分布 S 76 场(40.4%) / A+ 33 场(17.6%) / 不中 79 场(42.0%)；整体受让命中 58.0%。
     训练 ≤12-07（125 场）/ 留出 >12-07（63 场）。
   ★反推结果（188 场标签精度 = 该门槛下真 S / 真 A+ 占比）：
     S  门槛 devGiver≥4.0 且 pGiver≤56 且 driftGiver≤0 → n24：S 71%（训练 62%/留出 82%），受让命中 84%
        对照：单看 devGiver≥8（n16）S 63%；devGiver≥4&pGiver≤56（n25）S 68%；
        加上 driftGiver≤0（让方未升温）把 n 压到 24 而 S 精度升到 71%，故三条一起用。
     A+ 门槛 pGiver≥65 且 |L|≥5.5 且 bdWGiver<1.90 → n18：A+ 44%（训练 38%/留出 60%），受让命中 61%
        A+ 是「让方赢球但输盘」，必须同时满足：让方碾压级大热(≥65%) + 深盘(≥5.5) + 北单也在压让方(水位<1.90)。
        单看 pGiver≥65&|L|≥5.5（n84）A+ 仅 29%，与基线 19% 几乎无差；缺北单的场次无法判 A+（116 场里最好组合 A+ 仅 30%）。
        门槛放到 1.90→1.85：A+ 50% 但 n 降到 14；放到 pGiver≥62：A+ 38% n21。取 1.90 / 65 平衡样本与精度。
     A-  次热观察（不进命中/ROI 分母）：devGiver≥3 或 driftGiver≤-2，且未达 S/A+
     N   其余：只观察
   ★被证伪项（不要再用「热度绝对值」当门槛）：
     ① pGiver 分箱 S 比例不单调（50-55 段 54%、60-65 段 36%、65-70 段 30%、75+ 段 34%）；
     ② v46「极度过热」资金热档 → S 占比反而最低（24%），与 v53 的 S 门槛不同源；
     ③ 盘口移动、低水位侧、竞彩自身漂移对 S/A+ 均无稳定区分（各分组 S 差 <8pt）。
   ★统计边界：188 场、留出仅 63 场；阈值是在同一批标签上看过结果标定，存在多重比较风险；
     S 门槛召回有限（真 S 76 场里只覆盖约 17 场，换来 71% 精度）；A+ 精度 44% 仅比基线高 2.4 倍。
     按项目铁律仍属观察档，不构成投注建议。 */
const YG_DRIFT_THR = -2.0;   // 走冷参考线（365 强队临场概率跌>2pt，书册/展示仍引用）
const YG_LOW_THR = 59;       // 旧口径兼容（书册展示）
const YG_HIGH_THR = 70;      // 旧口径兼容（书册展示）
const YG_HEAT_THR = 59;      // 旧引用兼容
const YG_DIR_HEAT_THR = 70;  // 旧引用兼容
const YG_DEV_JC_THR = 3.0;   // 旧引用兼容（书册展示用）
const YG_FALLBACK_THR = 70;  // 旧引用兼容
const YG_BD_AVOID = 2.00;    // 旧引用兼容（v52 起不再整批规避）
const YG_FUND_BD = 2.00;
const YG_FUND_DEV_LO = -2.0;
const YG_FUND_DEV_HI = 0.0;
// ★v53 受让方双信号门槛（让方视角，188 场标签反推）
const YG_DEV_GIVER_S = 4.0;       // S：竞彩超买让方 ≥4pt（让方过热）
const YG_PGIVER_S = 56;           // S：365 让方独赢概率 ≤56%（非碾压级大热）
const YG_DRIFT_GIVER_S = 0;       // S：365 让方概率末帧-首帧 ≤0pt（让方未继续升温）
const YG_PGIVER_A = 65;           // A+：365 让方去水概率 ≥65%（让方碾压级大热）
const YG_LINE_A = 5.5;            // A+：盘口深度 |L| ≥5.5（让方赢球也易输盘）
const YG_BD_A = 1.90;             // A+：北单让方水位 <1.90（北单也在压让方）
const YG_DEV_GIVER_A_MINUS = 3;   // A-：次热观察（devGiver≥3 或 driftGiver≤-2）
function fundConfirm(f) {
  const bd = !!f && f.bdWaterClose != null && +f.bdWaterClose < YG_FUND_BD;
  const dev = !!f && f.devJc365 != null && +f.devJc365 >= YG_FUND_DEV_LO && +f.devJc365 < YG_FUND_DEV_HI;
  return { ok: bd || dev, bd: bd, dev: dev };
}
function fundWhy(f, fc) {
  const a = [];
  if (fc.bd) a.push('北单水位' + (+f.bdWaterClose).toFixed(2) + '<2.00');
  if (fc.dev) a.push('竞彩偏差' + (+f.devJc365 > 0 ? '+' : '') + (+f.devJc365).toFixed(2) + 'pt∈[-2,0)');
  return a.join('+');
}
/* ★v53 受让方双信号口径：以「让方」为主体算过热，输出 S/A+/A-/N 与方向(站受让方/观望)。
   line = 临场让分线（加给主队的让分：<0 主让 → 让方home，>0 客让 → 让方away）
   返回：gradeHint(S/A+/A-/N) / heatFade(true=站让方对面=受让方, null=未达级不进命中ROI分母) /
        giver / recv / pGiver / devGiver / driftGiver / bdWGiver / absL / signal / reason */
function ygDirection(f, fallbackHeatPct, line) {
  const none = (reason, extra) => Object.assign({ heatFade: null, reason: reason, signal: 'none',
    gradeHint: 'N', giver: null, recv: null, pGiver: null, devGiver: null, driftGiver: null,
    bdWGiver: null, absL: null }, extra || {});
  if (!f) return none('无D盘逐帧特征·只观察');
  const L = (line !== null && line !== undefined && line !== '' && Number.isFinite(+line) && +line !== 0) ? +line : null;
  if (L === null) return none('无临场让分线·无法定位受让方·只观察');
  const giver = L < 0 ? 'home' : 'away';
  const recv = giver === 'home' ? 'away' : 'home';
  const rName = recv === 'home' ? '主' : '客';
  // 特征库三盘特征都挂在「365强队」侧，统一换算到让方视角（强队≠让方时取反）
  const pS = f.p365close != null ? +f.p365close : (f.pJcClose != null ? +f.pJcClose : null);
  const sameG = f.strong === giver;
  const pGiver = pS == null ? null : +(sameG ? pS : 100 - pS).toFixed(2);
  const devGiver = f.devJc365 != null ? +(sameG ? +f.devJc365 : -(+f.devJc365)).toFixed(2) : null;
  const driftGiver = f.drift365 != null ? +(sameG ? +f.drift365 : -(+f.drift365)).toFixed(2) : null;
  const bdWGiver = (f.bdWaterClose != null && sameG) ? +f.bdWaterClose : null;
  const absL = Math.abs(L);
  const meta = { giver: giver, recv: recv, pGiver: pGiver, devGiver: devGiver, driftGiver: driftGiver,
    bdWGiver: bdWGiver, absL: absL };
  if (devGiver == null && pGiver == null) return none('让方过热特征缺失·只观察', meta);
  const devTxt = devGiver == null ? '—' : ((devGiver > 0 ? '+' : '') + devGiver + 'pt');
  const pTxt = pGiver == null ? '—' : (pGiver.toFixed(1) + '%');
  const dTxt = driftGiver == null ? '—' : ((driftGiver > 0 ? '+' : '') + driftGiver + 'pt');
  // ① S 级（让方极度过热 → 受让方独赢+受让分双中）
  if (devGiver != null && pGiver != null && devGiver >= YG_DEV_GIVER_S && pGiver <= YG_PGIVER_S
      && driftGiver != null && driftGiver <= YG_DRIFT_GIVER_S) {
    return Object.assign({ heatFade: true, gradeHint: 'S', signal: 'giverExtreme',
      reason: '让方极度过热(竞彩超买让方' + devTxt + '≥4·365让方' + pTxt + '≤56%·让方未升温' + dTxt + ')' +
        '→受让' + rName + '方(188场标签反推:真S 71%/受让命中84%)' }, meta);
  }
  // ② A+ 级（让方大热+深盘+北单压让方 → 让方赢球输盘，受让独赢不中但受让分命中）
  if (pGiver != null && pGiver >= YG_PGIVER_A && absL >= YG_LINE_A && bdWGiver != null && bdWGiver < YG_BD_A) {
    return Object.assign({ heatFade: true, gradeHint: 'A+', signal: 'giverHotDeep',
      reason: '让方大热赢球输盘(365让方' + pTxt + '≥65%·深盘|' + absL + '|≥5.5·北单让方水位' +
        bdWGiver.toFixed(2) + '<1.90)→受让' + rName + '方(188场标签反推:真A+ 44%/受让命中61%)' }, meta);
  }
  // ③ A- 级（次热/走冷观察，不进命中与 ROI 分母）
  if ((devGiver != null && devGiver >= YG_DEV_GIVER_A_MINUS) || (driftGiver != null && driftGiver <= YG_DRIFT_THR)) {
    return Object.assign({ heatFade: null, gradeHint: 'A-', signal: 'giverCool',
      reason: '让方次热/走冷观察(竞彩偏差' + devTxt + '·走冷' + dTxt + ')·未达 S/A+ 门槛' }, meta);
  }
  return Object.assign({ heatFade: null, gradeHint: 'N', signal: 'none',
    reason: '让方未达过热门槛(竞彩偏差' + devTxt + '·让方' + pTxt + '·|L|' + absL + ')·只观察' }, meta);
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

module.exports = { buildFeatureMap, ygDirection, fundConfirm, bookAudit, YG_DRIFT_THR, YG_HEAT_THR, YG_BD_AVOID, YG_DIR_HEAT_THR, YG_DEV_JC_THR, YG_FALLBACK_THR, YG_LOW_THR, YG_HIGH_THR, YG_FUND_BD, YG_FUND_DEV_LO, YG_FUND_DEV_HI, YG_DEV_GIVER_S, YG_PGIVER_S, YG_DRIFT_GIVER_S, YG_PGIVER_A, YG_LINE_A, YG_BD_A, YG_DEV_GIVER_A_MINUS };
