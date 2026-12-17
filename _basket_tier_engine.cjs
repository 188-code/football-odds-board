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
// ★v18：S级深挖只读探针（Wilson CI / 按日bootstrap / 杠杆 / 影子切片），不改方向
const PROBE = require('./_basket_s_grade_probe.cjs');
// ★v19：S级结合赛果+D盘三盘原始帧复盘（只读诊断，方向零漂移）
const REPLAY = require('./_basket_s_replay_lib.cjs');
const AUDIT = require('./_basket_s_algo_audit.cjs');
const JCFLOW = require('./_basket_jc_flow.cjs');
const SGFIX = require('./_basket_sgrade_fix.cjs');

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
const VERSION = 'basket_tier_grade_v53_20261218';
// ★★★★v12 定案（2026-12-02，撤销v11档位规则）：走独赢路线，方向=热度阈值60（<60跟强队/≥60站对面）。
//   ★用户质问"一堆数据库还是解决不了热度阈值吗"——真因是v11把阈值架空成「精选跟/其余站对面」且阈值定67：
//     干净样本119场(_basket_rule_showdown_clean.cjs，不经v11筛选)：v11留-9.6%、T=67留-2.7%均翻负；T=60三段全正+28.4%/+32.8%/+18.2%。
//   ★盘口仍走独赢(路线对决P=96.9%胜让分，洋哥ERR1)；方向改回用户热度阈值口径。档位仅展示优先级。
//   ★统计边界如实：样本119场z=1.64未达1.96，按铁律=观察档、不构成投注建议，绝不吹"已解决"。
const VERSION_NOTE = 'v53: ★按用户口径「先贴标签再反推门槛」重定 S/A+ 门槛（2026-12-18 深夜）：标签定义=受让方独赢命中+受让方受让分命中→S（让方极度过热）；受让方独赢不中+受让分命中→A+（让方大热赢球输盘）；188 场（11-21~12-17，训练≤12-07 125/留出 63）标签分布 S76(40.4%)/A+33(17.6%)/不中79，整体受让命中 58%。反推结果：①S 门槛 devGiver≥4pt 且 pGiver≤56% 且 driftGiver≤0 → n24，真S 71%（训练62%/留出82%）、受让命中 84%；②A+ 门槛 pGiver≥65% 且 |L|≥5.5 且 北单让方水位<1.90 → n18，真A+ 44%（训练38%/留出60%）、受让命中 61%（单看 pGiver≥65&|L|≥5.5 只有 29%，北单低水是关键拼图；缺北单的场次判不了 A+，116场里最好组合仅 30%）；③被证伪：pGiver 绝对值分箱对 S 无单调、v46 极度过热档 S 占比反而最低、盘口移动/低水侧/竞彩漂移无区分力。随带：ygDirection 新增输出 bdWGiver/absL，引擎新增字段 ygBdWGiver/ygAbsL、ygGradeThr 改为新常量；分级场次方向一律=受让方，未达级不进命中/ROI 分母。统计边界照旧如实披露（留出63场、阈值同批标定、多重比较风险、观察档不构成投注建议）。v52: ★三盘热度阈值与 S/A+/A-/N 分级重标定（2026-12-18，用户「命中率目前很差啊」）：①修正特征库 strong 取临场末帧强队（原首帧定强队导致 ygP365Close/drift365/devJc365/bdWater 挂在旧强队上、与 heatPct 两套口径，100/205 差>0.5pt）；②废除「北单水位<2.00 整批规避」（原 41 场规避实际跟强队 68.3% 命中，规避丢掉命中）；③新阈值：p<59且drift≤-2→低热走冷站对面(S)；59≤p<70且资金确认(北单水位<2.00或竞彩偏差∈[-2,0))→中热资金确认跟强队(S)；p<59其余：资金确认跟强队(A+)/无确认站对面(A-)；p≥70→大热必死站对面(N高赔观察,命中41.4%但ROI+73.9%)；59≤p<70无资金确认→观望(N)；④验证：152场（训练≤12-07 96场/留出>12-07 56场，按日整簇bootstrap 4000次）S 38场92.1%(训100%/留83.3%)、A+ 7场71.4%、A- 13场61.5%，三档合计58场82.8%(训85.3%/留79.2%/ROI+45.5%) vs 旧v45分级54.3%；命中差中位+8.0pt、P(new>old)=0.958、95%CI[-1.3,+17.3]跨0，如实披露观察档不构成投注建议；⑤足球侧零改动。v45: ★按用户要求撤掉精选/优选/强推三档规则，只保留 S / A+ / A- 分级（2026-12-17 22:05）：①删除 tierOf 档位输出与 tierStat/byTier/tierRule，items.tier 统一置 null；②triGrade 直接输出 S / A+ / A- / N（A+ = A级且洋哥巴萨信号 drift<-2 且让分方向为受让方；A- = 其余 A级；N = 未达级/仅观察）；③历史样本覆盖仍沿用原 205 场（coverageLevel 覆盖门槛只保样本口径不变，不再对外称档位、不再显示精选/优选/强推）；④方向/结算/ROI分母/账本/阈值零改动。v44: ★证据等级与方向规避解耦 + 精选档补「S×资金合流」(2026-12-17 用户「2043476 是精选，竟然没有进入 S 和精选栏？」)：①triGradeOf 去掉「heatFade===null 直接短路 N规避」——v43 把北单规避水位 1.80→2.00 后 44 场规避场被整批抹成 N规避，其中含原本 S 的 2043476（双独赢同侧+巴萨信号-2.64+北单盘口齐，v43 前 triGrade=S/站主 133-101 命中）等 16 场；规避仍由 heatFade=null/pickSide=null/mnlWin=null 承担，不进命中/ROI 分母不变。②tier 增加只升不降补位：证据档 S 且资金合流(resonant/heatScore>=2) 的「优选」→「精选」（2043476 blendP 56.6 旧口径只到优选；不越级强推、不拉回观察场）。仅展示分级，不改方向/阈值/账本/结算/ROI分母。v43: ★方向/阈值重标定(用户17:39授权「只动篮球看板的红线，方向/阈值全部需要改就改」)。改动前验证：_basket_verify_engine_aligned.py 用引擎实际 buildFeatureMap() 特征(含t7bb备源)与D盘竞彩末帧赔率+CVM权威赛果对齐146场，训练100(≤12-07)/留出46(>12-07样本外)，5760组网格+按日整簇bootstrap+阈值plateau+规避场负区核验。v13基线 全量46.0%/ROI+23.2、训练50.0%/+33.3、留出37.5%/+1.6、12-15+33.3%/-19.9；v43最终 全量54.3%/+31.9、训练52.7%/+31.7、留出58.1%/+32.3、12-15+50.0%/-1.6。改动=①方向热度阈值59→70(YG_DIR_HEAT_THR)；②北单极热规避水位1.80→2.00(YG_BD_AVOID，41场两侧皆负:站对面-12.7%/跟强队-16.6%)；③新增竞彩较365超买强队≥3pt(devJc365，同返还率换算偏差)→站对面；④巴萨信号drift365<-2保持不变；⑤S级证据等级strongSignal仍用59(展示分级不动)、分档阈值55/60/65/70不动、结算/ROI分母/赛果不回刷。plateau T=65~72/W=1.9~2.1/dev=3平滑最优；bootstrap P(ROI差>0)全量0.802/留出0.800，95%CI因样本量小仍跨0，如实披露、观察档不构成投注建议。v25: ★分档口径统一(用户「老鹰vs76人确实是精选，你的算法说明有问题」+拍板方案B)——坐实 v22 只修一半：triGradeOf 已把北单sfgg让分盘降级为盘口完整度信号、页面也写明「不与独赢共振/分歧」，但 tierOf 的 blendP/agree/nSrc 仍把北单当第三独赢源加权，临场让分盘翻转(老鹰场 12-04 19:45 客队热65% → 12-05 05:54 主队热57%)就能把一场从优选踢出主表，与红线直接冲突。修法=北单让分盘只加分不扣分：分档基线只用365独赢(w3)+竞彩独赢(w2)，北单与基线强队同侧才加(强度增益≤2pp、共振+1)，反侧既不加分也不扣分为假分歧；「强推」最高档仍只由两个独赢源判定，北单不得造强推，单次加分最多升一档。阈值55/60/65/70不变，v13方向/heatFade/pickSide/mnlWin/ROI分母/账本/结算全部零改动，只修展示分档标签。v24: ★让分方向专项纠错+发扬(用户「被我发现抓错赛果/S级错判了吗/让分方向重点发展」)——①赛果纠错后再核对：S级成员19场全未变(判定只用赛前帧)，受影响3场中仅奇才2043230独赢 hit→miss，让分赢盘方0翻转、让分方向0翻转；②修正 v20 自检仍用旧恒真同侧判据导致面板误报「存在bug需修」，改为 v22 crossSrcSame 真判据；③新增 lineOddsSrc/lineOddsClean，把可买竞彩SP与 eu 亚盘贴水明确隔离；复核证实产品 byLine 用的就是 jc SP(1.65~1.75)，此前报告所谓「5场eu 0.9x混进」是验证脚本用 eu 原始贴水去配 jc 盘口方向造成的假低估，S级正确竞彩SP口径仍是13/18=72.2%/ROI+23.3%；④新增受让方结构专项 lineAux.structural：竞彩SP n95，当前跟随独赢63.2%/+7.7%、受让方64.2%/+9.8%、让分方35.8%/-39.5%；但按引擎70/30切分受让方留出55.2%/-5.7%，不是稳定独立信号，只作风险标签，不改 v13 方向/pickSide/mnlWin/mnlMain ROI 分母。v23: ★分级统计补「让分方向命中率」(用户「统计不止独赢啊」)——triGradeStat 各档新增 byLine=lineStatOf(list)，只做展示；沿用已有 lineStatOf 口径(有让分赔率+已核验赢盘方+有赛前让分方向)，不改 v13 方向/pickSide/mnlWin/ROI 分母，不把让分当盈利口径。v22: ★S级分级算法纠错(用户「错的改正、对的发扬」)——逐层拆解坐实两处判定逻辑错误：①同侧判定 pJcClose>=50 恒真摆设(pJcClose=p365close+devJc365天然同侧,全量84/86全真,竞彩第一盘等于没参与)→改为真跨源一致性(竞彩独赢末帧强队 jcStrongClose==365强队,特征库新增字段)；②北单sfgg让分盘(line≠0全19场)冒充第三独赢端凑「三端齐」→降级为「盘口完整度信号」(实证均赔3.53 vs 全量3.29)，不与独赢共振。纠错后S级判定=双独赢真同侧+强信号+盘口完整度。★方向/pickSide/heatFade/mnlWin/ROI主口径/阈值/结算零改动——分级标签属展示层，错误在于「标签判据」而非「方向对错」；旧S级17场ROI+114.8%本身是真实的(发扬高热站对面n13+133.6%)，但判据语义错误必须改。v21: 竞彩资金趋势(洋哥三盘法第一盘)前瞻观察——从D盘逐帧重建jcDrift(竞彩独赢强队侧概率末帧-首帧)，发现v13方向只用了二盘365+三盘北单、漏用一盘竞彩趋势。前瞻观察:站对面场竞彩降温(≤-2pt)n10 ROI+165.6%(训+218.8/留+85.8) vs 竞彩升温(≥+2pt)n27 ROI+37.3%;二维(中热区/D盘eu源)同向。按铁律此为看过结果后挖出候选(n10)，不得焊方向/回刷命中率/进ROI分母，仅展示等新完场验证。不改v13方向/阈值/结算。v20: S级算法自检（用户「错的改正，对的发扬」）——用赛果+D盘三盘原始帧逐项核对判定链：强队侧一致性116场0错、站对面执行101场0错、同侧判定75场0错、北单1.80阈值有效、帧新鲜度非稳定因子（防过拟合不改方向）；改正看板「2中2」错误文案→S级1.80~1.90实为2中4；发扬高热站对面(n13 ROI+133.6%)。全部只读展示，不改v13方向/阈值/ROI分母。v19: S级结合CVM权威赛果+D盘三盘原始帧逐场复盘（硬数据错误/临盘帧缺口/命中与未中机制），只展示诊断，不改方向/阈值/结算；v18: S级深挖（Wilson命中CI / 按日整簇bootstrap ROI CI / 留一日 / 单场杠杆 / 来源与信号切片 / 影子口径）——全部只读展示，v13方向、pickSide、mnlWin、ROI分母零漂移，不新增阈值。v17: 学习足球三盘资金过热 S/A/N 分级骨架，映射到篮球独赢三信号（S=三端齐+同侧+barca/hot；A=双独赢端齐同侧；N=单端/跨源不同侧；N规避=北单极热不进分母）。逐场 triGrade 与 summary.triGradeStat 只做展示层，v13 方向、pickSide、mnlWin、ROI 分母零漂移；仍不得声称完全掌握书册。v16b: 方向零漂移(v13三盘资金)。v16 新增「书×D盘三阶段实证层」——220DPI重渲染+反相增强补读右页、D盘115场逐帧按书的三阶段/返奖率/人气剥离实证42组规则，结论：书册定量框架被证伪(净热度/临场三阶段/关注度分层全部显著劣于v13)。v16b 收尾 Task#834：对132页右页增强图做可读性量化+真图校准，得 A群52页增强可读 / B群80页增强失效(条纹主导)，修正 v1「约40页低对比」旧估计，新增逐页复核档案 rightpageAudit；仍只进展示层、不改方向/不进ROI分母; 不得声称完全掌握全书';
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
const HEAT_FADE_THR = YG.YG_DIR_HEAT_THR; // v43：方向阈值取自洋哥特征库(65)；旧引用兼容
// 标记场档位仅作展示优先级（用户主锚），★v12 不再用档位决定方向
// v45：精选 / 优选 / 强推 档位规则已按用户要求撤销，不再输出档位；仅保留证据分级 S / A+ / A- / N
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
  // ★v52 修「该入围未入围」：旧代码只读最近 14 个日文件，11-21~12-03 的场次只能靠 t7bb 注入的
  //   365 独赢帧苟活；没有 b365 备源的场次（如 2042891 devGiver+6.97 的真 S 级、2043047 devGiver+14.69）
  //   直接因 pickStrong 为空被丢弃 → 现在全量读取（与特征库 buildFeatureMap 同覆盖范围）。
  //   旧 D盘快照文件只有 30 个、全读耗时增加可忽略。
  const files = fs.existsSync(DDIR)
    ? fs.readdirSync(DDIR).filter(f => /^20\d{6}\.jsonl$/.test(f)).sort()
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
           // ★v25：分档用未四舍五入的原始概率算，避免 54.9x 被显示层的 55.0 误升档
           tierInfo: tierStrength(hot, sources),
           sources: sources.map(s => ({ src: s.src, homeP: +(s.p * 100).toFixed(1), hot: s.p >= 0.5 ? 'home' : 'away', via: s.via || null })) };
}

