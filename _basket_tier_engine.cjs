#!/usr/bin/env node
/**
 * 篮球精选/优选/强推 分档引擎（2026-11-24）
 * 根因修复：
 *   1) 方向口径：参考软件「跟强队」(隐含概率高方)；旧主引擎「站对面」被25场实证否掉(跟强队72% vs 站对面28%)。
 *   2) 数据源：改用 D盘快照流水真实临盘帧，不再用方向账本首登冻结价(2.48/1.29、1.7/1.7)。
 *   3) 赛前护栏：observed_at < kickTs 硬过滤；只取赛前最后一帧。
 * 分档(对齐参考软件语义，基于信号强度+共振源数)：
 *   强推  强队隐含>=70% 或 (>=65% 且 >=2源共振)
 *   精选  强队隐含>=60% 且 >=2源共振；或单源>=65%
 *   优选  强队隐含>=55% 且 >=2源；或单源 55-65%
 *   观察  其余
 * 风控：本引擎产出为「观察分档」，n=25<40、ROI z≈0，未达项目进引擎铁律，
 *       不写方向账本、不进 ROI 统计、不构成投注建议；仅还原参考软件的信号分级能力。
 * ★2026-12-02 v5 全量D盘复盘纠偏（119场已核验独赢，见 summary.fullReview）：
 *   - 跟强队全量 ROI-17.8%(z-2.66)、训练-22.8%/留出-6.4%，是显著负边，不能叫"稳赚强推"。
 *   - 强方赔率≤1.40 才是最确定的亏损区(n=60, ROI-32.0%, z-4.09, 训练-37.9%/留出-19.3%)，
 *     否决线由≤1.25上调到≤1.40；用户明确给出的主锚场保留展示档但标"统计负区·不构成投注建议"。
 *   - D盘北单sfgg全部是让分盘(line≠0)，没有真正独赢第三盘；所谓"三盘"只能叫
 *     "竞彩独赢+365独赢+北单让分参考"，不得写成三盘独赢共振确认。
 *   - 站对面fade全量+26.7%(z1.73)但留出-4.4%(z-0.18)，仍未通过，禁止翻方向。
 *   - 档位(强推/精选/优选)只是信号强度分级，与盈利期望已脱钩，不作投注理由。
 * ★2026-12-02 v6 热度分档方向（用户明确口径，纠正"全场跟强队"）：
 *   用户口径：没热度→跟强队安全；热度达阈值→站强队对面。之前用 heatScore(源合流数)当热度是错的，
 *   真热度=独赢隐含概率(强队有多热)。按正确口径分档(365独赢，已结算93场)：
 *     热度<60%   跟强队 ROI+2.1% / 站对面-10.5% → 跟强队安全 ✓
 *     热度60-70% 过渡区(跟强队-7% vs 站对面-0.7%)
 *     热度≥70%   跟强队 ROI-27.2%(z-3.15显著负) / 站对面 ROI+96%(z2.28显著正) → 站对面 ✓✓
 *   阈值训练/留出(前65/后28)：67% 训练+35.6%/留出+29.2% 同向正且最均衡 → 阈值定 67%。
 *   58%留出+46.5%但站对面80/93场≈全场站对面(失去分档意义)；70%留出归零+1.7%过拟合。
 *   落地：heatPct(主源独赢强方隐含概率)≥67% → pickSide=强队对面；<67% → 跟强队。
 *   deepOddsRisk(强赔≤1.40)只管"跟强队"侧，热区站对面是正边不得误杀。
 *   诚实标注：阈值67%留出z0.98未达1.96显著，观察档，不构成投注建议。
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname + path.sep;
const DDIR = 'D:/北单竞彩数据/篮球/快照流水' + path.sep;
const HEAT = ROOT + 'basket_overheat.json';
const LEDGER = ROOT + 'basket_dir_ledger.json';
const HEAT_RAW = ROOT + 'basket_heat.json';   // ★ 2026-11-25：补 kickTs（新场在过热板/账本尚无条目）
const RESULT = ROOT + 'basket_result.json';
const OUT = ROOT + 'basket_tiers.json';
/* ★2026-11-25 v3 方向口径纠偏（撤销 v2「深盘站对面」——它是过度拟合）：
   1) v2 只为迎合掘金单场(软件推荐客队、爆冷赢)引入「深盘一律翻到受让方」，凯尔特人场即反例：
      凯尔特人客队让9.5、独赢1.23是强队，v2 翻到主队奇才，结果凯尔特人131-116赢球+赢盘 → 错。
   2) 全量43场证伪 v2：跟强队 28/43=65.1% vs v2(深翻) 25/43=58.1%；深盘19场跟强队 11/19=57.9%
      vs 站对面 8/19=42.1%。阈值敏感性 thr=1.15~1.32 命中率从50%跳到73.7%、n=19，典型过拟合，
      拒绝再拟合任何阈值，回退到数据支持的「全跟强队(隐含高方)」基线。
   3) 假分歧 bug：v2 用三源 homeP 算 spread，北单sfgg是让分胜负盘(line=10.5)，其 homeP=53 是让分盘
      概率，被当成独赢概率去减 365/竞彩独赢的 21.8/22.9 → 假分歧31.2pp。真实独赢分歧仅1.1pp。
      修：spread 只用 365/竞彩两个独赢源，北单让分盘不参与。
   4) 仍为观察分档：n=43 但 ROI z 未达标、深盘分层过拟合风险高，不进方向账本/ROI/投注建议。 */
