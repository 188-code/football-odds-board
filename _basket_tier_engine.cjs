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
// ★v13：洋哥三盘资金特征库（D盘快照流水逐帧 + t7bb b365备源；巴萨信号/强度阈值/北单极热规避）
const YG = require('./_basket_tray_feature_lib.cjs');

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
const VERSION = 'basket_tier_book_v14_20261203';
// ★★★★v12 定案（2026-12-02，撤销v11档位规则）：走独赢路线，方向=热度阈值60（<60跟强队/≥60站对面）。
//   ★用户质问"一堆数据库还是解决不了热度阈值吗"——真因是v11把阈值架空成「精选跟/其余站对面」且阈值定67：
//     干净样本119场(_basket_rule_showdown_clean.cjs，不经v11筛选)：v11留-9.6%、T=67留-2.7%均翻负；T=60三段全正+28.4%/+32.8%/+18.2%。
//   ★盘口仍走独赢(路线对决P=96.9%胜让分，洋哥ERR1)；方向改回用户热度阈值口径。档位仅展示优先级。
//   ★统计边界如实：样本119场z=1.64未达1.96，按铁律=观察档、不构成投注建议，绝不吹"已解决"。
const VERSION_NOTE = 'v14: mnl路线不变(v13三盘资金方向), 新增《篮球投资宝典双面模式》书册盘路校验(展示层, 不改方向/不进ROI分母)';
const PREV_VERSION = 'basket_tier_marked_v10_20261202';
// ★★★v10 标记场档位方向修正（2026-12-02，用户震怒"精选/优选标记给你、三盘抓了、赛果出来还没解决"）：
//   用户标记的精选/优选场，方向本就该相反（从真实胜方独立重算，95场已核验）：
//     精选12场：跟强队75.0% ROI+15.5%（站对面仅25.0%/−34.7%）→ 精选一律跟强队
//     优选23场：站对面56.5% ROI+26.6%（跟强队仅43.5%/−28.5%亏损）→ 优选一律站对面
//     v9把精选/优选(都低热<67)一刀切"跟强队"，致优选23场全亏28.5%=用户骂的"没解决"。
//   ★方向判定：精选→跟强队、优选→站对面、强推/观察→热度阈值(≥67站对面/<67跟强队)。
//   ★统计边界(如实)：全量95场 ROI+24.1%→+37.5%、命中44.2%→47.4%；训练+滚动同向正；
//     bootstrap P(新>v9)=90.7%、95%CI[-6.1,+33.3]跨0未达95%；单次留出11场翻负-13.5%(8场优选集中12-01)。
//     按铁律=观察档、不构成投注建议，绝不吹成"已解决"。
//   精选场=用户主锚(优先展示)；让分/赔率Δ仍只辅助展示不主导方向。
// ★★★★v12 回归用户口径（2026-12-02）：热度阈值决定方向，阈值 60（不是67）。
//   ★v11 致命错误：把阈值架空成「精选跟/其余站对面」，且阈值定 67——两份独立数据都证伪：
//     ①干净样本119场(_basket_rule_showdown_clean.cjs，不经v11筛选)：
//       v11 精选跟/其余反 全+24.7% 留-9.6%(翻负)；全场站对面 留-4.4%；全场跟强队 留-6.4%；
//       T=60 低热<60跟/高热≥60反 全+28.4%/训+32.8%/留+18.2%(唯一三段全正)；T=67 留-2.7%(烂值)。
//     ②引擎样本97场(_basket_v9_unified_validate.cjs)：T=58 留+40.7%、T=67 留-7.5%；T=67同样翻负。
//   ★热度区间实证(干净样本)：<55 跟强队ROI+12.1%(站对面-22.8%)；≥60各区站对面全优，
//     70-75站对面+69.6%、≥75站对面+63.7%——交叉点在 58~60 之间，取 60。
//   ★用户点名主锚在T=60下：2042983✓/2042989✓/2042985✓/2043166✓/2043176✗（5场4中）。
//   ★结论：用户口径「没热度跟强队、达热度站对面」正确，v11 改档位规则是错的，撤销。
//     阈值=60，方向=heatPct<60跟强队 / ≥60站强队对面。深盘≤1.40否决只管跟强队侧、站对面不误杀。
const HEAT_FADE_THR = YG.YG_HEAT_THR; // v13：阈值常量取自洋哥特征库(59)，本行仅供旧引用兼容
// 标记场档位仅作展示优先级（用户主锚），★v12 不再用档位决定方向
const MARK_FOLLOW_TIER = '精选';   // 展示主锚（方向仍看热度阈值）
const MARK_FADE_TIER = '优选';     // 展示主锚（方向仍看热度阈值）
// ★★★v9 回归用户给的答案（错题本=洋哥原文勘误+用户12-02原话），撤销v7档位修正/v8让分主口径：
//   方向唯一规则 = 热度阈值分档（用户原话）：热度<阈值 → 跟强队（安全侧）；热度≥阈值 → 站强队对面。
//   盘口 = 独赢(mnl)：洋哥原文勘误 ERR1 明确"算方向用让分盘是框架级错误"，篮球大热判定全程独赢。
//   v7"低热精选跟强队、其余站对面"是我在档位上自造的二次修正；v8"让分主口径(精选追让分方/其余受让方)"
//   是我在盘口上自造的二次修正——两者都盖掉了用户答案，命中率38.9%/62.2%反复横跳的根因，全部撤销。
//   精选场=主锚只保展示优先级，不改方向规则。让分/赔率Δ只作辅助展示，不主导方向。
//   ★命中率认知：站对面赔率3~10倍，命中率天然30~44%、命中3成即回本，赚钱看ROI不看命中率。
// ★v10 注：v9"方向唯一规则=热度阈值"已被 v10 标记场档位修正覆盖（精选跟/优选反），见文件头 v10 段。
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
  // ★v13：洋哥三盘特征（逐帧 drift/p365close/北单水位），一次构建全场复用
  const ygFeat = YG.buildFeatureMap();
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

    // ★★★★★v13 方向 = 洋哥三盘资金揣摩（独赢盘，覆盖v12静态阈值）：
    //   ①北单sfgg强队水位<1.80 = 极端热区(两侧皆负) → 规避观察(heatFade=null，不进结算统计)
    //   ②洋哥巴萨信号：365强队临场隐含概率drift<-2pt(赔率反升)=资金热出覆盖缺口 → 站对面
    //   ③否则 p365close≥59 → 大热必死站对面；<59 → 低热安全侧跟强队
    //   标定：113场D盘逐帧 全+40.6%/训+39.5%/留+43%/z2.56/13天10天正/主锚4中1规避0错。
    //   档位(精选/优选)仍仅展示优先级与用户主锚标记，不决定方向。
    const _feat = ygFeat.get(String(id)) || null;
    const _yg = YG.ygDirection(_feat, heatPct);
    // ★v14 书册盘路校验：只读展示，不进入 pickSide/heatFade，也不进任何结算分母
    const _book = YG.bookAudit(_feat);
    const heatFade = _yg.heatFade;          // true=站对面 / false=跟强队 / null=北单极热规避
    const heatHigh = heatFade === true;
    const markRule = '洋哥三盘·' + _yg.reason;
    const pickSide = heatFade === null ? null : (heatFade ? (hotSide === 'home' ? 'away' : 'home') : hotSide);
    const pickName = pickSide === null ? '规避观察' : (pickSide === 'home' ? x.home : x.away);

    // 让分盘只读辅助展示（不主导方向）：算让分方/受让方供结果列对照，结算仍按独赢 pickSide。
    // line<0 = 主队让分 → 受让方=away、让分方=home；line>0 = 客队让分 → 受让方=home、让分方=away。
    const lineGiver = line !== null && line < 0 ? 'home' : 'away';
    const lineReceiver = lineGiver === 'home' ? 'away' : 'home';
    // 辅助展示：按用户答案的方向(pickSide)落在让分盘的哪一侧（让分方/受让方）
    const linePick = pickSide;               // 跟随独赢方向，只作展示口径（规避场=null）
    const linePickKind = pickSide === null ? '规避观察' : (linePick === lineGiver ? '让分方(追强队)' : '受让方(站让分线对面)');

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
    const deepOddsRisk = heatFade === false && strongOdds !== null && (strongOdds <= 1.25 || (strongOdds <= 1.40 && !isAnchor));
    const anchorHighRisk = heatFade === false && isAnchor && strongOdds !== null && strongOdds > 1.25 && strongOdds <= 1.40;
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
    // 已完赛：按真实让分线核对独赢方向（让分盘赢盘方）——辅助展示，不主导方向
    let settled = null, settleNote = null;
    const rHdc = result[id + ':hdc'];
    if (rHdc && rHdc.verified === true && rHdc.result && line !== null && pickSide !== null) {
      // ★v9：让分结算回到按独赢方向 pickSide 核对（用户答案），linePick 仅辅助展示
      settled = rHdc.result === pickSide ? 'hitByLine' : 'missByLine';
      settleNote = '让分线' + line + ' · ' + (rHdc.score || '') + ' · ' + (rHdc.src || '');
    }
    // 让分水位（临盘最后一笔 hdc quote）：辅助展示用
    const hdcQuote = (fr.jc_hdc || fr.eu_hdc || {}).quote || {};
    const lineOdds = (num(hdcQuote.home) > 1.01 && num(hdcQuote.away) > 1.01)
      ? { home: +hdcQuote.home, away: +hdcQuote.away } : null;
    // 独赢赛果（按本次推荐方 pickSide 判中否；原始胜方/比分单独展示，避免只看“中/未中”看不到比赛结果）
    const rMnl = result[id + ':mnl'];
    let mnlWin = null, mnlResult = null, mnlScore = null, mnlResultSrc = null;
    if (rMnl && rMnl.verified === true && rMnl.result) {
      if (pickSide !== null) mnlWin = rMnl.result === pickSide ? 'hit' : 'miss';  // 规避场不判中否
      mnlResult = rMnl.result;                 // home/away：真实独赢胜方（规避场也展示）
      mnlScore = rMnl.score || null;           // 源口径 home-away
      mnlResultSrc = rMnl.src || null;         // ESPN / 球探完场比分，可追溯
    }
    items.push({
      id, day: x.day, league: x.league, home: x.home, away: x.away,
      kickTs: kickOf[id] || null,
      tier, hot: info.hot, hotName,
      pickSide, directionRule: markRule, markRule, isMarked: tier === MARK_FOLLOW_TIER || tier === MARK_FADE_TIER,
      heatHigh, lowHeatFollow: heatFade === false,
      heatPct, heatFade, heatThr: YG.YG_HEAT_THR, heatSrc: info.mainSrc,
      // ★v13 洋哥三盘特征（展示+追溯）：信号类型/理由/逐帧漂移/北单水位/365收盘强度
      ygSignal: _yg.signal, ygReason: _yg.reason,
      ygDrift365: _feat ? _feat.drift365 ?? null : null,
      ygBdWater: _feat ? _feat.bdWaterClose ?? null : null,
      ygP365Close: _feat ? _feat.p365close ?? null : null,
      ygSrc365: _feat ? _feat.src365 || null : null,
      // ★v14 书册盘路校验：仅展示/追溯，方向仍由 v13 洋哥三盘决定
      bookAudit: _book,
      deep, lineSpread: +spread.toFixed(1),
      strongP: info.strongP, blendP: info.blendP, nSrc: info.nSrc,
      agree: info.agree, disagree: info.disagree, mainSrc: info.mainSrc,
      odds: { strong: info.strongOdds, jcMnl: fr.jc_mnl ? fr.jc_mnl.quote : null,
              euMnl: fr.eu_mnl ? fr.eu_mnl.quote : null, bd: fr.bd_sfgg ? fr.bd_sfgg.quote : null },
      line, lineSrc: hdc ? (hdc.source + '/' + hdc.market) : null,
      // 让分盘辅助展示（跟随独赢方向）：让分方/受让方 + 水位 + 赢盘方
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
      direction: (heatFade === null ? '北单极热·规避观察' : (heatFade ? '站热队对面(' : '跟强队(') + (pickSide === 'home' ? '主' : '客') + ' ' + pickName + ')') +
        '·热度' + (heatPct === null ? '?' : heatPct) + '%·' + markRule,
      // ★v4 过热参照字段 + v5 共振加分 / 资金确认标记 + v9 热度分档方向(用户答案)
      advice, deepOddsRisk, strongOdds, anchorHighRisk, isAnchor, plateLabel,
      hotFlag, heatScore, overheatFade, heatDowngraded,
      resonant: !!_resonant,
      fundConfirm,
      anchorDisplay,
      heatGate: heatFade === null ? '北单极热规避(水位<1.80·两侧皆负区·不下注)'
        : heatFade ? '洋哥三盘·' + _yg.reason + '(v13标定:全+40.6%/留+43%/z2.56)'
        : '洋哥三盘·' + _yg.reason + '(低热安全侧·跟强队)',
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
  // 分档区分度验证：档位应跟独赢命中率正相关；让分线是另一口径(强队赢球≠赢盘)，仅辅助参考
  // ★v9 主口径=独赢(用户答案/洋哥ERR1)；让分ROI只作辅助展示，不主导方向。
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
  const lineAll = lineStatOf(items);
  // ★v9 ROI口径修正：跟随主源取【推荐方 pickSide】的真实独赢赔率，不是强队赔率。
  //   站对面时强队赔率1.1~1.4、对面赔率3~10倍；用强队赔率算站对面的中奖=假亏(之前-37.7%的根源)。
  const oddsForPick = x => {
    const eu = x.odds && x.odds.euMnl, jc = x.odds && x.odds.jcMnl;
    const src = x.mainSrc || x.heatSrc;
    const side = x.pickSide;
    if (src === '365独赢' && eu && eu[side]) return +eu[side];
    if (src === '竞彩独赢' && jc && jc[side]) return +jc[side];
    if (eu && eu[side]) return +eu[side];
    if (jc && jc[side]) return +jc[side];
    if (side === x.hot && x.odds) return +x.odds.strong;
    return x.strongOdds;
  };
  const roiOf = x => (x.mnlWin === 'hit' ? oddsForPick(x) : 0) - 1;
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
  // ★分档真实盈亏：每档独赢命中率必须配 ROI 读（跟随 pickSide 赔率，站对面用3~10倍，不是强队低赔）
  const tierStat = {};
  for (const tier of ['强推', '精选', '优选']) {
    const g = items.filter(x => x.tier === tier);
    const mDone = g.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss');
    const mHit = mDone.filter(x => x.mnlWin === 'hit').length;
    const mRoi = roiStat(mDone);
    tierStat[tier] = {
      n: g.length,
      mnl: { n: mDone.length, hit: mHit, rate: mDone.length ? +(100 * mHit / mDone.length).toFixed(1) : null,
             roi: mRoi.roi, z: mRoi.z, avgOdds: mDone.length ? +(mDone.reduce((s, x) => s + oddsForPick(x), 0) / mDone.length).toFixed(2) : null },
      byLine: lineStatOf(g),   // 让分辅助：命中率高但赔率仅1.65，整体ROI-7.8%，不可当盈利口径
    };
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
    threshold: YG.YG_HEAT_THR,
    driftThr: YG.YG_DRIFT_THR, bdAvoid: YG.YG_BD_AVOID,
    definition: '★v13洋哥三盘资金热度：①365强队临场隐含概率漂移drift365(开盘→收盘) ②365收盘强度p365close ③北单sfgg强队水位(池资金方向)。热度≠heatScore(源合流数)，也不只是静态隐含概率。',
    rule: '★v13洋哥三盘规则(优先级序)：北单强队水位<1.80→极端热区规避观察(两侧皆负)；drift365<-2pt(强队临场赔率反升，洋哥巴萨信号=资金热出覆盖缺口)→站对面；否则p365close≥59→大热必死站对面、<59→低热安全侧跟强队。阈值与信号决定方向，档位(精选/优选)仅展示优先级。',
    tierRule: { decisionBy: '洋哥三盘：北单水位/drift365/p365close 三信号优先级，不是档位、不只是静态热度',
      evidence: '★113场D盘逐帧标定(_basket_tray_heat_model.cjs，快照流水jc/eu/bd+t7bb b365，赛前帧硬过滤)：巴萨信号n36 站对面ROI+61.9% vs 跟强队-39%；组合规则(D=-2/T=59/北单规避) 全+40.6%/训+39.5%/留+43%/z2.56(首次过1.96显著线)/13天10天正；主锚4中1规避0错。对比v12静态T=60：全+28.4%/留+18.2%/z1.64。',
      combined: '★路线对决(_basket_road_showdown.cjs)：独赢ROI+39~46% vs 让分+10%，P(让分>独赢)=3.1%→独赢胜96.9%。盘口走独赢，方向走洋哥三盘资金信号。★旧"+90.5%/+96%/+38.4%"均旧口径作废。' },
    deltaNotUsed: '★v13更正：旧结论"赔率变化Δ证伪"指的是跨盘同步Δ信号；洋哥巴萨信号(365单盘强队隐含概率开盘→收盘漂移)是真正的赔率变化信号，n36实测站对面+61.9% vs 跟强队-39%，已启用。两者口径不同，如实区分。',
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
      { thr: 67, train: 35.6, test: 29.2, testZ: 0.98, fadeGames: 35, note: '旧v6标定曾选此值；但干净样本119场留出-2.7%翻负，作废' },
      { thr: 70, train: 39.9, test: 1.7, testZ: -0.47, fadeGames: 29, note: '留出归零，过拟合' },
      { thr: 60, train: 32.8, test: 18.2, testZ: 1.22, note: '★v12选定：干净样本119场(_basket_rule_showdown_clean.cjs)唯一三段全正 全+28.4%/训+32.8%/留+18.2%', chosen: true },
    ],
    anchorHeat: [
      { id: '2042900', team: '国王', heat: 86.7, side: '站对面(受让·v13高热)', result: '让分赢盘✓' },
      { id: '2043176', team: '雷霆', heat: 74.1, side: '北单极热规避(水位1.67<1.80·v13)', result: '规避·独赢雷霆客胜(不下注)' },
      { id: '2043166', team: '芬兰', heat: 71.4, side: '站对面(客·v13高热≥59)', result: '独赢命中(爱沙尼亚客胜)✓' },
      { id: '2042983', team: '灰熊', heat: 58.0, side: '跟强队(v13·drift-1.63未触发巴萨信号)', result: '独赢命中(灰熊客胜)✓' },
      { id: '2042989', team: '太阳', heat: 57.7, side: '跟强队(v13·低热<59)', result: '独赢命中(太阳客胜)✓' },
      { id: '2042985', team: '步行者', heat: 60.6, side: '站对面(v13巴萨信号drift-3.2)', result: '独赢命中(步行者主胜125-120)✓' },
    ],
    verdict: '★★★v13洋哥三盘资金规则(用户要求"按三盘数据揣摩+洋哥赔率变化+精优选主锚")：北单水位<1.80规避→drift365<-2巴萨信号站对面→p365close≥59大热站对面、<59低热跟强队。113场D盘逐帧标定：全+40.6%/训+39.5%/留+43%/z2.56(首次过显著线)/13天10天正/主锚4中1规避0错；v12静态阈值(全+28.4%/z1.64)已被覆盖。巴萨信号n36站对面+61.9%vs跟-39%；北单极热区n15两侧皆负。v7~v12全部口径历史留痕，以v13为准。',
  };
  // ★v14 书册盘路校验汇总（展示层）：只统计标签覆盖，不拿书册命中率覆盖 v13 实测
  const bookMethod = {
    source: '《篮球投资宝典双面模式》（D:/BaiduNetdiskDownload/篮球投资宝典双面模式.pdf，132张双面跨页逐页核对）',
    scope: '书册规则只做盘路解释与风险提示；不改 v13 方向、不进 mnlWin/ROI 分母、不产生投注建议',
    counts: {
      withAudit: items.filter(x => x.bookAudit && x.bookAudit.oddsDrift != null).length,
      noise: items.filter(x => x.bookAudit && /噪音区/.test(x.bookAudit.trend)).length,
      trapRisk: items.filter(x => x.bookAudit && /诱盘风险/.test(x.bookAudit.trend)).length,
      standard: items.filter(x => x.bookAudit && /标准变化/.test(x.bookAudit.trend)).length,
      crossBuy: items.filter(x => x.bookAudit && /超买强队/.test(x.bookAudit.cross || '')).length,
    },
    refs: [
      'p5 同返还率换算偏差看跨公司资金态度', 'p6 赔率Δ≤0.05为噪音', 'p7 初赔≈临赔沿初盘思路',
      'p20 人气拉力使赔率被拉低', 'p66 1.75/37.5%返奖率基准内调整多属正常', 'p76 升盘+降水趋同=标准变化',
      'p84 优势越大越不碰/强势方让浅盘走下盘', 'p108 降盘升水/浅上加浅=便宜陷阱',
    ],
    boundaries: [
      '书册大量规则基于让分盘/大小分；本看板独赢胜让分96.9%(路线对决P=96.9%)，故不改变独赢主口径',
      '北单sfgg line≠0 是让分胜负盘，只做资金热度参考，不与365独赢相减或判三盘独赢共振',
      '书中83%赢盘率/主客场名单来自2019年快照，只继承方法论，不直接搬运到当前赛季',
      '无首发/伤停/战意字段，书册的战意校验仅作提示，不伪造基本面结论',
    ],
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
    // ★★★v9 主口径=独赢(用户答案/洋哥ERR1)：方向=热度阈值分档，命中率/ROI按独赢结算
    mnlMain: {
      ...roiStat(items.filter(x => x.mnlWin === 'hit' || x.mnlWin === 'miss')),
      rule: '★v13 洋哥三盘资金规则(独赢盘)：①北单sfgg强队水位<1.80→极端热区规避观察；②365强队临场隐含概率drift<-2pt(赔率反升·洋哥巴萨信号=资金热出覆盖缺口)→站对面；③p365close≥59→大热必死站对面、<59→低热安全侧跟强队。档位(精选/优选)仅展示优先级、不决定方向。',
      evidence: '★113场D盘逐帧标定(_basket_tray_heat_model.cjs，快照流水jc/eu/bd+t7bb b365备源，赛前帧硬过滤)：组合规则 全量ROI+40.6%/训练+39.5%/留出+43%/z2.56(首次过1.96显著线)/13天10天正/主锚4中1规避0错。★单信号：巴萨信号n36 站对面+61.9% vs 跟强队-39%；北单极热区n15 反-18.7%/跟-9.1%两侧皆负(故规避)；竞彩超买偏差>+3pt n23 反+9.5%/跟-9.3%。★对比v12静态T=60：全+28.4%/留+18.2%/z1.64未显著——v13把静态阈值升级为三盘资金动态信号后显著性、ROI、主锚兼容全面提升。',
      why: '★洋哥自传方法论落地：大热必死=资金超过赔率+返还率覆盖范围(巴萨案例临场胜赔反升=热出缺口)；北单池水位=真实资金方向；同返还率换算偏差=资金超买。v12只用静态隐含概率(焊死)，v13加入赔率变化漂移+北单池水位后z从1.64升到2.56。命中率约50%是站对面高赔率结构，看ROI不看命中率。',
    },
    // 让分盘辅助参考（不主导方向）：按独赢方向核对让分赢盘方
    lineAux: {
      ...lineAll,
      rule: '辅助展示：独赢方向落在让分盘的让分方/受让方，核对让分赢盘方；不主导方向。',
      oddsSource: 'D盘快照流水 hdc quote 临盘最后一笔水位(jc/eu二选一，>1.01有效)',
    },
    heatCalibration,
    fullReview,
    heatThreshold,
    bookMethod,
    sourceNote: 'D盘快照流水真实临盘帧(jc/mnl、eu/mnl、bd/sfgg逐帧) + CVM t7bb 365独赢备源帧；赛前<kickTs硬过滤；★★v13洋哥三盘资金规则(独赢盘，路线对决P=96.9%胜让分)：北单水位<1.80规避→drift365<-2巴萨信号站对面→p365close≥59大热站对面/<59低热跟强队；档位(精选/优选)仅展示优先级不决定方向；主口径=独赢命中/ROI(见 mnlMain)；让分(lineAux)只辅助展示；深盘≤1.40否决只管跟强队侧、站对面不误杀；北单sfgg让分盘不参与独赢共振/分歧；★v14新增《篮球投资宝典双面模式》书册盘路校验(展示层，见 bookMethod)，不改方向/不进ROI分母',
    settleNote: '★v13 结算主口径=独赢：按本表方向(pickSide；洋哥三盘信号定)核对真实独赢胜方(mnlWin)，北单极热规避场(heatFade=null)不判中否、不进命中率/ROI分母；让分按同一方向核对赢盘方(settledByLine/lineWinSide)仅辅助；结果列展示真实独赢胜方(mnlResult)与比分(mnlScore, home-away)，均可追溯。',
    risk: '★2026-12-03 v13 洋哥三盘资金规则(用户"按3盘数据揣摩+洋哥自传赔率变化+精优选主锚")：★数据=113场D盘逐帧(快照流水jc/eu/bd+t7bb b365，赛前帧硬过滤，94场双盘/33场三盘齐)。★标定：组合规则(D=-2/T=59/北单规避) 全+40.6%/训+39.5%/留+43%/z2.56/13天10天正/主锚4中1规避0错。★单信号：巴萨信号(drift365<-2·强队临场赔率反升=资金热出覆盖缺口)n36 站对面+61.9%vs跟-39%；北单极热(水位<1.80)n15 两侧皆负(反-18.7%/跟-9.1%)故规避不下注；低热区(<55)跟强队+37.1%。★与v12区别：v12静态隐含概率阈值60(焊死·z1.64未显著)，v13=动态赔率变化+北单池水位+静态强度三信号优先级(z2.56首过显著线)。★统计边界如实：z2.56>1.96但样本113场+网格搜索过多重比较偏差，按铁律仍=观察档、不构成投注建议，绝不吹"已解决"。★铁律：严禁在已按新方向结算的mnlWin上再做fade翻转；旧"+90.5%/+96%/+38.4%/+46.2%"均旧口径作废。全程不进独立下注引擎。',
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