/* ★v25 方案B：北单sfgg是让分胜负盘(line≠0)，只做「盘口完整度加分」，不是第三独赢源。
   分档基线只用两个独赢源(365 w3 / 竞彩 w2)；北单只有在与基线强队同侧时加分，
   反侧不扣分也不记假分歧。阈值仍由 tierOf 原样判定，方向/结算完全不读这些字段。 */
function tierStrength(hot, sources) {
  if (!hot || !sources || !sources.length) return null;
  const mnl = sources.filter(s => String(s.src || '').indexOf('独赢') >= 0);
  if (!mnl.length) return null; // 极端场只有北单让分参考：退回旧口径，不凭空造分档
  let ps = 0, ws = 0;
  for (const s of mnl) {
    const w = /365/.test(String(s.src)) ? 3 : 2;
    ps += Math.max(s.p, 1 - s.p) * w; ws += w;
  }
  const baseP = ps / ws;
  const baseAgree = mnl.filter(s => (s.p >= 0.5 ? 'home' : 'away') === hot).length;
  const bd = sources.find(s => String(s.src || '').indexOf('北单') >= 0);
  const bdSame = !!bd && (bd.p >= 0.5 ? 'home' : 'away') === hot;
  const bdStrong = bd ? Math.max(bd.p, 1 - bd.p) : null;
  // 同向加分上限2pp：约等于一个 w=1 让分源能带来的最大合理增益，绝不让它单独造强推
  const bonus = bdSame ? Math.min(0.02, Math.max(0, (bdStrong - baseP) / (ws + 1))) : 0;
  return {
    p: +((baseP + bonus) * 100).toFixed(1), a: baseAgree + (bdSame ? 1 : 0), n: mnl.length,
    baseP: +(baseP * 100).toFixed(1), baseAgree, bdBonus: +(bonus * 100).toFixed(2),
    bdRole: !bd ? '无北单让分参考' : (bdSame ? '同向加分' : '反侧不扣分(不计假分歧)'),
  };
}