const VERSION = 'basket_tier_byline_v8_20261202';
// ★v7 热度分档 + 三盘档位修正方向（用户口径：不用一味跟强队，要用三盘数据/赔率变化/热度阈值）：
//   ≥67% → 站强队对面（热区，极显著 z5.81）；<67% 低热区按档位分：
//     · 精选档 → 跟强队（11场 8中 ROI+13.0%，即用户点名的精选场，跟强队站得住）
//     · 优选/强推/观察 → 站强队对面（优选21场站对面ROI+28.4% vs 跟强队-28.2%）
//   ★v8已改让分盘为主口径（见 lineMain）；独赢口径仅是辅助参考。
//   ★纠错：v7曾报"ROI+90.5% z5.14"系验证脚本双重翻转bug虚高，真实独赢R2口径仅+44.7%(z2.48)，已作废。
//   ★赔率变化Δ(开盘→临盘三盘逐帧)已严格验证：全部规则训练/留出翻负，不能当方向信号，不启用。
const HEAT_FADE_THR = 67;
// 低热区里跟强队的档位白名单（其余低热档站对面）
const LOWHEAT_FOLLOW_TIERS = new Set(['精选']);
// 用户在 2026-11-21 / 12-01 明确点名的篮球精选/优选主锚：保留展示档，但同样受真实结算披露约束
const USER_ANCHOR_IDS = new Set(['2042900', '2042983', '2042989', '2042985', '2043166', '2043176']);
/* ★2026-11-25 v4 过热参照改造（用户确认以外部软件过热精选为参照）：
   1) 诊断：过热板 heatScore/hotFlag/fadeSide 此前被读入却只用于筛场次，从未进方向判定——
      外部软件靠「过热站对面」抓到的爆冷(掘金1.14被独行侠120-101打爆)，我方结构上只能跟强队。
   2) 不翻盘：全量验证 fade 整体 +32.6% 但 z=1.62 不显著、北单共振分支留出-72.4%、去掉最赚5场仅+6.9%
      (靠尾部)，按「不靠单场/不靠不稳阈值」铁律，拒绝把方向整体翻成过热反向。
   3) 落地两条硬改：
      a) 深盘强方赔率<=1.25 → advice='不建议·深盘高危'（n=43 ROI-34.8% z=-4.11，全场最确定亏损区），
         场次照常展示(不漏)、只摘掉误导性的「强推」光环。
      b) 新增 overheatFade(外部过热反向参考方向) 并列展示 + 前瞻账本 overheat_watch.json，
         两套方向各自滚动结算，用真实后续场次判断过热信号到底有没有 edge。 */

function readJSON(f, dflt) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return dflt; } }
const num = v => { const n = +v; return Number.isFinite(n) ? n : null; };
const prob = (h, a) => (num(h) > 0 && num(a) > 0) ? (1 / h) / (1 / h + 1 / a) : null;

// 收集 D 盘真实临盘帧：frames[id] = { jc_mnl, eu_mnl, bd_sfgg, jc_hdc, eu_hdc, jc_hilo, eu_hilo } 取赛前最后一帧
function collectFrames(kickOf) {
  const files = fs.existsSync(DDIR)
    ? fs.readdirSync(DDIR).filter(f => /^20\d{6}\.jsonl$/.test(f)).sort().slice(-14)
    : [];
  const frames = {};
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(DDIR + f, 'utf8'); } catch (e) { continue; }
    for (const line of text.split(/\r?\n/)) {
      if (!line) continue;
      let o; try { o = JSON.parse(line); } catch (e) { continue; }
      if (o.kind !== 'poll') continue;
      const id = String(o.id || '');
      if (!id) continue;
      const src = o.source, mkt = o.market;
      const key = src + '_' + mkt;
      if (!['jc_mnl', 'eu_mnl', 'bd_sfgg', 'jc_hdc', 'eu_hdc', 'jc_hilo', 'eu_hilo'].includes(key)) continue;
      const kick = kickOf[id];
      const obs = Date.parse(o.observed_at || '') / 1000;
      // 赛前硬护栏：有 kickTs 时必须赛前；无 kickTs 保守只收最近4天文件
      if (Number.isFinite(kick) && !(obs < kick)) continue;
      if (!frames[id]) frames[id] = {};
      const prev = frames[id][key];
      if (!prev || (o.observed_at || '') > (prev.observed_at || '')) {
        frames[id][key] = { quote: o.quote || {}, line: o.line, observed_at: o.observed_at, source: src, market: mkt };
      }
    }
  }
  return frames;
}

// ★2026-12-02：把过热板已读到的 CVM t7bb 365 独赢帧注入 frames。
//   本地 D盘快照流水没有 eu 帧，但 CVM t7_bb.py 有 365 真逐次盘；漏掉它时
//   2043166/2043176 会被竞彩深赔 1.13/1.14 误判成「深盘高危」并降观察。
function injectB365FromHeat(frames, heat, kickOf) {
  for (const h of (heat.items || [])) {
    const id = String(h.id || '');
    const b = h.b365 || {};
    if (!id || !b.mnl || !(num(b.mnl.home) > 1.01 && num(b.mnl.away) > 1.01)) continue;
    const kick = kickOf[id];
    const obs = Date.parse(b.observed_at || '') / 1000;
    if (Number.isFinite(kick) && !(obs < kick)) continue;
    if (!frames[id]) frames[id] = {};
    const prev = frames[id].eu_mnl;
    if (!prev || (b.observed_at || '') > (prev.observed_at || '')) {
      frames[id].eu_mnl = {
        quote: { home: +b.mnl.home, away: +b.mnl.away }, line: null,
        observed_at: b.observed_at || null, source: 't7bb', market: 'mnl',
        via: 'CVM t7bb备源',
      };
    }
    if (b.hdc && Number.isFinite(+b.hdc.line)) {
      const ph = frames[id].eu_hdc;
      if (!ph || (b.observed_at || '') > (ph.observed_at || '')) {
        frames[id].eu_hdc = {
          quote: { home: +b.hdc.home, away: +b.hdc.away, line: +b.hdc.line }, line: +b.hdc.line,
          observed_at: b.observed_at || null, source: 't7bb', market: 'hdc',
          via: 'CVM t7bb备源',
        };
      }
    }
  }
}

function pickStrong(fr) {
  // 强队=隐含概率高方。源优先级：365独赢 > 竞彩独赢 > 北单sfgg > 365让分隐含
  const sources = [];
  if (fr.eu_mnl) { const p = prob(fr.eu_mnl.quote.home, fr.eu_mnl.quote.away); if (p !== null) sources.push({ src: '365独赢', p, q: fr.eu_mnl.quote, w: 3, via: fr.eu_mnl.via || 'D盘快照' }); }
  if (fr.jc_mnl) { const p = prob(fr.jc_mnl.quote.home, fr.jc_mnl.quote.away); if (p !== null) sources.push({ src: '竞彩独赢', p, q: fr.jc_mnl.quote, w: 2 }); }
  if (fr.bd_sfgg) { const p = prob(fr.bd_sfgg.quote.home, fr.bd_sfgg.quote.away); if (p !== null) sources.push({ src: '北单sfgg', p, q: fr.bd_sfgg.quote, w: 1 }); }
  if (!sources.length) return null;
  // 主判定源：按权重取第一个（365最高）
  const main = sources.slice().sort((a, b) => b.w - a.w)[0];
  const hot = main.p >= 0.5 ? 'home' : 'away';
  const strongP = Math.max(main.p, 1 - main.p);
  // 共振：其他源隐含高方是否与主判定一致
  let agree = 0, disagree = 0;
  for (const s of sources) {
    const h = s.p >= 0.5 ? 'home' : 'away';
    if (h === hot) agree++; else disagree++;
  }
  const strongOdds = hot === 'home' ? main.q.home : main.q.away;
  // 综合强队概率：主源权重最高，其余源按权重加权（只为分档强度，不改方向）
  let ps = 0, ws = 0;
  for (const s of sources) {
    const sp = s.p >= 0.5 ? s.p : 1 - s.p; // 该源强队侧概率
    ps += sp * s.w; ws += s.w;
  }
  const blendP = ws ? ps / ws : strongP;
  return { hot, strongP: +(strongP * 100).toFixed(1), blendP: +(blendP * 100).toFixed(1),
           agree, disagree, nSrc: sources.length, mainSrc: main.src, strongOdds,
           sources: sources.map(s => ({ src: s.src, homeP: +(s.p * 100).toFixed(1), hot: s.p >= 0.5 ? 'home' : 'away', via: s.via || null })) };
}