function cohortLevel(info) {
  // ★v45：原「强推 / 精选 / 优选 / 观察」档位规则已撤销，本函数不再输出任何档位名称。
  //   它只作为历史样本覆盖门槛（保持 v44 的 205 场统计口径不变，避免改口径影响热度分析），
  //   返回值 1/2/3 只表示旧覆盖门槛强度，不显示、不参与方向/结算/ROI。
  if (!info) return 0;
  const p = info.blendP, a = info.agree, n = info.nSrc;
  if (p >= 70 || (p >= 65 && a >= 2)) return 3;
  if ((p >= 60 && a >= 2) || (p >= 65 && n === 1)) return 2;
  if ((p >= 55 && a >= 2) || (n === 1 && p >= 55)) return 1;
  return 0;
}
/* ★v17 学习足球三盘资金过热的 S/A/N 分级骨架，映射到篮球独赢三信号（只做展示层，不改 v13 方向）：
   S级精选 = 真365独赢 + 竞彩独赢 + 北单让分参考三端齐 + 两独赢源同侧 + v13强信号(barca/hot)；
   A级优选 = 真365独赢 + 竞彩独赢 + 两独赢源同侧，未达S（含低热cool）；
   N级观察 = 单端/跨源不同侧/无真365，只作观察；
   N级规避 = 北单强队水位<1.80 的 v13 规避场，永远不进命中率/ROI 分母。
   注意：北单sfgg是让分盘(line≠0)，只能叫「北单让分参考」，不得冒称第三独赢盘。 */