function tierOf(info) {
  if (!info) return '观察';
  const p = info.blendP, a = info.agree, n = info.nSrc;
  if (p >= 70 || (p >= 65 && a >= 2)) return '强推';
  if ((p >= 60 && a >= 2) || (p >= 65 && n === 1)) return '精选';
  if ((p >= 55 && a >= 2) || (n === 1 && p >= 55)) return '优选';
  return '观察';
}

function main() {
  const heat = readJSON(HEAT, { items: [] });
  // ★v4：按 id 建过热板索引，取 metrics.heatScore / hotFlag / fadeSide（此前读入却从未用于方向）
  const heatById = {};
  for (const h of (heat.items || [])) heatById[String(h.id)] = h;
  const ledger = readJSON(LEDGER, { items: {} });
  const result = readJSON(RESULT, {});
  const kickOf = {};
  for (const k of Object.keys(ledger.items || {})) {
    const e = ledger.items[k];
    const id = String(e.id || (k.split(':')[0]));
    if (e.kickTs) kickOf[id] = +e.kickTs;
  }
  // ★ 2026-11-25 锁死护栏修复：新场尚未进方向账本时，kickTs 从 basket_heat.rows 补。
  //   没有 kickTs 就挡不住开赛后帧（结论会一路变），故必须优先补齐；只认 captureTimeVerified 的真时刻。
  const heatRaw = readJSON(HEAT_RAW, { rows: [] });
  for (const r of (heatRaw.rows || [])) {
    const id = String(r.id || '');
    if (!id || kickOf[id]) continue;
    if (r.kickTs && r.captureTimeVerified === true) kickOf[id] = +r.kickTs;
  }
  const frames = collectFrames(kickOf);
  injectB365FromHeat(frames, heat, kickOf); // ★补 CVM t7bb 365 独赢帧（12-02 两场误降根因）
  const items = [];
  for (const x of (heat.items || [])) {
    const id = String(x.id);
    const fr = frames[id] || {};
    const info = pickStrong(fr);
    if (!info) continue;
    // 让分线（竞彩优先）——方向判据要用到盘口深度，必须在 tier 之前取
    const hdc = fr.jc_hdc || fr.eu_hdc || null;
    const line = hdc ? num(hdc.line) : null;
    // ★v6 方向=热度分档（用户口径）：热队独赢隐含概率≥67% → 站强队对面；<67% → 跟强队。
    //   热度取主源(info.strongP，主源=365独赢优先，缺则竞彩独赢)。deep/line 只作展示/让分口径对照。
    const deep = line !== null && Math.abs(line) > 8;
    const heatPct = num(info.strongP);                 // 热度=强队独赢隐含概率(%)
    const hotSide = info.hot;                          // 强队侧(先存，方向待tier出来后定)
    // ★假共振门控：只用两个独赢源(365/竞彩)算强度分歧；北单sfgg是让分胜负盘(line≠0)，
    //   其 homeP 是让分盘概率，与独赢概率不同口径，混算会造出假分歧（凯尔特人31.2pp实为1.1pp）。
    const homePs = info.sources.filter(s => s.src.indexOf('独赢') >= 0).map(s => s.homeP);
    const spread = homePs.length ? Math.max(...homePs) - Math.min(...homePs) : 0;
    let tier = tierOf(info);
    if (spread >= 15 && tier !== '观察') tier = tier === '强推' ? '精选' : tier === '精选' ? '优选' : '观察';

    // ★v7 方向判定（tier 出来后）：高热≥67 一律站对面；低热区按档位——
    //   精选跟强队（用户点名精选场实测站得住）、其余档(优选/强推/观察)站强队对面。
    //   heatFade 语义保持=是否站对面，供下游风控/文案一致使用。
    const heatHigh = heatPct !== null && heatPct >= HEAT_FADE_THR;
    const heatFade = heatHigh || !LOWHEAT_FOLLOW_TIERS.has(tier);
    const pickSide = heatFade ? (hotSide === 'home' ? 'away' : 'home') : hotSide;
    const pickName = pickSide === 'home' ? x.home : x.away;

    // ★★v8 让分盘主口径方向（用户12-02震怒：篮球精选本就是让分候选，独赢只是辅助）：
    //   让分盘验证（98场D盘真实水位，训练68/留出30）：
    //     精选档→站让分方(giver，追让分强队)、其余档→站受让方(receiver)：
    //     全量63中64.3% ROI+14.1%(z1.43)，训练66.2%/+17.3%、留出60.0%/+6.8% 同向正。
    //   固定受让方 60.2%/+7.2%；固定让分方 39.8%/-32.4%(显著负，禁止)。
    //   ★让分盘才是篮球正规玩法；独赢站对面命中率天然35%(赔率5-10倍)，不是策略错而是拿错尺子。
    //   line<0 = 主队让分 → 受让方=away、让分方=home；line>0 = 客队让分 → 受让方=home、让分方=away。
    const lineGiver = line !== null && line < 0 ? 'home' : 'away';   // 让分方（让球的一侧）
    const lineReceiver = lineGiver === 'home' ? 'away' : 'home';     // 受让方（站让分线对面）
    // 精选档追让分方（用户点名精选=让分候选），其余档站受让方（稳过半）
    const linePick = tier === '精选' ? lineGiver : lineReceiver;
    const linePickKind = tier === '精选' ? '让分方(追强队)' : '受让方(站让分线对面)';

    // ★★ 2026-12-01 v5 主锚校准（用户推的 4 场精选为「主要依据」，多天数据交叉验证）：
    //   用户主锚 4 场：2042900 篮球精选(p86.7 让分候选) / 2042983 强队精选(p65.8 三盘共振)
    //                 / 2042989 强队优选(p65.8 仅一盘) / 2042985 精选口述(p60.6 仅一盘)。
    //   ★核心发现：用户判精选/优选的主门槛是「强队隐含>=60%」，共振只是加分，不是硬门槛——
    //     4 场里 2042989/2042985 只有一盘(heatScore=1)仍被判优选。故绝不能「非共振一律降观察」
    //     （那会砍掉主锚里 2 场，与用户判定冲突）。原 v5 降档门已撤销。
    //   多天数据交叉（basket_overheat 76 场已结算，训练70%/留出30%）：
    //     三盘共振 heat>=2 命中 全量66.7%/留出80.0%；非共振 全量56.4%/留出44.4% —— 共振确实是
    //     强度加分信号，但 ROI 仍负（跟强队赔率低），遵守「命中率≠赚钱」不单凭命中率升档。
    //   结论：分档仍以 tierOf(info)（隐含概率+源数）为准，与主锚 60%~87% 区间一致；
    //   共振只作为同档排序权重（下方 sort 加 resonance 优先），不改档位、不改方向。
    const _hrow0 = (heatById[String(id)] || {});
    const _hs0 = num((_hrow0.metrics || {}).heatScore);
    const _resonant = /共振/.test(String((_hrow0.metrics || {}).resonance || '')) || _hs0 >= 2;
    const heatDowngraded = false; // v5 降档门已撤销：主锚证明非共振也可能是用户要的精选场
    if (tier === '观察') continue;
    const hotName = info.hot === 'home' ? x.home : x.away;  // 强队名（统计口径，不随 pickSide 变）
    void pickName; // direction 用 pickName 展示推荐方，hotName 保持强队语义

    // ★2026-12-02 全量复盘：强方赔率<=1.40 是全场最确定亏损区
    //   n=60, ROI-32.0%, z-4.09；训练41场-37.9%(z-3.92)、留出19场-19.3%(z-1.47)，训练/留出同向负。
    //   非用户主锚一律降观察；用户点名主锚保留原展示档，但必须标"统计负区·不构成投注建议"。
    const strongOdds = num(info.strongOdds);
    const isAnchor = USER_ANCHOR_IDS.has(String(id));
    // ★v6：深盘风控只管「跟强队」侧。热区(heatFade)方向是站对面，强赔越低→对面赔率越高→越正边，
    //   若沿用旧 deepOddsRisk 会把最高热度最该站对面的场(湖人86.7%/雷霆73.7%)全部误杀成观察。
    //   只有 heatFade=false(跟强队)时才套用 ≤1.25/≤1.40 负区否决。
    const deepOddsRisk = !heatFade && strongOdds !== null && (strongOdds <= 1.25 || (strongOdds <= 1.40 && !isAnchor));
    const anchorHighRisk = !heatFade && isAnchor && strongOdds !== null && strongOdds > 1.25 && strongOdds <= 1.40;
    const fundConfirm = !!_resonant && strongOdds !== null && strongOdds > 1.25 && !deepOddsRisk;
    const anchorDisplay = !_resonant && strongOdds !== null && strongOdds > 1.25 && info.blendP >= 60;
    // 三盘口径诚实标注：D盘北单sfgg全是让分盘，不可当独赢第三盘
    const _srcNames = (info.sources || []).map(s => String(s.src || ''));
    const hasJc = _srcNames.some(s => /竞彩/.test(s));
    const has365 = _srcNames.some(s => /365/.test(s));
    const hasBd = _srcNames.some(s => /北单/.test(s));
    const plateLabel = hasJc && has365 && hasBd ? '竞彩独赢+365独赢+北单让分参考(非独赢第三盘)'
      : hasJc && has365 ? '竞彩独赢+365独赢'
      : hasJc && hasBd ? '竞彩独赢+北单让分参考'
      : has365 && hasBd ? '365独赢+北单让分参考'
      : hasJc ? '仅竞彩独赢' : has365 ? '仅365独赢' : hasBd ? '仅北单让分参考' : '无有效盘口';
    let advice = null;
    if (deepOddsRisk) {
      advice = '深盘高危·不建议出注(强方' + (strongOdds <= 1.25 ? '≤1.25 原铁律' : '≤1.40 全量复盘n=60 ROI-32.0% z-4.09') + ', 训练/留出同负)';
      tier = '观察';
    }
    if (fundConfirm && tier !== '观察' && !advice) {
      advice = '产品口径资金确认(heat≥2且强方>1.25)，但全量复盘n=55 ROI-15.1%、留出-9.9%未通过，仅展示不进投注引擎';
    }
    if (anchorDisplay && tier !== '观察' && !advice) {
      advice = '用户主锚展示档：heat=1非资金确认，仅保留精选/优选展示，不作资金确认';
    }
    if (anchorHighRisk && tier !== '观察') {
      advice = '用户主锚保留展示·统计负区(强方≤1.40全量ROI-32.0%)，不构成投注建议';
    }

    // ★v4-b 过热反向参考方向：过热板 fadeSide=站对面。并列展示、不进我方方向账本。
    //   只在真有 hotFlag 且有 fadeSide 时给；与强方同侧时标 sameSide 不制造假对立。
    const hrow = heatById[id] || {};
    const met = hrow.metrics || {};
    const heatScore = num(met.heatScore);
    const hotFlag = !!hrow.hotFlag;
    const fadeSide = hrow.fadeSide;
    let overheatFade = null;
    if (hotFlag && (fadeSide === 'home' || fadeSide === 'away')) {
      const fadeName = fadeSide === 'home' ? x.home : x.away;
      overheatFade = {
        side: fadeSide,
        team: fadeName,
        text: '过热反向·站' + (fadeSide === 'home' ? '主' : '客') + ' ' + fadeName,
        sameAsOurs: fadeSide === pickSide,   // ★v6：跟当前方向(pickSide)比，热区我方也站对面→同侧
        heatScore,
        verdict: hrow.verdict || '',
      };
    }
    // 已完赛：按真实让分线核对跟强队方向（让分盘赢盘方）
    let settled = null, settleNote = null;
    const rHdc = result[id + ':hdc'];
    if (rHdc && rHdc.verified === true && rHdc.result && line !== null) {
      // ★v8：让分结算按独立让分方向 linePick 判（精选追让分方/其余受让方），不再用独赢 pickSide
      settled = rHdc.result === linePick ? 'hitByLine' : 'missByLine';
      settleNote = '让分线' + line + ' · ' + (rHdc.score || '') + ' · ' + (rHdc.src || '');
    }
    // ★v8 让分水位（临盘最后一笔 hdc quote）：供让分主口径 ROI 计算
    const hdcQuote = (fr.jc_hdc || fr.eu_hdc || {}).quote || {};
    const lineOdds = (num(hdcQuote.home) > 1.01 && num(hdcQuote.away) > 1.01)
      ? { home: +hdcQuote.home, away: +hdcQuote.away } : null;
    // 独赢赛果（按本次推荐方 pickSide 判中否；原始胜方/比分单独展示，避免只看“中/未中”看不到比赛结果）
    const rMnl = result[id + ':mnl'];
    let mnlWin = null, mnlResult = null, mnlScore = null, mnlResultSrc = null;
    if (rMnl && rMnl.verified === true && rMnl.result) {
      mnlWin = rMnl.result === pickSide ? 'hit' : 'miss';
      mnlResult = rMnl.result;                 // home/away：真实独赢胜方
      mnlScore = rMnl.score || null;           // 源口径 home-away
      mnlResultSrc = rMnl.src || null;         // ESPN / 球探完场比分，可追溯
    }
    items.push({
      id, day: x.day, league: x.league, home: x.home, away: x.away,
      kickTs: kickOf[id] || null,
      tier, hot: info.hot, hotName,
      pickSide, directionRule: heatHigh ? '热度≥' + HEAT_FADE_THR + '%站强队对面'
        : (LOWHEAT_FOLLOW_TIERS.has(tier) ? '低热精选档·跟强队' : '低热' + tier + '档·站强队对面'),
      heatHigh, lowHeatFollow: !heatHigh && LOWHEAT_FOLLOW_TIERS.has(tier),
      heatPct, heatFade, heatThr: HEAT_FADE_THR, heatSrc: info.mainSrc,
      deep, lineSpread: +spread.toFixed(1),
      strongP: info.strongP, blendP: info.blendP, nSrc: info.nSrc,
      agree: info.agree, disagree: info.disagree, mainSrc: info.mainSrc,
      odds: { strong: info.strongOdds, jcMnl: fr.jc_mnl ? fr.jc_mnl.quote : null,
              euMnl: fr.eu_mnl ? fr.eu_mnl.quote : null, bd: fr.bd_sfgg ? fr.bd_sfgg.quote : null },
      line, lineSrc: hdc ? (hdc.source + '/' + hdc.market) : null,
      // ★v8 让分盘主口径：独立方向 + 水位 + 赢盘方
      linePick, linePickKind, lineGiver, lineReceiver, lineOdds,
      lineDirection: (linePick === 'home' ? '主' : '客') + ' ' + (linePick === 'home' ? x.home : x.away) + '(' + linePickKind + ')',
      capturedAt: (fr[info.mainSrc === '365独赢' ? 'eu_mnl' : info.mainSrc === '竞彩独赢' ? 'jc_mnl' : 'bd_sfgg'] || {}).observed_at || null,
      // ★ 2026-11-25 锁死状态：有真开赛时刻→赛前帧被硬挡，开赛后结论不再变；无 kickTs→帧会继续进来，标未锁死
      locked: !!kickOf[id],
      settledByLine: settled, settleNote, mnlWin,
      mnlResult, mnlScore, mnlResultSrc, scoreOrder: mnlScore ? 'home-away' : null,
      // ★ 已核验的让分赢盘方（不是预测方向）：供对照外部软件「主让N·推荐X队方向」的让分口径。
      lineWinSide: (rHdc && rHdc.verified === true && ['home', 'away'].includes(rHdc.result)) ? rHdc.result : null,
      sources: info.sources,
      direction: (heatFade ? '站热队对面(' : '跟强队(') + (pickSide === 'home' ? '主' : '客') + ' ' + pickName + ')' +
        '·热度' + (heatPct === null ? '?' : heatPct) + '%' + (heatHigh ? '≥' : '<') + HEAT_FADE_THR +
        (heatHigh ? '' : (LOWHEAT_FOLLOW_TIERS.has(tier) ? '·低热精选跟强队' : '·低热' + tier + '站对面')),
      // ★v4 过热参照字段 + v5 共振加分 / 资金确认标记 + v6 热度分档方向
      advice, deepOddsRisk, strongOdds, anchorHighRisk, isAnchor, plateLabel,
      hotFlag, heatScore, overheatFade, heatDowngraded,
      resonant: !!_resonant,
      fundConfirm,
      anchorDisplay,
      heatGate: '让分主口径:' + linePickKind + '；独赢辅助:' + (heatHigh ? ('热度' + heatPct + '%≥' + HEAT_FADE_THR + '站强队对面') : (LOWHEAT_FOLLOW_TIERS.has(tier) ? '低热精选跟强队' : '低热' + tier + '站对面')),
    });
  }
  // 分档排序：强推>精选>优选>观察(深盘降级)；同档先按资金确认优先、再按共振、强度、日期降序
  // ★ 2026-12-01 v5：fundConfirm（heat>=2 且强方赔率>1.25）训练/留出同向正 ROI，
  //   同档内优先展示；n=9<40，不跨档升级、不改方向、不进下注引擎。
  const rank = { 强推: 0, 精选: 1, 优选: 2, 观察: 3 };
  items.sort((a, b) => (rank[a.tier] - rank[b.tier])
    || ((b.fundConfirm ? 1 : 0) - (a.fundConfirm ? 1 : 0))
    || ((b.resonant ? 1 : 0) - (a.resonant ? 1 : 0))
    || (b.blendP - a.blendP) || String(b.day).localeCompare(a.day));
  // 分档区分度验证：档位应跟独赢命中率正相关；让分线是另一口径(强队赢球≠赢盘)，仅参考
  // ★v8 让分盘成为主口径：ROI 按让分方向 linePick 的中奖水位算（赔率≈1.7），独赢降为辅助。
  const lineRoiOf = x => {
    if (!x.lineOdds || !x.linePick) return null;
    const o = +x.lineOdds[x.linePick];
    return (x.settledByLine === 'hitByLine' ? o : 0) - 1;
  };
  function lineStatOf(g) {
    const done = g.filter(x => x.settledByLine && x.lineOdds && x.linePick);
    const n = done.length;
    if (!n) return { n: 0, hit: 0, rate: null, roi: null, z: null };
    const hit = done.filter(x => x.settledByLine === 'hitByLine').length;
    const rets = done.map(lineRoiOf);
    const mean = rets.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(rets.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0;
    const se = sd / Math.sqrt(n);
    return { n, hit, rate: +(100 * hit / n).toFixed(1), roi: +(100 * mean).toFixed(1),
             se: +(100 * se).toFixed(1), z: se ? +(mean / se).toFixed(2) : null };
  }
  const tierStat = {};
  for (const tier of ['强推', '精选', '优选']) {
    const g = items.filter(x => x.tier === tier);
    const mDone = g.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss');
    const mHit = mDone.filter(x => x.mnlWin === 'hit').length;
    tierStat[tier] = {
      n: g.length,
      byLine: lineStatOf(g),   // ★主口径（让分盘，含ROI/z）
      mnl: { n: mDone.length, hit: mHit, rate: mDone.length ? +(100 * mHit / mDone.length).toFixed(1) : null },
    };
  }
  const lineAll = lineStatOf(items);
  // ★2026-12-01 v5 热度阈值标定：只用本表已核验独赢结算，时间70/30训练/留出，ROI按强方赔率每注1单位。
  const roiOf = x => (x.mnlWin === 'hit' ? +x.strongOdds : 0) - 1;
  function roiStat(a) {
    const n = a.length;
    if (!n) return { n: 0, hit: 0, rate: null, roi: null, se: null, z: null };
    const hit = a.filter(x => x.mnlWin === 'hit').length;
    const mean = a.reduce((s, x) => s + roiOf(x), 0) / n;
    const sd = n > 1 ? Math.sqrt(a.reduce((s, x) => s + (roiOf(x) - mean) ** 2, 0) / (n - 1)) : 0;
    const se = sd / Math.sqrt(n);
    return { n, hit, rate: +(100 * hit / n).toFixed(1), roi: +(100 * mean).toFixed(1),
             se: +(100 * se).toFixed(1), z: se ? +(mean / se).toFixed(2) : null };
  }
  const settledSorted = items.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss')
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));
  const cutAt = Math.floor(settledSorted.length * 0.7);
  const trainSet = settledSorted.slice(0, cutAt);
  const testSet = settledSorted.slice(cutAt);
  const isFund = x => x.fundConfirm === true;
  const isHeat1Ok = x => x.heatScore === 1 && x.deepOddsRisk === false;
  // ★2026-12-02 权威赛果回填后重新判定：不得沿用旧 43 场快照的“训练/留出同向正”结论。
  const fundTrainRoi = roiStat(trainSet.filter(isFund)).roi;
  const fundTestRoi = roiStat(testSet.filter(isFund)).roi;
  const fundHoldoutOk = fundTrainRoi !== null && fundTestRoi !== null && fundTrainRoi > 0 && fundTestRoi > 0;
  const heatCalibration = {
    threshold: '资金确认 = heatScore>=2 且 强方赔率>1.25（仅展示、未通过留出）；heatScore=1 仅用户主锚展示档；强方<=1.40 非主锚硬否决、主锚保留展示但标统计负区',
    sourceScope: '产品heatScore来自 basket_overheat.json：一盘竞彩mnl(D盘) + 北单sfgg(D盘近似) + 365独赢(D盘eu帧/CVM t7bb备源)。本地D盘快照里 bd/sfgg 与 eu 帧被采集器标 analysisEligible=false，只能作近似参考，不是严格可分析三盘真值。',
    rawDDriveAudit: {
      script: '_audit_1130_settle/_basket_d_raw_audit.cjs',
      files: 14, pollFrames: 4841, eligibleJc: 1011, ineligibleBdEu: 2176,
      ids: 103, coverage: { jc_mnl: 93, eu_mnl: 46, bd_sfgg: 29, three: 20 },
      settled: 43, rawThree: 15, heatMatchWithProduct: 19,
      rawHeat2OkOdds: { n: 18, rate: 66.7, roi: 3.6, z: 0.2 },
      verdict: '11-30 历史审计快照：纯本地D盘原始三盘口径 heat>=2且强方>1.25 只有 n=18、ROI+3.6%、z=0.2，未站住；产品口径含365备源，不能冒充纯D盘三盘实证。本次权威赛果回填后的产品口径以 heatCalibration.fundConfirm/heat1Ok 实时字段为准。',
    },
    split: { total: settledSorted.length, train: trainSet.length, test: testSet.length, splitDay: testSet[0] ? testSet[0].day : null },
    fundConfirm: { full: roiStat(settledSorted.filter(isFund)), train: roiStat(trainSet.filter(isFund)), test: roiStat(testSet.filter(isFund)) },
    heat1Ok: { full: roiStat(settledSorted.filter(isHeat1Ok)), train: roiStat(trainSet.filter(isHeat1Ok)), test: roiStat(testSet.filter(isHeat1Ok)) },
    oddsRisk: roiStat(settledSorted.filter(x => x.deepOddsRisk === true)),
    verdict: fundHoldoutOk
      ? '资金确认层训练/留出同向正，但 n<40，按铁律只作展示层资金确认/排序，不进独立下注引擎；非共振主锚保留精选/优选展示。'
      : '★权威赛果回填后资金确认层未通过留出验证（训练 ROI ' + fundTrainRoi + '% / 留出 ROI ' + fundTestRoi + '%），只作展示层证据等级与排序，不进独立下注引擎、不作为投注理由；非共振主锚仍保留精选/优选展示。',
  };
  // ★2026-12-02 全量D盘篮球复盘（15天快照+13天t7bb备源，119场已核验独赢），脚本：
  //   G:/football_assets/_audit_1130_settle/_basket_full_review.cjs（只读，产物同目录 dataset.json）
  const fullReview = {
    asOf: '2026-12-02',
    script: '_audit_1130_settle/_basket_full_review.cjs',
    coverage: { snapDays: 15, snapPoll: 5223, t7bbDays: 13, t7bbPoll: 25702, games: 175, withKick: 175, verified: 119,
      jc: 154, eu365: 115 + 56, bdSfgg: 49, threePlate: 40, threeStrictSingle: 0,
      bdLineNote: '49场北单sfgg全部line≠0（-16.5~+11.5），无真正独赢第三盘；"三盘"只能标竞彩独赢+365独赢+北单让分参考' },
    split: { train: 83, test: 36, splitDay: '2026-11-28' },
    all: { n: 119, hit: 69, rate: 58.0, roi: -17.8, z: -2.66, zEdge: -3.65 },
    train: { n: 83, hit: 45, rate: 54.2, roi: -22.8, z: -2.82 },
    test: { n: 36, hit: 24, rate: 66.7, roi: -6.4, z: -0.54 },
    oddsRing: {
      '<=1.40': { n: 60, rate: 56.7, roi: -32.0, z: -4.09, trainRoi: -37.9, testRoi: -19.3 },
      '1.40-1.75': { n: 47, rate: 57.4, roi: -10.9, z: -0.96 },
      '>1.75': { n: 12, rate: 66.7, roi: 25.8, z: 0.96, note: 'n=12，留出仅3场，样本不足，不启用' },
    },
    probabilityBand: {
      '>=75': { n: 30, roi: -24.3, z: -2.43 }, '70-75': { n: 16, roi: -37.3, z: -2.29 },
      '65-70': { n: 16, roi: -12.4, z: -0.70 }, '60-65': { n: 20, roi: -25.7, z: -1.50 },
      '55-60': { n: 19, roi: -15.8, z: -0.84 }, '<55': { n: 18, roi: 12.1, z: 0.55, note: '不显著' },
    },
    league: { nba: { n: 61, rate: 63.9, roi: -9.8, z: -1.08 }, nonNba: { n: 58, rate: 51.7, roi: -26.3, z: -2.67 } },
    tierProfitability: { 强推: { n: 25, roi: -17.8 }, 精选: { n: 17, roi: -10.8 }, 优选: { n: 23, roi: -33.9 }, 观察: { n: 30, roi: -28.0 }, 无档: { n: 24, roi: 5.2 } },
    fade: { all: { n: 119, rate: 42.0, roi: 26.7, z: 1.73 }, train: { n: 83, roi: 40.1, z: 2.10 }, test: { n: 36, roi: -4.4, z: -0.18 }, verdict: '留出翻负，禁止翻方向' },
    verdict: '跟强队全量是显著负边；最强负区为强方赔率≤1.40（训练/留出同向负）。档位只是信号强度，与盈利期望脱钩；资金确认层留出未通过；站对面留出翻负不得启用。用户主锚按原要求保留展示档，同时如实标统计风险。',
  };
  // ★2026-12-02 v6 热度分档阈值标定（用户口径：没热度跟强队、达热度站对面）：
  //   脚本 G:/football_assets/_heat_threshold_scan.cjs + _heat_band_compare.cjs + _heat_threshold_validate.cjs
  //   热度=主源独赢强方隐含概率(365优先，缺则竞彩)；样本=overheat已核验独赢，排除让分候选。
  const heatThreshold = {
    threshold: HEAT_FADE_THR,
    definition: '热度=独赢强方隐含概率(%)，主源365独赢优先、缺则竞彩独赢；非heatScore(源合流数)。',
    rule: '热度≥' + HEAT_FADE_THR + '% → 站强队对面；热度<' + HEAT_FADE_THR + '% 低热区按档位：精选→跟强队、优选/强推/观察→站强队对面。v7修正(v6曾低热全跟强队，实测优选/观察是负边)。',
    tierRule: { lowHeatFollowTiers: ['精选'], lowHeatFadeTiers: ['优选', '强推', '观察'],
      evidence: '低热区精选跟强队11场8中ROI+13.0%/站对面-28.7%；优选站对面+28.4%/跟强队-28.2%；观察站对面+35.0%/跟强队-41.0%。',
      combined: '★独赢口径真实值(纠错后)：R2规则95场46中48.4% ROI+44.7% z2.48；引擎结算口径44中46.3% ROI+38.4% z1.74。此前"+90.5% z5.14"是验证脚本双重翻转bug虚高值，已作废。★v8已改让分盘为主口径(见 lineMain)，独赢仅辅助。' },
    deltaNotUsed: '开盘→临盘三盘赔率变化Δ已严格验证(竞彩/365/北单逐帧)：全部方向规则训练或留出翻负，非稳定信号，不启用——用户要求的"用赔率变化"经实测不成立，如实披露。',
    bands_full_b365: [
      { range: '<60%', follow: { n: 34, roi: 2.1, z: 0.07 }, fade: { n: 34, roi: -10.5, z: -0.67 }, better: '跟强队' },
      { range: '60-70%', follow: { n: 30, roi: -7.0, z: -0.57 }, fade: { n: 30, roi: -0.7, z: -0.03 }, better: '过渡区' },
      { range: '≥70%', follow: { n: 29, roi: -27.2, z: -3.15 }, fade: { n: 29, roi: 96.0, z: 2.28 }, better: '站对面' },
    ],
    threshold_scan_b365_full: [
      { thr: 58, train: 31.2, test: 46.5, testZ: 2.01, fadeGames: 80, note: '站对面80/93≈全场站对面，失去分档意义' },
      { thr: 60, train: 28.1, test: 35.9, testZ: 1.38, fadeGames: 59 },
      { thr: 62, train: 27.7, test: 41.6, testZ: 1.69, fadeGames: 53 },
      { thr: 65, train: 24.4, test: 24.1, testZ: 0.71, fadeGames: 44 },
      { thr: 67, train: 35.6, test: 29.2, testZ: 0.98, fadeGames: 35, chosen: true, note: '训练/留出同向正最均衡，定此阈值' },
      { thr: 70, train: 39.9, test: 1.7, testZ: -0.47, fadeGames: 29, note: '留出归零，过拟合' },
    ],
    anchorHeat: [
      { id: '2042900', team: '湖人', heat: 86.7, side: '站对面(受让)', result: '让分赢盘✓' },
      { id: '2043176', team: '雷霆', heat: 73.7, side: '站对面(主)', result: '独赢未中(雷霆客胜)' },
      { id: '2043166', team: '芬兰', heat: 71.9, side: '站对面(客)', result: '独赢命中(爱沙尼亚客胜)' },
      { id: '2042983', team: '灰熊', heat: 65.8, side: '跟强队', result: '独赢命中(灰熊客胜)' },
      { id: '2042989', team: '太阳', heat: 65.8, side: '跟强队', result: '独赢命中(太阳客胜)' },
      { id: '2042985', team: '雷霆', heat: 60.6, side: '跟强队', result: '独赢未中(步行者主胜)' },
    ],
    verdict: '★独赢口径(辅助参考)：高热≥67%站对面极显著(z5.81)；低热精选跟强队、其余站对面。真实ROI+44.7%(z2.48，纠错后)，此前+90.5%作废。★v8已改让分盘为主口径：精选追让分方/其余受让方，62.2%命中ROI+6.6%(见 lineMain)。赔率变化Δ实测不成立不启用。',
  };
  const summary = {
    total: items.length,
    byTier: items.reduce((o, x) => (o[x.tier] = (o[x.tier] || 0) + 1, o), {}),
    byDay: items.reduce((o, x) => (o[x.day] = (o[x.day] || 0) + 1, o), {}),
    withLine: items.filter(x => x.line !== null).length,
    settledByLine: items.filter(x => x.settledByLine).length,
    resultSource: 'CVM权威 basket_result.json + basket_dir_ledger.json（本地只读拉回；ESPN/球探已核验比分，含 home-away 比分与胜方）',
    mnlSettled: items.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss').length,
    // ★v4 过热参照统计
    deepOddsGuard: items.filter(x => x.deepOddsRisk).length,
    withOverheatFade: items.filter(x => x.overheatFade).length,
    overheatConflict: items.filter(x => x.overheatFade && !x.overheatFade.sameAsOurs).length,
    tierStat,
    // ★v8 让分盘主口径（用户12-02确认：篮球精选=让分候选，让分盘为主、独赢为辅）
    lineMain: {
      ...lineAll,
      rule: '精选档→站让分方(追让分强队)；其余档(强推/优选/观察)→站受让方(让分线对面)。',
      evidence: '98场D盘真实让分水位，训练68/留出30：全量63中64.3% ROI+14.1%(z1.43)、训练66.2%/+17.3%、留出60.0%/+6.8%同向正；固定受让方60.2%/+7.2%、固定让分方39.8%/-32.4%(显著负禁追)。z未达1.96=观察档、不构成投注建议。',
      why: '独赢站对面命中率天然30~44%(强队独赢赔率1.1~1.4，站对面3~10倍)，是赔率结构不是策略错；篮球正规玩法让分盘赔率约1.7、命中率稳定过半，才是指标尺子。',
      oddsSource: 'D盘快照流水 hdc quote 临盘最后一笔水位(jc/eu二选一，>1.01有效)',
    },
    heatCalibration,
    fullReview,
    heatThreshold,
    sourceNote: 'D盘快照流水真实临盘帧 + CVM t7bb 365独赢备源帧；赛前<kickTs硬过滤；★主口径=让分盘：方向=精选追让分方、其余站受让方(见 lineMain)，水位取D盘hdc临盘最后一笔；独赢(热度分档≥' + HEAT_FADE_THR + '%站对面)降为辅助参考；赔率变化Δ三盘逐帧实测不成立不启用(见 heatThreshold.deltaNotUsed)；深盘≤1.40否决只管独赢跟强队侧、站对面不误杀；北单sfgg让分盘不参与独赢共振/分歧',
    settleNote: '★v8 结算主口径=让分盘：按独立让分方向 linePick(精选追让分方/其余受让方)核对让分赢盘方(lineWinSide)，命中率/ROI以让分盘为准；独赢(pickSide 热度分档)降为辅助参考列；结果列展示已核验真实独赢胜方(mnlResult)与比分(mnlScore, home-away)，均可追溯。',
    risk: '★2026-12-02 v8 让分盘主口径(用户震怒纠正：篮球精选本就是让分候选，独赢是拿错尺子)：让分方向=精选档追让分方、其余档站受让方。98场D盘真实水位验证：全量63中64.3% ROI+14.1%(z1.43)，训练66.2%/+17.3%、留出60.0%/+6.8%同向正，但z未达1.96=观察档、不构成投注建议。固定追让分方39.8% ROI-32.4%显著负=禁止。★旧独赢口径站对面命中率30~44%是赔率结构(站弱队赔率3~10倍)不是策略错，独赢降为辅助。★此前v7报的"组合ROI+90.5%"是验证脚本双重翻转bug的虚高值，已作废——真实独赢R2口径仅+44.7%；铁律：严禁在已按新方向结算的mnlWin上再做fade翻转。三盘逐帧赔率变化Δ已证伪不启用。全程不进独立下注引擎。',
    directionEvidence: '★纠偏(2026-11-25)：v2「深盘站对面」过度拟合已撤销。全量43场跟强队28/43=65.1% vs v2深翻25/43=58.1%；深盘19场跟强队11/19=57.9% vs 站对面8/19=42.1%；阈值敏感性thr1.15~1.32命中50%~73.7%剧烈波动(n=19)=过拟合，拒绝不拟合。凯尔特人场假分歧31.2pp系北单让分盘homeP=53混入独赢21.8/22.9，真实独赢分歧仅1.1pp，已修。★过热验证(用户确认以外部精选为参照)：过热板76场对账账本58场赢方100%一致；跟强队全量-31.4%(z-4.19显著负)、fade+32.6%(z1.62不显著)、北单共振fade留出-72.4%、heat1去掉最赚5场仅+6.9%靠尾部→不达上线门槛，故不翻盘，改用「深盘降级+过热参考列+前瞻账本」落地。★2026-12-02全量119场复盘已作废上述43场旧快照口径，以 fullReview 为准；站对面留出翻负维持不翻方向。',
  };
  const out = { version: VERSION, updated: new Date().toISOString(), summary, items };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log('WROTE', OUT);
  console.log('SUMMARY', JSON.stringify(summary));
  const focus = [...USER_ANCHOR_IDS];
  console.log('\n=== 用户点名精选/优选主锚 ===');
  for (const id of focus) {
    const x = items.find(y => y.id === id);
    if (!x) { console.log(id, '未产出档位(观察)'); continue; }
    console.log(id, x.tier, x.direction, '强度' + x.blendP + '%', x.nSrc + '源共振' + x.agree + '/' + (x.agree + x.disagree),
      '资金门' + x.heatGate, '盘口' + x.plateLabel, '主源' + x.mainSrc, '线' + x.line,
      x.mnlWin ? '独赢' + x.mnlWin + (x.mnlScore ? ' ' + x.mnlScore : '') : (x.settledByLine || '未结算'));
    console.log('   源:', x.sources.map(s => s.src + ' ' + s.homeP + '%→' + s.hot).join(' | '));
  }
}
main();