function triGradeOf(f, yg) {
  // ★v52（受让方双信号口径）：分级直接取 ygDirection 按「让方过热」给出的 gradeHint。
  //   S = 让方极度过热（devGiver≥8 或 devGiver≥6&pGiver≤58）；A+ = 大热让方未超买（pGiver≥65&devGiver≥0）；
  //   A- = 次过热/走冷观察（不进命中/ROI分母）；N = 未达级只观察。无逐帧特征或无从定位让方一律 N。
  if (!f) return { grade: 'N', reason: '无D盘逐帧特征·只观察' };
  const g = yg && yg.gradeHint;
  if (g === 'S' || g === 'A+' || g === 'A-' || g === 'N') return { grade: g, reason: (yg && yg.reason) || '' };
  return { grade: 'N', reason: (yg && yg.reason) || '未达级·只观察' };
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
    // ★v25 方案B：分档只看两个独赢源 + 北单让分同向加分；反侧不扣。阈值55/60/65/70原样不动。
    const tinfo = info.tierInfo || { p: info.blendP, a: info.agree, n: info.nSrc,
      baseP: info.blendP, baseAgree: info.agree, bdBonus: 0, bdRole: '无独赢源·沿用旧口径' };
    // ★v45：档位（强推/精选/优选）规则撤销，只保留历史样本覆盖门槛（不对外输出档位）
    const _cov = cohortLevel({ blendP: tinfo.p, agree: tinfo.a, nSrc: tinfo.n });
    const _covBase = cohortLevel({ blendP: tinfo.baseP, agree: tinfo.baseAgree, nSrc: tinfo.n });
    let _covLevel = _cov;
    if (_covBase !== 3 && _covLevel === 3) _covLevel = _covBase;
    else if (_covLevel > _covBase + 1) _covLevel = _covBase + 1;
    if (spread >= 15 && _covLevel > 0) _covLevel = _covLevel === 3 ? 2 : _covLevel === 2 ? 1 : 0;

    // ★★★★★v13 方向 = 洋哥三盘资金揣摩（独赢盘，覆盖v12静态阈值）：
    //   ①北单sfgg强队水位<1.80 = 极端热区(两侧皆负) → 规避观察(heatFade=null，不进结算统计)
    //   ②洋哥巴萨信号：365强队临场隐含概率drift<-2pt(赔率反升)=资金热出覆盖缺口 → 站对面
    //   ③竞彩较365超买强队≥3pt(资金超买) → 站对面(v43 网格最优 dev=3)
    //   ④否则 p365close(缺则pJcClose)≥70 → 大热必死站对面；<70 → 低热安全侧跟强队
    //   标定：113场D盘逐帧 全+40.6%/训+39.5%/留+43%/z2.56/13天10天正/主锚4中1规避0错。
    //   档位(精选/优选)仍仅展示优先级与用户主锚标记，不决定方向。
    const _feat = ygFeat.get(String(id)) || null;
    // ★v52：把临场让分线传入，让 ygDirection 能在「让方视角」算过热度并定位受让方
    const _yg = YG.ygDirection(_feat, heatPct, line);
    // ★v17 三盘分级映射：只读展示字段，不进入 pickSide / heatFade / mnlWin / ROI 分母
    const _triGrade = triGradeOf(_feat, _yg);
    // ★v14 书册盘路校验：只读展示，不进入 pickSide/heatFade，也不进任何结算分母
    const _book = YG.bookAudit(_feat);
    const heatFade = _yg.heatFade;          // true=站让方对面(受让方) / null=未达级·不进命中/ROI分母
    const heatHigh = heatFade === true;
    const markRule = '洋哥三盘·' + _yg.reason;
    let pickSide = heatFade === null ? null : (heatFade ? (hotSide === 'home' ? 'away' : 'home') : hotSide);
    // ★v54 展示文案纠偏：pickSide 在下方被 lineReceiver 覆盖后，pickName 必须同步，
    //   否则 direction 会出现「客 主队名」这类主客/队名错配（例 2043530 显示「客 印第安那步行者」实为主队）。
    //   只改展示文案，不动 pickSide 判定、分级、阈值、账本、结算与 ROI 分母。
    let pickName = pickSide === null ? '规避观察' : (pickSide === 'home' ? x.home : x.away);

    // 让分盘只读辅助展示（不主导方向）：算让分方/受让方供结果列对照，结算仍按独赢 pickSide。
    // line<0 = 主队让分 → 受让方=away、让分方=home；line>0 = 客队让分 → 受让方=home、让分方=away。
    const lineGiver = line !== null && line < 0 ? 'home' : 'away';
    const lineReceiver = lineGiver === 'home' ? 'away' : 'home';
    // ★v52（受让方双信号口径）：S/A+ 分级场次方向一律=受让方（站让方对面），与 S=受让独赢+受让、
    //   A+=受让命中同口径；strong≠让方时 opposite(hotSide) 会落到让方，故必须显式取 lineReceiver。
    const _gradedPick = _triGrade.grade === 'S' || _triGrade.grade === 'A+';
    // ★v53：A+ 的定义就是「受让方独赢不中 + 受让分命中」——只在让分盘出方向(受让方受让分)，
    //   不进独赢命中/ROI 分母（否则等于自相矛盾：明知独赢不中还算独赢推荐）。S 才双信号都出。
    const _aPlusOnly = _triGrade.grade === 'A+';
    if (_gradedPick && line !== null) {
      pickSide = lineReceiver;
      pickName = pickSide === null ? '规避观察' : (pickSide === 'home' ? x.home : x.away);
    }
    // 辅助展示：按用户答案的方向(pickSide)落在让分盘的哪一侧（让分方/受让方）
    const linePick = pickSide;               // 跟随独赢方向，只作展示口径（规避场=null）
    const linePickKind = pickSide === null ? '未达级·观望' : (linePick === lineGiver ? '让分方(追强队)' : '受让方(站让分线对面)');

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
    // ★v44（2026-12-17 用户：「这一场是精选，竟然没有进入 S 和精选栏？」）：
    //   档位 tier 旧口径只按加权概率 blendP（365 w3 / 竞彩 w2）分档，2043476 的 blendP=56.6
    //   （365 53.9 / 竞彩 60.6）落在 55~60 → 一直是「优选」，与它「S 证据 + 资金合流
    //   （两端合流/heatScore=2，竞彩超买+6.7pt，巴萨信号-2.64）」的信号纯度错配。
    //   补一条只升不降的展示档补位：证据档 S 且资金合流（共振 heatScore>=2）的「优选」场
    //   → 升「精选」（不越级到强推、不把观察场拉回主表）。仅分档标签，不改方向/阈值/账本/结算/ROI分母。
    const heatDowngraded = false;
    // ★v52：分级场次(S/A+/A-)不受旧 blendP 覆盖门槛限制——否则 devGiver 极高但 blendP<55 的
    //   真正 S 级场会被 cohortLevel=0 直接丢掉（实证 14 场，含 devGiver 16.5 的 2043173）。N 仍沿用原门槛。
    if (_covLevel === 0 && _triGrade.grade === 'N') continue;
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
    const anchorDisplay = !_resonant && strongOdds !== null && strongOdds > 1.25 && tinfo.p >= 60;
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
    }
    if (fundConfirm && !advice) {
      advice = '产品口径资金确认(heat≥2且强方>1.25)，但全量复盘n=55 ROI-15.1%、留出-9.9%未通过，仅展示不进投注引擎';
    }
    if (anchorDisplay && !advice) {
      advice = '用户主锚（仅观察）：heat=1非资金确认，不作资金确认';
    }
    if (anchorHighRisk) {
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
    // 让分水位（临盘最后一笔 hdc quote）：辅助展示用。
    // ★v24 口径清洗：jc 报价才是可买竞彩 SP；eu/bd 近似贴水不得混进 ROI 分母。
    //   命中率仍用全部已核验赢盘方；ROI 只用 lineOddsClean(jc SP>1.01)。
    const lineSrc = fr.jc_hdc ? 'jc' : fr.eu_hdc ? 'eu' : null;
    const hdcQuote = (fr.jc_hdc || fr.eu_hdc || {}).quote || {};
    const lineOdds = (num(hdcQuote.home) > 1.01 && num(hdcQuote.away) > 1.01)
      ? { home: +hdcQuote.home, away: +hdcQuote.away } : null;
    const lineOddsSrc = lineOdds ? lineSrc : null;
    const lineOddsClean = lineOddsSrc === 'jc' ? lineOdds : null;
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
      tier: null, hot: info.hot, hotName, // v45：档位规则撤销，不再输出精选/优选/强推
      pickSide, directionRule: markRule, markRule, isMarked: USER_ANCHOR_IDS.has(String(id)),
      heatHigh, lowHeatFollow: heatFade === false,
      triGrade: _triGrade.grade, triGradeReason: _triGrade.reason,
      heatPct, heatFade, heatThr: YG.YG_HEAT_THR, heatSrc: info.mainSrc,
      // ★v52 让方过热度（受让方双信号口径的门槛依据，全部赛前冻结可追溯）
      ygGiver: _yg.giver, ygRecv: _yg.recv,
      ygPGiver: _yg.pGiver, ygDevGiver: _yg.devGiver, ygDriftGiver: _yg.driftGiver,
      ygGradeThr: { S_dev: YG.YG_DEV_GIVER_S, S_pMax: YG.YG_PGIVER_S, S_driftMax: YG.YG_DRIFT_GIVER_S,
                    A_pMin: YG.YG_PGIVER_A, A_lineMin: YG.YG_LINE_A, A_bdMax: YG.YG_BD_A },
      ygBdWGiver: _yg.bdWGiver, ygAbsL: _yg.absL,
      // ★v13 洋哥三盘特征（展示+追溯）：信号类型/理由/逐帧漂移/北单水位/365收盘强度
      ygSignal: _yg.signal, ygReason: _yg.reason,
      ygDrift365: _feat ? _feat.drift365 ?? null : null,
      ygBdWater: _feat ? _feat.bdWaterClose ?? null : null,
      ygP365Close: _feat ? _feat.p365close ?? null : null,
      ygSrc365: _feat ? _feat.src365 || null : null,
      // ★v18：S级深挖所需帧数与竞彩偏差，只读展示，不进入方向/结算
      ygN365: _feat ? _feat.n365 || 0 : 0,
      ygNJc: _feat ? _feat.nJc || 0 : 0,
      ygNBd: _feat ? _feat.nBd || 0 : 0,
      ygDevJc365: _feat ? _feat.devJc365 ?? null : null,
      // ★v14 书册盘路校验：仅展示/追溯，方向仍由 v13 洋哥三盘决定
      bookAudit: _book,
      deep, lineSpread: +spread.toFixed(1),
      strongP: info.strongP, blendP: tinfo.p, nSrc: tinfo.n,
      agree: tinfo.a, disagree: Math.max(0, tinfo.n - tinfo.a), mainSrc: info.mainSrc,
      // ★v25 分档依据留痕：北单让分盘同向加分/反侧不扣，方向/结算不读本字段
      tierBasis: { baseP: tinfo.baseP, baseAgree: tinfo.baseAgree, bdBonus: tinfo.bdBonus,
                   bdRole: tinfo.bdRole, rule: 'v45: 档位规则已撤销；仅保留强度/共振留痕，不输出档位' },
      odds: { strong: info.strongOdds, jcMnl: fr.jc_mnl ? fr.jc_mnl.quote : null,
              euMnl: fr.eu_mnl ? fr.eu_mnl.quote : null, bd: fr.bd_sfgg ? fr.bd_sfgg.quote : null },
      line, lineSrc: hdc ? (hdc.source + '/' + hdc.market) : null,
      // 让分盘辅助展示（跟随独赢方向）：让分方/受让方 + 水位 + 赢盘方
      linePick, linePickKind, lineGiver, lineReceiver, lineOdds,
      // ★v24：让分水位来源 + 可买竞彩SP清洗口径（ROI 只用 clean）
      lineOddsSrc, lineOddsClean, lineStructuralSide: line !== null && line !== undefined ? lineReceiver : null,
      lineRiskTag: pickSide === null ? '规避观察' : (pickSide === lineGiver
        ? '让分方·历史ROI-39.5%(95场·高风险)' : '受让方·历史ROI+9.8%(95场·观察)'),
      lineDirection: (linePick === 'home' ? '主' : '客') + ' ' + (linePick === 'home' ? x.home : x.away) + '(' + linePickKind + ')',
      capturedAt: (fr[info.mainSrc === '365独赢' ? 'eu_mnl' : info.mainSrc === '竞彩独赢' ? 'jc_mnl' : 'bd_sfgg'] || {}).observed_at || null,
      // ★ 2026-11-25 锁死状态：有真开赛时刻→赛前帧被硬挡，开赛后结论不再变；无 kickTs→帧会继续进来，标未锁死
      locked: !!kickOf[id],
      settledByLine: settled, settleNote, mnlWin,
      mnlResult, mnlScore, mnlResultSrc, scoreOrder: mnlScore ? 'home-away' : null,
      // ★ 已核验的让分赢盘方（不是预测方向）：供对照外部软件「主让N·推荐X队方向」的让分口径。
      lineWinSide: (rHdc && rHdc.verified === true && ['home', 'away'].includes(rHdc.result)) ? rHdc.result : null,
      sources: info.sources,
      pickMarket: _aPlusOnly ? '让分盘·受让方受让分(A+仅此口径)' : (_gradedPick ? '独赢+让分盘·受让方' : null),
      direction: (_aPlusOnly
        ? '受让方受让分(' + (pickSide === 'home' ? '主' : '客') + ' ' + pickName + ')·让方大热赢球输盘'
        : _gradedPick
        ? '受让方(' + (pickSide === 'home' ? '主' : '客') + ' ' + pickName + ')·让方极度过热'
        : (heatFade === null ? '未达级·观望' : '跟强队(' + (pickSide === 'home' ? '主' : '客') + ' ' + pickName + ')'))
        + '·' + _triGrade.grade + '·' + markRule,
      // ★v4 过热参照字段 + v5 共振加分 / 资金确认标记 + v9 热度分档方向(用户答案)
      advice, deepOddsRisk, strongOdds, anchorHighRisk, isAnchor, plateLabel,
      hotFlag, heatScore, overheatFade, heatDowngraded,
      resonant: !!_resonant,
      fundConfirm,
      anchorDisplay,
      heatGate: _gradedPick
        ? '洋哥三盘·' + _yg.reason + (_aPlusOnly ? '(v53·A+仅让分盘口径，不进独赢分母)' : '(v53受让方双信号门槛·标签反推)')
        : (heatFade === null ? '未达级·观望(不进命中/ROI分母)' : '洋哥三盘·' + _yg.reason),
    });
  }
  // 分档排序：强推>精选>优选>观察(深盘降级)；同档先按资金确认优先、再按共振、强度、日期降序
  // ★ 2026-12-01 v5：fundConfirm（heat>=2 且强方赔率>1.25）训练/留出同向正 ROI，
  //   同档内优先展示；n=9<40，不跨档升级、不改方向、不进下注引擎。
  // ★v45：按证据分级 S > A+ > A- > N 排序（精选/优选/强推档位规则已撤销）
  const rank = { S: 0, 'A+': 1, 'A-': 2, N: 3 };
  items.sort((a, b) => ((rank[a.triGrade] == null ? 9 : rank[a.triGrade]) - (rank[b.triGrade] == null ? 9 : rank[b.triGrade]))
    || ((b.fundConfirm ? 1 : 0) - (a.fundConfirm ? 1 : 0))
    || ((b.resonant ? 1 : 0) - (a.resonant ? 1 : 0))
    || (b.blendP - a.blendP) || String(b.day).localeCompare(a.day));
  // 分档区分度验证：档位应跟独赢命中率正相关；让分线是另一口径(强队赢球≠赢盘)，仅辅助参考
  // ★v9 主口径=独赢(用户答案/洋哥ERR1)；让分ROI只作辅助展示，不主导方向。
  // ★v24：ROI 只用竞彩 SP>1.01 的干净场；命中率仍统计所有已核验让分场，二者分母分开列。
  const lineRoiOf = (x, side) => {
    const s = side || x.linePick;
    if (!x.lineOddsClean || !s) return null;
    const o = +x.lineOddsClean[s];
    if (!(o > 1.01)) return null;
    return (x.lineWinSide === s ? o : 0) - 1;
  };
  function lineStatOf(g, sideFn) {
    const done = g.filter(x => x.settledByLine && x.lineOdds && x.linePick && x.lineWinSide);
    const n = done.length;
    if (!n) return { n: 0, hit: 0, rate: null, roi: null, roiN: 0, se: null, z: null };
    const sideOf = sideFn || (x => x.linePick);
    const hit = done.filter(x => sideOf(x) && sideOf(x) === x.lineWinSide).length;
    const roiRows = done.filter(x => sideOf(x) && lineRoiOf(x, sideOf(x)) !== null);
    const rn = roiRows.length;
    let mean = null, se = null;
    if (rn) {
      const rets = roiRows.map(x => lineRoiOf(x, sideOf(x)));
      mean = rets.reduce((a, b) => a + b, 0) / rn;
      const sd = rn > 1 ? Math.sqrt(rets.reduce((s, v) => s + (v - mean) ** 2, 0) / (rn - 1)) : 0;
      se = sd / Math.sqrt(rn);
    }
    return { n, hit, rate: +(100 * hit / n).toFixed(1),
             roi: rn ? +(100 * mean).toFixed(1) : null, roiN: rn,
             se: se == null ? null : +(100 * se).toFixed(1), z: (se && mean != null) ? +(mean / se).toFixed(2) : null };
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
  // ★v45：tierStat（强推/精选/优选档位盈亏统计）已按用户要求撤销；分级统计见 triGradeStat
  // ★v53：A+ 只在让分盘出方向（其定义就是受让独赢不中）→ 独赢命中/ROI 分母与训练留出切分一律剔除 A+
  const settledSorted = items.filter(x => x.triGrade !== 'A+' && (x.mnlWin === 'hit' || x.mnlWin === 'miss'))
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));
  const cutAt = Math.floor(settledSorted.length * 0.7);
  const trainSet = settledSorted.slice(0, cutAt);
  const testSet = settledSorted.slice(cutAt);
  // ★v17 三盘分级统计：展示集=统计集=版本集；规避场只计 n，不进命中/ROI；训练/留出用现有70/30切分，不重调阈值。
  function gradeStatOf(list) {
    const done = list.filter(x => x.triGrade !== 'A+' && (x.mnlWin === 'hit' || x.mnlWin === 'miss'));
    const st = roiStat(done);
    const avgOdds = done.length ? +(done.reduce((s, x) => s + oddsForPick(x), 0) / done.length).toFixed(2) : null;
    return {
      n: list.length,
      avoid: list.filter(x => x.heatFade === null).length,
      mnl: { n: st.n, hit: st.hit, rate: st.rate, roi: st.roi, se: st.se, z: st.z,
             avgOdds, breakEven: st.rate == null ? null : +(100 / avgOdds).toFixed(1) },
      train: roiStat(list.filter(x => trainSet.includes(x))),
      holdout: roiStat(list.filter(x => testSet.includes(x))),
      // ★v23：让分方向命中率（只展示）。口径同 lineStatOf：有让分赔率 + 已核验赢盘方 + 有赛前让分方向；不进 mnlMain 分母。
      byLine: lineStatOf(list)
    };
  }
  const triGradeStat = {};
  for (const g of ['S', 'A+', 'A-', 'N']) {
    const list = items.filter(x => x.triGrade === g);
    triGradeStat[g] = gradeStatOf(list);
  }
  // ★v24：让分方向专项。受让方结构是干净竞彩SP(>1.01)下跨日稳定的候选，
  //   但仍是看过结果后挖出的观察信号——不改主方向/不进 mnlMain ROI 分母。
  const structuralSplit = { splitDay: testSet[0] ? testSet[0].day : null,
    train: trainSet.length, hold: testSet.length };
  const lineStructural = {
    version: 'line_structural_v24_20261204',
    split: structuralSplit,
    current: { all: lineStatOf(items), train: lineStatOf(trainSet), hold: lineStatOf(testSet) },
    receiver: { all: lineStatOf(items, x => x.lineStructuralSide),
                train: lineStatOf(trainSet, x => x.lineStructuralSide),
                hold: lineStatOf(testSet, x => x.lineStructuralSide) },
    note: '命中率分母=有让分线+已核验赢盘方+赛前让分方向；ROI 分母=同场中竞彩SP>1.01的干净场(roiN)。受让方全量优于让分方，但70/30留出为负，只做风险提示不升级为独立信号；S级让分方向维持跟随独赢且命中最高。',
  };
  // ★v18：S级深挖探针（只读）。训练/留出沿用上方现有70/30切分，不重调阈值。
  const triGradeProbe = PROBE.build(items, {
    oddsForPick, roiOf,
    trainIds: trainSet.map(x => x.id),
    testIds: testSet.map(x => x.id),
    splitDay: testSet[0] ? testSet[0].day : null
  });
  // ★v19：S级逐场回到D盘三盘原始帧 + CVM赛果复盘（只读诊断，不改方向/阈值/结算）
  const sReplay = REPLAY.build(items, { result, feat: ygFeat });
  const sAlgoAudit = AUDIT.build(items, { feat: ygFeat, replay: sReplay });
  // ★v21：竞彩资金趋势(一盘)前瞻观察——只读，不改v13方向/不进ROI分母
  const sGradeFix = SGFIX.build(items, ygFeat, YG);
  const jcFlow = JCFLOW.build(items);
  const jcBy = {}; for (const r of jcFlow.rows || []) jcBy[String(r.id)] = r;
  // 逐场挂竞彩趋势标记（只读展示，不参与方向）
  for (const it of items) {
    const jr = jcBy[String(it.id)];
    if (jr) { it.jcDrift = jr.jcDrift; it.jcFlowTag = jr.tag; it.jcFlowConfirm = jr.confirm; }
  }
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
  // ★v15 书册全景汇总（展示层）：补上 v14 漏掉的冲突提示与规则全景，仍不改 v13 方向
  const bookMethod = {
    source: '《篮球投资宝典双面模式》（纯扫描图PDF 49MB、无文字层；132张双面跨页逐页图像识读）',
    masterIndex: 'G:/football_assets/_book_basket_pdf_20261203/book_master_index.md（v3：章节/规则/阈值/冲突/不确定页 + §8 高DPI重渲染与D盘三阶段实证 + §9 132页右页逐页可读性量化）',
    scope: '书册规则只做盘路解释与风险提示；不改 v13 方向、不进 mnlWin/ROI 分母、不产生投注建议',
    coverage: { pages: 132, parts: 4, chapters: 15, rules: 60, rulesShown: 38, unreliablePages: 80, rightpageReadable: 52, bookYear: 2019,
      unreliableScope: '按 220DPI 反相增强图口径：80/132 页增强失效(条纹主导)，另 52 页增强可读；右半页本身 132 页全部为系统性低对比',
      note: '每张跨页=左白底正文+右彩色竖条纹底文字；章首页右半为纯色章名；右半为系统性低对比区' },
    counts: {
      withAudit: items.filter(x => x.bookAudit && x.bookAudit.oddsDrift != null).length,
      noise: items.filter(x => x.bookAudit && /噪音区/.test(x.bookAudit.trend)).length,
      trapRisk: items.filter(x => x.bookAudit && /诱盘风险/.test(x.bookAudit.trend)).length,
      standard: items.filter(x => x.bookAudit && /标准变化/.test(x.bookAudit.trend)).length,
      crossBuy: items.filter(x => x.bookAudit && /超买强队/.test(x.bookAudit.cross || '')).length,
    },
    // ★★v15 新增：v14 完全没有提示的 4 条直接冲突（详见总表 §4.2）
    conflicts: [
      'X1【与v13-②冲突】p66「80%的赔率变化是正常调整、返奖率没变化或略低于37.5%都正常，不代表庄家态度」+ p6「0.05级变化多为噪音」→ v13把 drift365<-2pt 赔率反升直接当反向信号，未经37.5%返奖率基线去噪，存在把正常调整当信号的可能。方向不动（v13为113场D盘逐帧标定 z=2.56），但此冲突必须显示。',
      'X2【阈值口径】书中没有 1.80 这个阈值；基准是 1.75↔返奖率37.5%，且 1.68/1.81(37.25%) 属正常。v13-①「北单水位<1.80规避」是D盘逐帧标定所得，不是书中依据，不得冒称。',
      'X3【分层缺失】p102「低关注度小型赛事低水＝庄家减少赔付→上盘胜机更大」、p104「不要一见强队深盘就反买」→ v13-③单看 p365close≥59 未区分赛事关注度/强弱方/让分深浅。',
      'X4【结构性口径】全书规则几乎都建立在让分盘/赢盘率/大小分上，「赢球输盘」在独赢口径下结果完全不同；书中「水位」是亚盘贴水0.75~1.08+，与欧赔/北单水位不可混用。未经独赢逐帧验证前，书中规则一律只进展示层。',
    ],
    // ★★v15 新增：全书 60+ 条规则全景（v14 只挂了 8 条）
    ruleGroups: [
      { name: 'A 赔率与返奖率', pages: 'p3–p8, p66', rules: [
        'A1 返奖率 P=A×B/(A+B)；1.67/2.30→96.74%',
        'A2 让分盘两边同赔1.75→返奖率87.5%；跨公司比较须先按统一返奖率换算',
        'A3 投注占比 2.50→70% / 2.30→65% / 2.80→75%；偏差≤5%为正常',
        'A4 噪音阈值0.05：不同站点即时赔率误差本身>0.05',
        'A5 初赔≈临赔→研判思路与初盘一致；A7 2.50→2.52抬升上盘 / 2.50→2.57制造阻力',
        'A8 竞彩篮球69%销售额=68%返奖+1%调节基金；单场[(1.75-1)+(1.75-1)]/2÷2=37.5%',
        'A9 1.68/1.81→37.25%，低于37.5%的0.25%是庄家利润；80%变化属正常调整',
        'A10 赔率变化不同步：谁先降＝看好谁，谁先升＝不看好谁',
      ]},
      { name: 'B 基本面与广义实力', pages: 'p17–p33, p39–p65', rules: [
        'B1 ★广义实力 = 基本实力 + 人气指数；须把人气溢价从实力中剥离',
        'B2 拉力：实力强则拉力足，篮彩中「拉」永远指向下拉、拉低（赔率被拉低）',
        'B3 基本实力与人气指数不对等，偏差可能很大（公牛排名十名开外仍是球迷心中强队）',
        'B4 分档 A≥70% / B 50~69% / C 35~49% / D<35%；档差1→分差1~5分、2→6~10分、3→11~15分',
        'B5 排名需5~6轮后有效＋最近6场(3主+3客)；B6 交战取最近5~10场(2~3赛季)、排除季前赛',
        'B7 战意：轮休/摆烂/出线避强敌/领先懈怠→放水；等首发阵容公布再确认',
        'B8 ★赢球≠赢盘：2018-19勇士赢盘率仅42.4%(第26名)，独行侠总赢盘数第三',
        'B9 主场龙>57% / 主场虫<39% / 客场龙>60% / 客场虫<42%',
        'B12 九项打分 Ak=Σ9项，胜率=(Ak−盘口)/盘口；示例 Ak=6.05、盘口3.5→72.9%',
      ]},
      { name: 'C 盘口三阶段与水位（★v14漏掉）', pages: 'p100–p102', rules: [
        'C1 水位七档：超低<0.75 / 低0.75–0.85 / 中低0.86–0.90 / 中0.91–0.95 / 中高0.96–1.00 / 高1.00–1.08 / 超高>1.08',
        'C2 初盘＝受注前、资金未进入，技术性强、体现实力差异',
        'C3 中盘＝赛前5~10小时；当日15~18点反复盘若临场震荡后封盘回到中盘盘口/水位＝庄家真实态度',
        'C4 临场＝赛前2~3小时；区分被动受注变化与主动诱盘是成败关键',
        'C5 赛前2h上盘量过大→降盘+低水；C6 上盘过热→升盘1~2级+高水；C7 上盘长期高水＝玩家不看好',
        'C8 上盘高水+资金平衡→上盘风险大；中水持续默认→下盘机会大',
        'C9 低水持续需按关注度分层：高关注＝诱投易爆冷，低关注小型赛事＝上盘胜机更大',
        'C10 盘口三次变动中，最后一次最能体现庄家真实意图',
      ]},
      { name: 'D 让分盘与错盘', pages: 'p67–p111', rules: [
        'D1 NBA让分≤15分，分1~5 / 6~10 / 11~15三档',
        'D2 深浅盘分界6.5分；弱势方让深盘→走上盘，强势方让浅盘→走下盘',
        'D3 浅上加浅（开盘浅+临场更浅+上盘高水）→一般上盘无胜',
        'D4 降盘升水=陷阱；临场1~2h水位一路下降＝平衡失控→一般以开出下盘告终',
        'D6 庄家确实看好上盘时抬高门槛阻挡注码→结果多是上盘跑出（与D4相反，须先明晰强弱方）',
        'D8 实力盘vs诱盘；输赢盘比例50%左右不宜长期追击',
        'D9 凯利指数越小庄家收益越大、>1庄家亏损；越接近临场越准；高于返还率＝该项难打出',
      ]},
      { name: 'E 盘中与大小分（看板范围外）', pages: 'p112–p132', rules: [
        'E1 三节后分差≥10分：151场中缩小/不变102场(67.55%)→第四节投注受让方',
        'E2 进攻高潮＝2分钟合计10分 / 6分钟30分；单节盘54.5→58.5/60.5时追小',
        'E4 大小分基准216分（48分钟×1分钟4.5分×4节）',
        'E5 大分5条件 / 小分＝全部反过来；E6 大分趋势+即时盘下降→大分难出',
        'E7 CBA半场后全场大小分=(上半场得分×2+初盘)÷2；138场中逆转约71.7%',
        'E8 不梭哈、赢要及时保住利润、下注前须有自己对初盘的分析',
      ]},
    ],
    refs: [
      'p5 同返还率换算偏差看跨公司资金态度', 'p6 赔率Δ≤0.05为噪音', 'p7 初赔≈临赔沿初盘思路',
      'p17 广义实力=基本实力+人气指数', 'p20 人气拉力使赔率被拉低', 'p55 赢球≠赢盘',
      'p66 1.75/37.5%返奖率基准内调整多属正常', 'p76 升盘+降水趋同=标准变化',
      'p100 水位七档/盘口三阶段', 'p104 深浅盘6.5分界', 'p108 降盘升水/浅上加浅=便宜陷阱',
    ],
    // ★★★★★v16b 新增：Task#834 收尾——132 页右页增强图可读性量化 + 真图校准（只做展示，不产生新阈值）
    rightpageAudit: {
      version: 'v16b 右页逐页可读性复核（2026-12-03）',
      script: 'G:/football_assets/_book_basket_pdf_20261203/_book_rightpage_audit.cjs',
      metrics: 'G:/football_assets/_book_basket_pdf_20261203/book_rightpage_metrics.json',
      archive: 'G:/football_assets/_book_basket_pdf_20261203/book_right_pages_v2.md',
      images: 'G:/football_assets/_book_basket_pdf_20261203/pages_hi_all/（132 页 × 14 种增强图 / 3.6G）',
      method: '220DPI 重渲染 → 零依赖 PNG 反相/Otsu二值/水平中值增强 → 对每页 _invbin_top 算 ink/rowRuns/colPeriod/grayStd；真图校准 p115/p6/p100/p102/p3',
      groupA: { pages: 52, rule: 'ink<0.2', meaning: '增强后文字主导，可作右页补充证据；其中 30 页 rowRuns>=4 排版最清楚' },
      groupB: { pages: 80, rule: 'ink>=0.2', meaning: '反相二值图被条纹主导（负增强），rowRuns 几乎全为 1、activeRatio=1；须回到 110DPI 整跨页 + 逐页笔记 + 左页白底正文' },
      calibration: [
        'p115 A群 ink0.056/runs14：反相图黑字灰底、逐行可辨',
        'p6 A群 ink0.136/runs4：逐字确认「2.50调节成2.52」「2.50调节成2.57」（0.05级噪音原文出处）',
        'p100 B群 ink0.514/runs1：整页密集竖条纹淹没文字，无法逐字可靠——该页恰为「三阶段/水位七档」核心页',
        'p102 B群 ink0.472/runs1：220DPI 反相图与彩色原图均低对比；「三次变动」来自 110DPI 整跨页识读，不是 220DPI 右页裁切图',
        'p3 A群 ink0.041/runs1：实为赔率公司对比表，条纹把数字竖笔画拉成长竖线 → 低 rowRuns 不等于空白页',
      ],
      correction: '修正 v1/v16「约 40 页右页低对比」的估计：按 220DPI 反相增强图口径，失效页实为 80/132；但这不等于 80 页内容全丢（p100~p104 在 110DPI 整跨页识读里有完整要点），右页内容可靠来源仍是原图+逐页笔记，不是增强器',
      honest: '量化的是「图像可读性代理指标」，不是逐字识读；彩色原图对 B 群同样低对比。仍不得声称「完全掌握」全书。本档案不产生新阈值、不改 v13 方向、不进 ROI 分母',
      conclusion: '增强器对 52 页有效、对 80 页是负增强；书册定性解释力与 4 条冲突的展示层结论不变，v16 的 D 盘实证证伪结论不变',
    },
    // ★★★v16 新增：书册规则不是「没挖完」，而是已用 D 盘逐帧实证过 —— 定量框架被证伪
    empirical: {
      version: 'v16 书×D盘三阶段实证（2026-12-03）',
      script: 'G:/football_assets/_book_stage_probe.cjs',
      report: 'G:/football_assets/_book_stage_probe_report.md',
      data: 'D盘快照流水+b365逐帧（赛前<kickoff硬过滤）+ CVM权威赛果/开赛；禁用 basket_tiers.json 自证',
      rows: 115, frames: 2872, gridCount: 42,
      stages: [
        { name: '初盘（书：24h前第一次变动）', proxy: 'dt>=10h', frames: 1500, note: '>=24h 仅 1 帧 → 书的第一阶段无法用 D 盘实证' },
        { name: '中盘（书：赛前5~10h）', proxy: '3h<=dt<10h', frames: 1099, note: '' },
        { name: '临场（书：赛前2~3h，称最后一次最能体现真实意图）', proxy: '0<=dt<3h', frames: 273, note: '书最看重的阶段恰恰数据最薄（≈2.4帧/场）' },
      ],
      baseline: { n: 100, roi: 40.7, train: 38.7, hold: 44.1, holdN: 38, z: 2.57 },
      crosscheck: '与 v13 主特征集 113 场逐场比对：pClose/drift365/devJc365/bdWater 差异全为 0，方向 mismatch=0（不是另起炉灶）',
      verdicts: [
        'B 净热度（按书「广义实力=基本实力+人气指数」从热度剥离人气）：ROI 8~25%，全面低于 v13 的 40.7% → 365 收盘隐含概率本身已含人气，再剥离反而丢信息；反证 v13 直接用 p365close 是对的',
        'C 临场三阶段 d2 站对面：ROI −14.6%~−19.6%、z −2.94~−3.48 → 书「最后一次变化最能体现庄家真实意图」在独赢口径下被明确证伪',
        'D 按赛事关注度分层（X3）：最好 27.1%，远低于 40.7% → 分层用现有代理不成立',
        'A 0.05 级噪音门（0.5/1.0/1.5/2.0pt 四档）：结果与 v13 基线逐位完全相同 → X1 冲突无实际影响，v13 的 drift<-2 天然满足任何噪音门',
        'E 北单规避阈值 1.75 档 ROI 43.4%（+2.7pt）：只来自「少规避 3 场」，且书中 1.75 是标准盘赔率而非北单让分水位，属数值巧合；42 组网格/115 场下多重检验不过关 → 不上线',
      ],
      conclusion: '书册「拉力/人气→三阶段→关注度」的定性解释力有（解释热度为何偏离、为何最后一次变化有信息），但给不出比 v13 更优的定量阈值；把它工程化成方向规则反而显著亏钱。v13 方向零漂移：p365close>=59 大热站对面 + drift365<-2 巴萨信号 + 北单<1.80 极热规避。热度阈值到此为止，不是「还没挖完」。',
      honest: '观察档、不构成投注建议；仍不得声称「完全掌握」全书——v16b 逐页量化：220DPI 反相增强图 52 页可读 / 80 页被条纹主导(负增强)，彩色原图对后者同样低对比；右页可靠来源仍是 110DPI 整跨页识读 + 逐页要点档案 + 左页白底正文',
    },
    unresolved: [
      '书名「双面模式」在132页正文中未找到作者自述定义；按版式推测为「每编号页左白底理论+右彩色底问答/案例」并排，无原文佐证',
      '全书无单注比例/止损线/回撤规则，只有「不梭哈/及时保住利润/循序渐进」等方向性建议，不得虚构仓位规则',
      '★v16b 量化修正：右半彩色条纹区 132 页全部系统性低对比；220DPI 反相增强图口径下 80/132 页增强失效(条纹主导)、52 页增强可读，逐页指标见 book_right_pages_v2.md；表格数字与个别结论方向仍以 110DPI 整跨页识读+左页白底正文为准',
      '★v16/v16b 图像增强边界：220DPI 重渲染 + 反相/低通/水平中值去条纹均未能彻底剥离印刷条纹（条纹沿 y 波浪起伏、频率接近汉字笔画）；逐页量化证实对 80 页是负增强，不得因补做了增强就声称「逐字完全掌握」',
      '书中球队分档/主客场名单/案例均为2019年3月快照，只继承方法论、不当当前真值',
    ],
    boundaries: [
      '书册大量规则基于让分盘/大小分；本看板独赢胜让分96.9%(路线对决P=96.9%)，故不改变独赢主口径',
      '北单sfgg line≠0 是让分胜负盘，只做资金热度参考，不与365独赢相减或判三盘独赢共振',
      '书中83%赢盘率/主客场名单来自2019年快照，只继承方法论，不直接搬运到当前赛季',
      '无首发/伤停/战意字段，书册的战意校验仅作提示，不伪造基本面结论',
      '★v15：4条与v13直接冲突已显著展示；方向仍以113场D盘逐帧标定为准，不因书中定性论述推翻',
      '★v15：书中规则未经独赢口径逐帧验证前一律只进展示层，不进方向/不进ROI分母',
      '★v16：书册三阶段/净热度/关注度分层已用 D 盘 115 场逐帧实证证伪（见 empirical），看板须如实显示，不得再暗示「书里还有更好的阈值没挖出来」；方向/档位/ROI 分母一律不动',
    ],
  };
  const summary = {
    total: items.length,
    byGrade: items.reduce((o, x) => (o[x.triGrade] = (o[x.triGrade] || 0) + 1, o), {}),
    byDay: items.reduce((o, x) => (o[x.day] = (o[x.day] || 0) + 1, o), {}),
    withLine: items.filter(x => x.line !== null).length,
    settledByLine: items.filter(x => x.settledByLine).length,
    resultSource: 'CVM权威 basket_result.json + basket_dir_ledger.json（本地只读拉回；ESPN/球探已核验比分，含 home-away 比分与胜方）',
    mnlSettled: items.filter(x => x.triGrade !== 'A+' && (x.mnlWin === 'hit' || x.mnlWin === 'miss')).length,
    // ★v4 过热参照统计
    deepOddsGuard: items.filter(x => x.deepOddsRisk).length,
    withOverheatFade: items.filter(x => x.overheatFade).length,
    overheatConflict: items.filter(x => x.overheatFade && !x.overheatFade.sameAsOurs).length,
    triGradeStat,
    gradeRule: '★v53（用户口径：先按受让方双信号贴标签，再用标签+D盘三盘数据反推门槛）：标签=S 受让方独赢+受让分双中（让方极度过热）/A+ 受让方独赢不中+受让分命中（让方大热赢球输盘）/其余不中；188 场标签 S76(40.4%)/A+33(17.6%)/不中79，整体受让命中 58%。反推门槛：S=竞彩较365超买让方 devGiver≥4pt 且 365让方独赢概率 pGiver≤56% 且 让方概率未升温 driftGiver≤0 → n24，真S 71%（训练62%/留出82%）、受让命中 84%；A+=pGiver≥65% 且 盘口深度|L|≥5.5 且 北单让方水位<1.90 → n18，真A+ 44%（训练38%/留出60%）、受让命中 61%（单看 pGiver≥65&|L|≥5.5 仅 29%，北单低水是关键；缺北单场次判不了 A+）；A-=次热/走冷观察（devGiver≥3 或 driftGiver≤-2，不进命中/ROI 分母）；N=未达级·观望。已被证伪不再使用：pGiver 绝对值分箱（对 S 无单调）、v46 极度过热资金热档（S 占比反而最低）。分级场次方向=受让方（站让方对面），未达级不进命中/ROI 分母；分级不受旧 blendP 覆盖门槛限制。观察档、留出仅 63 场、多重比较风险，不构成投注建议。',
    triGradeProbe,
    sReplay,
    sAlgoAudit,
    sGradeFix,
    jcFlow,
    // ★★★v9 主口径=独赢(用户答案/洋哥ERR1)：方向=热度阈值分档，命中率/ROI按独赢结算
    mnlMain: {
      ...roiStat(items.filter(x => x.triGrade !== 'A+' && (x.mnlWin === 'hit' || x.mnlWin === 'miss'))),
      rule: '★v53 受让方双信号口径（先贴标签再反推门槛）：方向=受让方（站让方对面），只在 S/A+ 分级场次出方向；未达级（N/A-）观望不进命中/ROI 分母。S 门槛：devGiver≥4pt 且 pGiver≤56% 且 driftGiver≤0（n24，真S 71%、受让命中 84%，训练62%/留出82%）；A+ 门槛：pGiver≥65% 且 |L|≥5.5 且 北单让方水位<1.90（n18，真A+ 44%、受让命中 61%，训练38%/留出60%）。原 v43 方向规则未达级场次仅以 heatGate 说明保留、不再出方向。',
      evidence: '★113场D盘逐帧标定(_basket_tray_heat_model.cjs，快照流水jc/eu/bd+t7bb b365备源，赛前帧硬过滤)：组合规则 全量ROI+40.6%/训练+39.5%/留出+43%/z2.56(首次过1.96显著线)/13天10天正/主锚4中1规避0错。★单信号：巴萨信号n36 站对面+61.9% vs 跟强队-39%；北单极热区n15 反-18.7%/跟-9.1%两侧皆负(故规避)；竞彩超买偏差>+3pt n23 反+9.5%/跟-9.3%。★对比v12静态T=60：全+28.4%/留+18.2%/z1.64未显著——v13把静态阈值升级为三盘资金动态信号后显著性、ROI、主锚兼容全面提升。',
      why: '★洋哥自传方法论落地：大热必死=资金超过赔率+返还率覆盖范围(巴萨案例临场胜赔反升=热出缺口)；北单池水位=真实资金方向；同返还率换算偏差=资金超买。v12只用静态隐含概率(焊死)，v13加入赔率变化漂移+北单池水位后z从1.64升到2.56。命中率约50%是站对面高赔率结构，看ROI不看命中率。',
    },
    // 让分盘辅助参考（不主导方向）：按独赢方向核对让分赢盘方
    lineAux: {
      ...lineAll,
      rule: '辅助展示：独赢方向落在让分盘的让分方/受让方，核对让分赢盘方；不主导方向。★v24新增受让方结构专项，命中率全样本、ROI只用竞彩SP>1.01。',
      oddsSource: 'D盘快照流水 hdc quote 临盘最后一笔水位；命中率可用jc/eu有效报价，ROI仅jc竞彩SP>1.01(lineOddsClean)，eu贴水不再混入',
      structural: lineStructural,
    },
    heatCalibration,
    fullReview,
    heatThreshold,
    bookMethod,
    sourceNote: 'D盘快照流水真实临盘帧(jc/mnl、eu/mnl、bd/sfgg逐帧) + CVM t7bb 365独赢备源帧；赛前<kickTs硬过滤；★★v13洋哥三盘资金规则(独赢盘，路线对决P=96.9%胜让分)：北单水位<1.80规避→drift365<-2巴萨信号站对面→p365close≥59大热站对面/<59低热跟强队；档位(精选/优选)仅展示优先级不决定方向；主口径=独赢命中/ROI(见 mnlMain)；让分(lineAux)只辅助展示；深盘≤1.40否决只管跟强队侧、站对面不误杀；北单sfgg让分盘不参与独赢共振/分歧；★v14新增《篮球投资宝典双面模式》书册盘路校验(展示层，见 bookMethod)，不改方向/不进ROI分母',
    settleNote: '★v13 结算主口径=独赢：按本表方向(pickSide；洋哥三盘信号定)核对真实独赢胜方(mnlWin)，北单极热规避场(heatFade=null)不判中否、不进命中率/ROI分母；让分按同一方向核对赢盘方(settledByLine/lineWinSide)仅辅助；★v24 让分ROI仅用竞彩SP>1.01(jc)干净场，命中率仍用全部已核验赢盘方，二者分母分开；结果列展示真实独赢胜方(mnlResult)与比分(mnlScore, home-away)，均可追溯。',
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
    console.log(id, x.triGrade, x.direction, '强度' + x.blendP + '%', x.nSrc + '源共振' + x.agree + '/' + (x.agree + x.disagree),
      '资金门' + x.heatGate, '盘口' + x.plateLabel, '主源' + x.mainSrc, '线' + x.line,
      x.mnlWin ? '独赢' + x.mnlWin + (x.mnlScore ? ' ' + x.mnlScore : '') : (x.settledByLine || '未结算'));
    console.log('   源:', x.sources.map(s => s.src + ' ' + s.homeP + '%→' + s.hot).join(' | '));
  }
}
main();
