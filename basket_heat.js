/* 独立篮球观察板块；以外链 defer 加载，不调用足球引擎或改写足球筛选。 */
(function () {
  'use strict';
  if (window.__basketHeatLoaded) return;
  window.__basketHeatLoaded = true;

  const MARKETS = { mnl: '胜负 / 独赢', hdc: '让分胜负', hilo: '大小分' };
  const SOURCES = { jc: '竞彩篮球', eu: 'Bet365（公开转引）', bd: '北单胜负过关' };
  const STATES = { ok: '成功', partial: '部分成功', error: '失败', blocked: '停用 / 访问受限', pending: '等待', cached_sample: '已导入缓存快照（非实时采集成功）', not_connected: '未接入' };
  const IMPORT_NOTICE = '真实抓取快照导入·非实时·采集时刻未核，不计赛前意见';
  /* ★v39 Word完整电子版精读（纯展示层·方向零漂移·S机制零改动·账本/ROI/阈值/锁档零改动）：
     用户把《篮球投资宝典·双面模式》转成 28 万字 Word OCR 电子版；此前扫图版右半页系统性低对比、
     80 页增强失效的"看不清"点已逐条读全。这里只如实呈现书册方法论骨架 + 攻克点 + 诚实边界。
     此前 v16 已用 D 盘 115 场逐帧证伪书册定量框架，"读全≠可用"，仍不进方向/阈值/账本/ROI/锁档。 */
  const BOOK_WORD = {
    version: 'v39 Word 完整电子版精读',
    scale: '28 万字 OCR / 4218 段 / 300 页（154 张扫描页拆分）/ 72 张还原表格；此前扫图版只有 132 张双面跨页（到书页261），右半页系统性低对比，且整个第5部分执行面缺失',
    parts: [
      { name: '第1部分 基础', chapters: '第1~2章', points: [
        '篮彩=竞技彩票：可预测性/相对透明性/博弈性；买彩票失去理智即赌博，要理性',
        '预测四因素：近期战绩、排名实力、战意、随机（裁判尺度/心态/冲突）',
        '返奖率 P=A×B/(A+B)，1.67×2.30→96.74%；投注占比 2.50→70% / 2.30→65% / 2.80→75%，偏差≤5%',
        '噪音阈值 0.05（站点即时赔率误差本身>0.05）；竞彩篮球 68% 返奖 + 1% 调节基金',
      ]},
      { name: '第2部分 基本面', chapters: '第3~4章', points: [
        '广义实力=基本实力+人气指数；拉力永远指向下拉/拉低，须把人气溢价剥离',
        '分档 A≥70% / B 50~69% / C 35~49% / D<35%；档差1→1~5分、2→6~10分、3→11~15分',
        '赢球≠赢盘：勇士赢盘率 42.4%（第26名）、独行侠总盘路第3；赢盘率与板凳深度最相关',
        '主客场阈值：主场龙>57% / 主场虫<39% / 客场龙>60% / 客场虫<42%',
        '战意：轮休/摆烂/避强敌→放水，等首发公布再确认；裁判/派系/德比/赛制亦入基本面',
        '效率净胜值（第22项）最客观；外援依赖指数低才是真强队',
      ]},
      { name: '第3部分 盘路思维', chapters: '第5~10章（v5.2 更正：含让分盘理论8章/标准盘37.5%属第7章·原图"7.2"确证/博彩公司10章）', points: [
        '开盘=矛盾统一体：低水增信心但降赔付，高水降信心但增赔付',
        '初盘=第一印象；越近临场越反映真实，但要防诱盘',
        '凯利指数：越小庄家收益越大、>1 亏损，越近临场越准；高于返还率=该项风险大难打出',
        '胜率法（v5.1 更正，原文无"九项打分"）：22项静态指标(第22项效率净胜值最客观)+雷达图五维刻度(助攻2/篮板3/抢断0.5/盖帽0.6/得分6)+第7章六条逐项打分→Ak=6.05，胜率=(6.05−3.5)/3.5≈72.9%',
        '标准盘基准 37.5%；80% 赔率变化属正常调整',
      ]},
      { name: '第4部分 亚盘分析', chapters: '第11~15章（v5.1 更正：起点为书页195/第11章，非第8章）', points: [
        '水位七档：超低<0.75 / 低0.75~0.85 / 中低0.86~0.90 / 中0.91~0.95 / 中高0.96~1.00 / 高1.00~1.08 / 超高>1.08',
        '三阶段：初盘（受注前）/ 中盘（赛前5~10h，15~18点反复变化）/ 临场（赛前2~3h剧烈变动）',
        '深浅盘 6.5 分界；弱势方让深盘→走上盘，强势方让浅盘→走下盘；不要一见强队深盘就反买',
        '降盘升水=陷阱（赢球输盘）；升盘降水区分早升早降与临场1~2h 平衡失控',
        '大小分 216 基准；大分5条件（初盘高于场均得分和3~5分、不低于场均失分和5分、后市稳定）；变盘反向',
        'CBA 半场公式：全场大小分=(上半场×2+初盘)/2；半场×2与初盘差>10分共138场，上半小/下半大99场',
      ]},
      { name: '第5部分 执行面', chapters: '第16~17章（Word 新读全重点）', points: [
        '仓位纪律：安全资金线=总资金 1/10~1/12；<5% 轻注、>20% 重注；赢1万出金5000留5000',
        '均注最合理；倍投三种（10/20/30…、10/20/40/80/160、10/15/23），大额倍投必破产',
        '8 大心理误区：不控制资金/不认真准备/举棋不定/欲望无止境/当赌场/主观太强/不肯认输/心态不平',
        '「你所赢的必须是你能输得起的」：用闲钱、不借钱、不影响正常生活工作',
      ]},
    ],
    breakthroughs: [
      '旧结论为何错：旧 PDF 只渲染 132 张扫描图（到书页261），Word 版到 300 页/154 张——第5部分执行面（控制资金+投资心理学）整部分缺失，这才是"全书无仓位纪律"误判的根因',
      '仓位纪律：旧笔记断言"全书无单注比例/止损线"是错的——Word 版读到安全资金线 1/10~1/12、<5% 轻注/>20% 重注、赢1万出金5000',
      'p108 旧记"1万元得10万元"存疑：原文实为"做一单赚1万元→出金5000、留5000"的仓位纪律，不是收益承诺',
      'p115 盘中原则（旧记"五规则·第5条不可读"）：Word 原文实为四原则——第二节买小/第三节买大/上半场大分全场买小/第四节入手下盘；"保住利润、绝不梭哈"出自心态段，并非第五条',
      'p119 关键动词（旧记"不清"）：易胜博同对手第二场"反之放弃"——终盘相对第一场高/低开2分才出击，否则放弃',
      'p121~122"让4~8分"关系（旧记"不可靠"）：同队让分 4 升 5 仅 1 分也重要；受让 4.5 等赛果',
      'p126~127 条件③④（旧记"与案例矛盾"）：大分初盘高于场均得分之和3~5分、不低于场均失分之和5分以上',
      'p130/131 变盘分数（旧记 216.5 vs 218.5 不一致）：220.5→218.5 降2分=大分难出（实得200分）；195.5→196.5 升1分=小分难出（实打出大分）',
      '水位七档、临场三阶段、博彩公司三家（Interwetten/易胜博/韦德）操盘手法全部读全',
    ],
    unsolved: '「双面模式」定义：全书正文（含 Word 版）仍无作者自述，只能从版式推测（正面理论+反面彩色问答/案例），诚实保留未解',
    boundary: 'Word 版读全只提升"看得清"，不改变"能不能用"：此前 v16 已用 D 盘 115 场逐帧证伪书册定量框架（净热度/临场三阶段/关注度分层全部显著劣于 v13 基线），书册只做定性解释。v5.2 已对 4 张关键原图逐张复核（胜率72.9%/标准盘37.5%/仓位1/10~1/12/变盘220.5→218.5，硬数字全对），四轮自检累计更正 4 处档案错误（p115实为四原则、旧PDF缺第5部分、第8~10章归属第3部分+"九项打分"实为22项指标+五维雷达+六条打分、标准盘37.5%属第7章非第9章）——文字层已通但不敢称完全弄通。本区块为纯展示层——S 级判定条件/阈值/方向/账本/结算/ROI/锁档/历史 S 回放全部零改动，不构成投注建议。',
  };
  const state = { data: null, ledger: null, preset: null, overheat: null, tiers: null, recvView: null, comboStats: null, day: '', market: 'mnl', keyword: '', selling: false, onlyProblems: false, loading: false, focus: null };
  let modal;
  let observer;
  const scriptURL = document.currentScript && document.currentScript.src;

  function object(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function list(v) { return Array.isArray(v) ? v : []; }
  function text(v) { return typeof v === 'string' || typeof v === 'number' && Number.isFinite(v) ? String(v) : ''; }
  function esc(v) {
    return text(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function num(v) {
    if (typeof v !== 'number' && typeof v !== 'string') return null;
    if (typeof v === 'string' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim())) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function odd(v) { const n = num(v); return n !== null && n > 0 ? n : null; }
  function fmt(v, digits) { const n = num(v); return n === null ? '未取得' : n.toFixed(digits === undefined ? 2 : digits); }
  function timestamp(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)) return null;
    const n = Date.parse(v);
    return Number.isFinite(n) ? n : null;
  }
  function moment(v) { return timestamp(v) === null ? '未取得 / 时点未核' : esc(v.replace('T', ' ')); }
  function keys(market) { return market === 'hilo' ? ['over', 'under'] : ['home', 'away']; }
  function labels(market) { return market === 'hilo' ? ['大分', '小分'] : ['主队', '客队']; }
  function quote(raw, market, rawWater) {
    const q = object(raw), ks = keys(market);
    const a = odd(q[ks[0]]), b = odd(q[ks[1]]), line = market === 'mnl' ? null : num(q.line);
    if (a === null || b === null || market === 'mnl' && (a <= 1 || b <= 1) || market !== 'mnl' && line === null) return null;
    return { a: a, b: b, line: line, decimal: !rawWater || market === 'mnl' };
  }
  function bdQuote(raw) {
    const q = quote(raw, 'mnl');
    return q && q.a >= 1.01 && q.b >= 1.01 ? q : null;
  }
  function imported(data) { return object(data).mode === 'imported_snapshot'; }
  function captureUnknown(row, endpoint) {
    return imported(state.data) || object(state.data).captureTimeVerified === false || row.captureTimeVerified === false || object(endpoint).captureTimeVerified === false;
  }
  function probabilities(q) {
    if (!q || q.decimal === false || q.a <= 1 || q.b <= 1) return null;
    const sum = 1 / q.a + 1 / q.b;
    if (!Number.isFinite(sum) || sum <= 0) return null;
    return { a: (1 / q.a) / sum, b: (1 / q.b) / sum, R: 1 / sum };
  }
  function lineText(q, market) {
    if (market === 'mnl') return '独赢（无让分线）';
    if (!q) return '盘口线未取得';
    return market === 'hilo' ? '总分线 ' + fmt(q.line) : '原始让分线 ' + fmt(q.line) + '（不擅自换向）';
  }
  function quoteHTML(raw, market, withProbability, rawWater) {
    const q = quote(raw, market, rawWater);
    if (!q) return '<p class="bh-missing">本玩法报价缺失或字段无效（空值不当作 0）</p>';
    const ls = labels(market), p = withProbability ? probabilities(q) : null;
    let html = '<p>' + esc(lineText(q, market)) + '</p><p class="bh-price">' +
      (q.decimal ? '十进制赔率：' : '原始水位：') + ls[0] + ' ' + fmt(q.a) + ' / ' + ls[1] + ' ' + fmt(q.b) + '</p>';
    if (!q.decimal) html += '<p class="bh-muted">原始水位制式未核，不标作十进制赔率；禁止概率、返还率与 Δpp 换算。</p>';
    if (withProbability && p) {
      html += '<p>去水隐含概率 q：' + ls[0] + ' ' + fmt(p.a * 100) + '% / ' + ls[1] + ' ' + fmt(p.b * 100) + '%</p>' +
        '<p class="bh-muted">隐含返还率 R ' + fmt(p.R * 100) + '%；这是赔率归一化，不是资金占比，也不是已验证的真实胜率。</p>';
    }
    return html;
  }
  function sameLine(a, b, market) { return !!a && !!b && (market === 'mnl' || a.line === b.line); }
  function delta(a, b, market) {
    if (!sameLine(a, b, market)) return '盘口线不同：不计算 Δpp';
    const pa = probabilities(a), pb = probabilities(b), ls = labels(market);
    if (!pa || !pb) return '归一化无效：不计算 Δpp';
    function signed(n) { return (n > 0 ? '+' : '') + n.toFixed(2); }
    return ls[0] + ' ' + signed((pb.a - pa.a) * 100) + ' pp / ' + ls[1] + ' ' + signed((pb.b - pa.b) * 100) + ' pp';
  }
  /* 2026-11-25：旧版把 errors 全量 join 后塞进每一场详情，页面可膨胀到 75 万字符。
     改为归并摘要（同型×N + 前若干条首行），完整原文仍留在 basket_heat.json，不删数据。 */
  function sourceErrors(data, source) {
    const errs = list(object(object(data.sourceStatus)[source]).errors).map(text).filter(Boolean);
    if (!errs.length) return '';
    const buckets = new Map();
    errs.forEach(raw => {
      const one = String(raw).split(/\r?\n/)[0].replace(/^\s*\d{6,8}:\s*/, '').trim();
      const key = /<!DOCTYPE|<html/i.test(String(raw)) ? '源站拦截页（HTML 正文已省略）'
        : /HTTP\s*567/.test(one) ? '源站 HTTP 567 访问限制' : (one || '未分类错误');
      buckets.set(key, (buckets.get(key) || 0) + 1);
    });
    const top = Array.from(buckets.entries()).sort((a, b) => b[1] - a[1]).slice(0, 2)
      .map(x => x[0].slice(0, 64) + (x[1] > 1 ? '×' + x[1] : '')).join('；');
    return '共 ' + errs.length + ' 条：' + top + (buckets.size > 2 ? '，另有 ' + (buckets.size - 2) + ' 类' : '');
  }
  function euIdentity(row) {
    const match = object(row.euMatch);
    return text(match.id) && text(match.home) && text(match.away) && num(match.kickTs) !== null ? match : null;
  }
  function euBlocked(row) {
    return object(object(state.data.sourceStatus).eu).state === 'blocked' || object(row.eu).blocked === true;
  }
  function euFailure(row) {
    const eu = object(row.eu), status = object(object(state.data.sourceStatus).eu);
    return euBlocked(row) ? '报价获取失败（源站访问受限；非无报价）' :
      status.state === 'error' || text(eu.sourceError) ? '报价获取失败（详见来源原因）' : '报价未接入（当前玩法未采得有效报价）';
  }
  function missingReason(row, source, market) {
    const endpoint = object(row[source]), data = object(state.data);
    const status = object(object(data.sourceStatus)[source]), evidence = object(data.evidence);
    const rejected = object(evidence[source === 'eu' ? 'euRejected' : 'bdRejected']);
    const linked = source === 'eu' && euIdentity(row);
    const blocked = source === 'eu' && euBlocked(row);
    const reasons = [clipReason(text(status.reason)), clipReason(text(endpoint.sourceError)),
      blocked ? clipReason(text(object(status.blockEvidence).pageText) || text(object(endpoint.blockEvidence).pageText)) || '源站访问受限，已停用，不绕过重试' : '',
      text(endpoint.reason), text(object(endpoint.marketErrors)[market]), sourceErrors(data, source),
      !linked && !blocked ? text(rejected[row.id]) : '', !linked && !blocked ? text(evidence.externalLinkBlocker) : ''];
    return Array.from(new Set(reasons.filter(Boolean))).join('；') || '采集结果未提供本场此端报价，不能推定已取得';
  }
  function clipReason(s) {
    s = text(s);
    if (/<!DOCTYPE|<html/i.test(s)) return '源站返回拦截页（HTML 正文略，完整原文见 JSON）';
    return s.length > 160 ? s.slice(0, 160) + '…' : s;
  }
  function flag(value, yes, no) { return value === true ? yes : value === false ? no : '未核实'; }
  function staleText(row, endpoint) {
    if (captureUnknown(row, endpoint)) return '采集时刻未核，不计赛前意见；导入时间不作为抓取时点';
    if (row.stale === true || object(endpoint).stale === true) return '旧快照保留，不当作本次新鲜数据';
    return timestamp(row.kickoff) !== null && timestamp(row.kickoff) <= Date.now() ? '已到开赛时点，仅保留快照观察' : '快照观察（非实时推送）';
  }
  function historyHTML(row, market) {
    const rawFrames = list(object(row.jcHistory)[market]);
    const observed = timestamp(row.observed_at), kick = timestamp(row.kickoff);
    const frames = rawFrames.map((raw, index) => {
      const f = object(raw), poll = f.kind === 'poll';
      const t = timestamp(poll ? f.observed_at : f.source_time);
      return { raw: f, q: quote(f.quote, market), t: t, index: index, poll: poll,
        eligible: !captureUnknown(row) && f.captureTimeVerified !== false && (!poll || f.captureTimeVerified === true) &&
          f.analysisEligible === true && f.pregame === true && t !== null && kick !== null && observed !== null && t < kick && t <= observed };
    }).sort((a, b) => (a.t === null ? Infinity : a.t) - (b.t === null ? Infinity : b.t) || a.index - b.index);
    const current = quote(object(row.markets)[market], market);
    const valid = frames.filter(f => f.eligible && f.q);
    const first = valid[0];
    const base = valid.find(f => sameLine(f.q, current, market));
    const currentEligible = !captureUnknown(row) && observed !== null && kick !== null && observed < kick && row.stale !== true;
    let headline = '<p>开→当前：' + (first ? '最早已取得赛前帧（' + (first.poll ? '轮询观察时点' : '真实源时点') + '）' + moment(first.poll ? first.raw.observed_at : first.raw.source_time) : '未取得可用赛前历史起点') +
      ' → 当前观察 ' + moment(row.observed_at) + '；历史 ' + rawFrames.length + ' 帧。</p>';
    headline += '<p class="bh-muted">最早取得帧不保证是真正开盘；缺历史不虚构开盘。poll 按已核观察时点排序和验赛前资格，历史回填仅用真实 source_time，不以观察或导入时间补造源时点。仅计算竞彩同玩法、同盘口线的去水隐含概率变化，不代表资金流速。</p>';
    headline += '<p data-basket-delta>' + (currentEligible && base ? '同盘口 Δpp（同线最早帧→当前）：' + delta(base.q, current, market) :
      '同盘口 Δpp：未计算（' + (!currentEligible ? '当前时点不具赛前新鲜资格' : !current ? '当前报价缺失' : '缺少同线合格历史帧') + '）') + '</p>';
    if (first && current && !sameLine(first.q, current, market)) headline += '<p>最早帧与当前换线：只展示原始线，不跨线相减。</p>';
    let previous = null;
    const table = frames.map(f => {
      const q = f.q;
      let change = '缺少相邻合格帧';
      if (!f.eligible || !q) change = '时点 / 赛前资格 / 报价未核，不参与 Δpp';
      else if (previous) change = delta(previous.q, q, market);
      previous = f.eligible && q ? f : null;
      return '<tr data-basket-frame="history" data-market="' + market + '"><td>源时点 ' + moment(f.raw.source_time) +
        '<br><small>' + (f.poll ? '轮询观察时点 ' : '采到 ') + moment(f.raw.observed_at) + '</small></td><td>' + esc(lineText(q, market)) + '</td><td>' +
        (q ? fmt(q.a) + ' / ' + fmt(q.b) : '无效 / 缺失') + '</td><td>' + esc(f.raw.kind || '未标记') +
        '；' + (f.eligible ? '赛前合格' : '仅原始展示') + '</td><td>' + esc(change) + '</td></tr>';
    }).join('');
    return '<details class="bh-history"><summary>开→当前历史帧与同盘口 Δpp</summary>' + headline +
      '<div class="bh-scroll" tabindex="0" aria-label="竞彩历史帧横向滚动表"><table><thead><tr><th>源时点 / 采集时点</th><th>原始线</th><th>' + labels(market).join(' / ') +
      '</th><th>类型与资格</th><th>相邻同线 Δpp</th></tr></thead><tbody>' + table +
      '<tr data-basket-frame="current" data-market="' + market + '"><td>当前观察 ' + moment(row.observed_at) + '</td><td>' + esc(lineText(current, market)) + '</td><td>' +
      (current ? fmt(current.a) + ' / ' + fmt(current.b) : '缺失') + '</td><td>当前快照</td><td>' +
      esc(currentEligible && previous ? delta(previous.q, current, market) : '缺少合格相邻历史 / 当前资格不足') +
      '</td></tr></tbody></table></div></details>';
  }
  function jcHTML(row, market) {
    const selling = object(row.poolSelling)[market];
    return '<section class="bh-source" data-source="jc" data-market="' + market + '"><h4>一盘 · 竞彩篮球</h4><p>玩法在售：' +
      flag(selling, '采集时在售', '采集时不在售') + '；比赛状态 ' + esc(row.status || '未核') + '</p>' +
      quoteHTML(object(row.markets)[market], market, true) + '<p class="bh-muted">采集 ' + moment(row.observed_at) +
      '；' + esc(staleText(row)) + '</p>' + (!quote(object(row.markets)[market], market) ? '<p class="bh-missing">缺端说明：本场竞彩该玩法未提供有效双边赔率或盘口线。' + esc(sourceErrors(state.data, 'jc')) + '</p>' : '') +
      historyHTML(row, market) + '</section>';
  }
  function euIdentityHTML(row) {
    const match = euIdentity(row);
    if (!match) return '<p data-basket-eu-identity>比赛身份尚未关联；不把候选赛程当作本场报价。</p>';
    const capture = object(match.capture), kick = new Date(num(match.kickTs) * 1000);
    return '<div data-basket-eu-identity><p>已匹配 tid：<strong>' + esc(match.id) + '</strong>；' + esc(match.away) +
      '（客队） vs ' + esc(match.home) + '（主队）</p><p>身份依据：' + esc(match.identityMethod || '后端已关联，方法未提供') +
      '；开赛时间差 ' + fmt(match.kickDeltaSeconds, 0) + ' 秒。</p><p class="bh-muted">来源：' +
      (match.cachedSchedule === true || match.staleSchedule === true ? '已存真实赛程缓存' : '后端赛程身份记录') +
      (capture.path ? '；' + esc(capture.path) + (num(capture.line) !== null ? ' · 第 ' + esc(capture.line) + ' 行' : '') : '') +
      '；赛程采集 ' + moment(match.observed_at) + '；源赛程开赛 ' + (Number.isFinite(kick.getTime()) ? moment(kick.toISOString()) : '未取得') +
      '（原始 kickTs ' + esc(match.kickTs) + '）。</p><p class="bh-muted">' +
      (match.staleSchedule === true ? '旧赛程缓存，当前赛程状态未重核；' : '') +
      '只作身份桥接，不是赔率采集时点，不计作已取得报价或赛前意见。</p></div>';
  }
  function euHTML(row, market) {
    const eu = object(row.eu), raw = object(eu.markets)[market], q = quote(raw, market, true);
    const opening = object(object(eu.opening)[market]), times = object(object(eu.sourceTimes)[market]);
    return '<section class="bh-source" data-source="eu" data-market="' + market + '"><h4>二盘 · Bet365</h4>' +
      '<p data-basket-eu-stages><strong>' + (euIdentity(row) ? '比赛身份已关联' : '比赛身份未关联') + ' → ' +
      (q ? '已取得有效原始报价' : euFailure(row)) + ' → 可比规则待核</strong></p>' + euIdentityHTML(row) +
      (q ? quoteHTML(raw, market, false, true) : '<p class="bh-missing">' + esc(euFailure(row)) + '。原因：' + esc(missingReason(row, 'eu', market)) + '</p>') +
      (q && euBlocked(row) ? '<p class="bh-missing">源站访问受限；仅保留已取得的原始报价，不代表本轮采集成功。原因：' + esc(missingReason(row, 'eu', market)) + '</p>' : '') +
      '<p>可比状态：' + (eu.comparable === true ? '源标记可比；本观察板仍未核验结算规则，不启用跨源差值' : 'comparable=false / 尚未核实，不启用跨源差值') +
      '；规则待核不妨碍原始报价展示。</p><p class="bh-muted">' + esc(eu.reason || '第三方公开转引；水位制式、让分符号、含加时和源时间均待核') + '</p>' +
      '<p class="bh-muted">报价采集 ' + moment(eu.observed_at) + '；赛前标记 ' + flag(eu.pregame, '是', '否') + '；' + esc(staleText(row, eu)) + '</p>' +
      '<p class="bh-muted">源变更时间（原样）：' + esc(times.display || '未取得') + '；核验 ' + flag(times.verified, '已标记核验', '未核验') + '</p>' +
      (quote(opening.quote, market, true) ? '<details><summary>网页标签“初盘”（非已验证开盘）</summary>' + quoteHTML(opening.quote, market, false, true) +
        '<p class="bh-muted">源标签时点 ' + esc(opening.source_time || '未取得') + '；不参与历史 Δpp 或赛前信号。当前 JSON 未提供 Bet365 连续历史帧。</p></details>' :
        '<p class="bh-muted">Bet365 初盘 / 连续历史未取得，不编造开→当前变化。</p>') + '</section>';
  }
  function bdHTML(row, market) {
    const bd = object(row.bd), raw = object(object(bd.markets).sfgg);
    const q = bdQuote(raw), p = probabilities(q);
    const handicap = text(bd.rawHandicap);
    return '<section class="bh-source" data-source="bd" data-market="' + market + '"><h4>三盘 · 北单胜负过关（sfgg）</h4>' +
      (q ? '<p class="bh-price">原始 SP：主胜 ' + fmt(q.a) + ' / 主负 ' + fmt(q.b) + '</p>' :
        '<p class="bh-missing">未取得有效双边原始 SP。缺端原因：' + esc(missingReason(row, 'bd', 'sfgg')) + '</p>') +
      '<p>原始让分：<strong>' + esc(handicap === '' ? '未取得（不补 0）' : handicap) + '</strong>；不推断让分方向。</p>' +
      (p ? '<p>池赔率归一份额：主 ' + fmt(p.a * 100) + '% / 客 ' + fmt(p.b * 100) + '%</p>' : '<p>池赔率归一份额：未取得</p>') +
      '<p class="bh-muted">未核返还 / 规则，不是真资金百分比；只按原始双边 SP 计算 q，不假定北单返还率为 100%。</p>' +
      '<p>可比状态：' + (bd.comparable === true ? '源标记可比，但本板未核规则，仍不执行跨源相减' : '不可比 / 待核') +
      '。' + (market === 'hilo' ? '北单 sfgg 不是大小分，不充当第三端同玩法。' : market === 'mnl' ? '北单带让分不等于独赢，永不将让分与独赢相减。' : '仅在同线、同方向、同结算均核实后才可能比较；目前未启用。') + '</p>' +
      '<p class="bh-muted">' + esc(bd.reason || '让分符号、结算规则未核实') + '</p><p class="bh-muted">采集 ' + moment(bd.observed_at) +
      '；停售 ' + moment(bd.endTime) + '（不是开赛时间）；' + esc(staleText(row, bd)) + '</p></section>';
  }
  function sale(row, market) {
    const kick = timestamp(row.kickoff);
    return !captureUnknown(row) && timestamp(row.observed_at) !== null && row.status === 'Selling' && object(row.poolSelling)[market] === true && row.stale !== true && kick !== null && kick > Date.now();
  }
  /* ★v44：原始报价明细的结尾从「方向观察账本」换成「热度证据」，不含任何方向/站对面/结算结论。 */
  function heatEvidenceHTML(row) {
    const h = heatAnalysisRows().find(r => r.id === text(row.id));
    if (!h) return '<p class="bh-muted">该场暂无逐帧热度证据（不补造）。</p>';
    return '<p style="margin:0"><b>过热方：' + esc(h.sideName || '未判') + '</b> · ' +
      (h.p === null ? '热度未取得' : fmt(h.p, 1) + '%（' + esc(h.src) + '）') + ' ' + heatLevelBadge(h.level) +
      '<br><small>365 漂移 ' + (h.drift === null ? '—' : fmt(h.drift, 2) + 'pt') +
      ' · 竞彩-365 ' + (h.dev === null ? '—' : fmt(h.dev, 2) + 'pt') +
      ' · 北单水位 ' + (h.bdWater === null ? '—' : fmt(h.bdWater, 2)) +
      ' · 三源帧 ' + [h.n365, h.nJc, h.nBd].map(v => v === null ? '—' : v).join('/') + '</small></p>' +
      '<p style="margin:4px 0">问题盘：' + problemBadges(h.problems) + '</p>' +
      (h.problems.length ? '<p class="bh-muted" style="margin:0">' + h.problems.map(p => '· ' + esc(p.why)).join('<br>') + '</p>' : '');
  }
  function rowHTML(row) {
    const market = state.market;
    const hasJC = !!quote(object(row.markets)[market], market);
    const hasEU = !!quote(object(object(row.eu).markets)[market], market, true);
    const hasBD = !!bdQuote(object(object(row.bd).markets).sfgg);
    const missing = [!hasJC ? '竞彩本玩法缺报价' : '', !hasEU ? 'Bet365：' + euFailure(row) + '；' + missingReason(row, 'eu', market) : '',
      !hasBD ? '北单缺SP：' + missingReason(row, 'bd', 'sfgg') : '北单sfgg与当前市场可比规则未核'].filter(Boolean);
    return '<article class="bh-match" data-basket-row="' + esc(row.id) + '" data-market="' + market + '">' +
      '<header><h3>' + esc(row.away) + ' <small>（客队）</small> vs ' + esc(row.home) + ' <small>（主队）</small></h3>' +
      '<p>' + esc(row.league) + ' · ' + esc(row.no) + ' · 竞彩篮球 ID ' + esc(row.id) + '</p><p>日期 ' + esc(row.day) +
      ' · 开赛 ' + moment(row.kickoff) + ' · ' + (sale(row, market) ? '当前所选玩法赛前在售快照' : '不满足当前所选玩法新鲜赛前在售条件') + '</p></header>' +
      '<div class="bh-three">' + jcHTML(row, market) + euHTML(row, market) + bdHTML(row, market) + '</div>' +
      '<footer data-basket-conclusion><strong>热度证据（仅观察 · 无方向 / 无强推）</strong><p>当前玩法竞彩 / Bet365 报价 ' + (Number(hasJC) + Number(hasEU)) +
      '/2 端；北单原始 SP ' + (hasBD ? '已取得（可比性未核）' : '缺失') + '。仅用于核过热方与问题盘判据，不构成投注信号。</p>' +
      '<div data-basket-heat-evidence>' + heatEvidenceHTML(row) + '</div><p>' +
      esc(missing.join('；')) + '</p><p class="bh-muted">源分析状态 ' + esc(object(row.analysis).state || '未提供') + '：' +
      esc(object(row.analysis).reason || '无合格篮球样本外证据') + '。跨源可比 / 资金流速均未建立。</p></footer></article>';
  }

  /* ★ 2026-11-17 方向观察账本（仿足球 dir_ledger）：赛前冻结方向 + 待结算/已结算复盘。
     方向来自竞彩真实报价的去水隐含概率倾向方 = 赔率观察方向，不是资金流向、不是有 edge 的下注建议。 */
  function ledgerEntries(row, market) {
    const items = object(state.ledger && state.ledger.items), out = [];
    for (const key in items) {
      const e = object(items[key]);
      if (text(e.id) === text(row.id) && text(e.market) === market) out.push(e);
    }
    return out;
  }
  function frozenTime(e) {
    const t = num(e.firstSeen);
    if (t === null) return '未取得';
    const d = new Date(t * 1000);
    return Number.isFinite(d.getTime()) ? esc(d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC') : '未取得';
  }
  /* ★ 2026-11-18 开盘→临盘逐帧轨迹（和足球三盘 dirTrail 口径一致）：
     每帧显示 方向/去水隐含/报价/线/Δpp；保留开盘首帧，开赛即冻结不再追加。 */
  function trailHTML(e) {
    const tr = Array.isArray(e.dirTrail) ? e.dirTrail : [];
    if (!tr.length) return '';
    const fm = (t) => { const d = new Date((num(t) || 0) * 1000); return Number.isFinite(d.getTime()) ? d.toISOString().replace('T', ' ').slice(5, 16) : '—'; };
    const pct = (v) => num(v) !== null ? fmt(v * 100, 1) + '%' : '—';
    const rows = tr.map((f, i) => {
      const first = i === 0, last = i === tr.length - 1;
      const tag = (first ? '开盘' : (last ? '临盘' : '盘' + i));
      const dpp = num(f.dA) !== null ? ((f.dA > 0 ? '+' : '') + fmt(f.dA, 2) + 'pp') : '—';
      return '<tr><td>' + tag + ' · ' + esc(fm(f.t)) + '</td><td><b>' + esc(f.pick || '—') + '</b></td><td>' +
        pct(f.pa) + ' / ' + pct(f.pb) + '</td><td>' + esc(fmt(f.a, 2)) + '/' + esc(fmt(f.b, 2)) +
        (num(f.line) !== null ? ' · 线' + esc(f.line) : '') + '</td><td>' + esc(dpp) + '</td></tr>';
    }).join('');
    return '<details class="bh-trail" style="margin:4px 0 0"><summary style="cursor:pointer;color:var(--mut,#8b98a9);font-size:12px">' +
      '开盘→临盘轨迹 ' + tr.length + ' 帧（首登冻结方向不变， trace 仅记录变化）</summary>' +
      '<div class="bh-scroll"><table style="font-size:12px"><thead><tr><th>时点</th><th>方向</th><th>去水隐含(主/客)</th><th>报价/线</th><th>同线Δpp</th></tr></thead><tbody>' +
      rows + '</tbody></table></div></details>';
  }
  function directionHTML(row, market) {
    const list = ledgerEntries(row, market);
    if (!list.length) return '<p data-basket-dir-note>该玩法无赛前冻结方向（非赛前合格场或报价无效，不补造）</p>';
    return list.map(e => {
      const settled = e.result !== null && e.result !== undefined;
      const res = settled ? ({ win: '中', lose: '未中', push: '走水' }[e.result] || e.result) : '待结算';
      const resColor = settled ? (e.result === 'win' ? '#16a34a' : '#e54545') : 'var(--mut,#8b98a9)';
      const dp = object(e.deltaPP), dpTxt = dp && num(dp.dA) !== null ?
        ' · 同线Δpp ' + ((dp.dA > 0 ? '+' : '') + dp.dA.toFixed(2) + 'pp') : '';
      return '<div data-basket-dir-entry data-dir-key="' + esc(e.id + ':' + e.market) + '">' +
        '<p style="margin:0"><b>方向（观察·非投注建议）：' +
        esc(e.pick) + '</b> · 去水隐含 ' + (num(e.probA) !== null ? fmt(e.probA * 100, 1) + '%' : '—') + dpTxt +
        '<br><small>首登冻结 ' + frozenTime(e) + ' · 规则 ' + esc(e.ruleV || '—') +
        ' · 结算 <span style="color:' + resColor + '">' + res + '</span>' +
        (settled && text(e.finalScore) ? ' · 最终比分 ' + esc(e.finalScore) : '') +
        (settled && num(e.pl) !== null ? '（盈亏 ' + (e.pl > 0 ? '+' : '') + fmt(e.pl, 2) + '）' : '') + '</small></p>' +
        trailHTML(e) + '</div>';
    }).join('');
  }
  /* ★ 2026-11-20 统计随日期筛选联动（用户要求：点全部按全部、点哪天显示哪天的结算/命中率）。
     前端复算口径与服务端 _basket_dir_ledger.cjs finish()/feed() 完全一致：
     n=已结算数(含走水)；hit=win/(win+lose)不含走水；roi=Σpl/n；se=100/√n。 */
  function ledgerAgg(list) {
    let n = 0, win = 0, lose = 0, push = 0, pl = 0;
    for (const raw of list) {
      const e = object(raw);
      if (e.result === null || e.result === undefined) continue;
      n++;
      if (e.result === 'win') win++; else if (e.result === 'lose') lose++; else push++;
      pl += num(e.pl) || 0;
    }
    const dec = win + lose, r10 = v => Math.round(v * 10) / 10;
    const hit = dec ? r10(win / dec * 100) : null;
    const roi = n ? r10(pl / n * 100) : null;
    const se = n ? r10(100 / Math.sqrt(n)) : null;
    return { n, win, lose, push, pl, hit, roi, se,
      significant: !!(n >= 40 && roi !== null && Math.abs(roi) > se),
      crossZero: !!(roi !== null && se !== null && Math.abs(roi) < se) };
  }
  function dirLedgerSummaryHTML() {
    const led = state.ledger, items = object(led && led.items), s = led && object(led.summary);
    if (!s || !num(s.total)) return '<p data-basket-dir-summary>方向账本尚未生成；当前无赛前冻结方向可展示，不用 0 代替未知。</p>';
    const allEntries = Object.values(items).map(object);
    // ★按当前日期筛选复算（无筛选=全部，直接用服务端权威 summary）
    const entries = state.day ? allEntries.filter(e => text(e.day) === state.day) : allEntries;
    let settledN, pendingN, totalN, preN, a, scoped;
    if (state.day) {
      const agg = ledgerAgg(entries);
      settledN = agg.n; totalN = entries.length; pendingN = totalN - agg.n;
      preN = entries.filter(e => e.pre === true).length;
      a = agg; scoped = true;
    } else {
      settledN = num(s.settled) || 0; pendingN = num(s.pending) || 0;
      totalN = num(s.total) || 0; preN = num(s.pre) || 0;
      a = object(s.all); scoped = false;
    }
    const cards = [
      '<div class="bh-dir-card"><div class="rl">冻结方向' + (scoped ? ' · 📅 ' + esc(state.day) : '') + '</div><div class="rr">' + totalN + ' 条 / ' +
        preN + ' 赛前</div></div>',
      '<div class="bh-dir-card"><div class="rl">已结算 / 待结算</div><div class="rr">' + settledN + ' / ' + pendingN + '</div></div>',
      '<div class="bh-dir-card"><div class="rl">方向命中率</div><div class="rr">' +
        (num(a.hit) !== null ? a.hit + '%（' + (num(a.win) || 0) + '/' + ((num(a.win) || 0) + (num(a.lose) || 0)) + '）' : '待结算') + '</div></div>',
      '<div class="bh-dir-card"><div class="rl">ROI / SE</div><div class="rr">' +
        (num(a.roi) !== null ? (a.roi > 0 ? '+' : '') + a.roi + '% / ±' + (num(a.se) !== null ? a.se : '—') + 'pt' : '待结算') + '</div></div>',
    ].join('');
    const note = settledN === 0 ?
      '当前筛选下全部待结算：无官方篮球赛果接口，方向只做赛前冻结；赛果到位后由账本回填，不会有事后造预测。' :
      (a.significant ? '样本显著。' : a.crossZero ? '|ROI|<SE 跨0，与零无差异。' : '样本偏小，不作结论。') +
      ' 命中率=方向命中（不含走水）；ROI 按冻结赔率逐注累计。' +
      (scoped ? ' <b style="color:#93c5fd">📅 已按 ' + esc(state.day) + ' 筛选：以上为当日实时计算。</b>' : ' 当前显示全部日期汇总。');
    return '<div class="bh-dir-cards" data-basket-dir-summary>' + cards + '</div>' +
      quickDayBar(allEntries.map(e => text(e.day))) +
      '<p class="bh-muted">' + esc(note) + '</p>' +
      '<p class="bh-muted">账本更新 ' + moment(new Date((num(s.updatedAt) || 0) * 1000).toISOString()) +
      ' · 规则 ' + esc(s.ruleV || '—') + ' · ' + esc(s.srcUsed || '') + '</p>';
  }
  /* ★ 2026-11-20 快捷日期筛选条：一键切日，不用再从 18 号滑到 20 号。
     全局共享 state.day（主列表/账本/过热三处联动）；点选后 delegated listener 重渲染。 */
  function quickDayBar(daysSrc) {
    const days = Array.from(new Set((daysSrc || []).filter(Boolean))).sort().reverse();
    const cur = state.day || '';
    const btn = (v, label) => '<button type="button" data-bh-quickday="' + esc(v) + '" style="cursor:pointer;margin:0 4px 4px 0;padding:3px 11px;border-radius:11px;font-size:11.5px;border:1px solid ' +
      (v === cur ? '#2563eb;background:rgba(37,99,235,.20);color:#93c5fd;font-weight:700' : 'var(--line,#334155);background:transparent;color:var(--mut,#8b98a9)') +
      '">' + esc(label) + '</button>';
    return '<div data-basket-daybar style="margin:6px 0 2px;display:flex;flex-wrap:wrap;align-items:center">' +
      '<span style="font-size:11px;color:var(--mut,#8b98a9);margin-right:4px">📅 日期</span>' +
      btn('', '全部') + days.map(d => btn(d, d.slice(5))).join('') + '</div>';
  }
  function dirLedgerTableHTML() {
    const led = state.ledger, items = object(led && led.items);
    const keys = Object.keys(items).filter(k => {
      const e = object(items[k]);
      return !state.day || text(e.day) === state.day;
    }).sort((a, b) => {
      const x = object(items[a]), y = object(items[b]);
      const kx = num(x.kickTs) || 0, ky = num(y.kickTs) || 0;
      // ★2026-11-20 默认最新日期优先（不用从最早一天滑下来）；选定某日后按当日时间正序
      return (state.day ? kx - ky : ky - kx) || a.localeCompare(b);
    });
    if (!keys.length) return '<p class="bh-muted">当前筛选下无冻结方向条目。</p>';
    const rows = keys.map(k => {
      const e = object(items[k]), settled = e.result !== null && e.result !== undefined;
      const res = settled ? ({ win: '中', lose: '未中', push: '走水' }[e.result] || e.result) : '待结算';
      return '<tr data-basket-dir-row><td>' + esc(e.day) + ' ' + esc(e.kickoff || '') + '</td><td>' +
        esc(e.home) + ' vs ' + esc(e.away) + '</td><td>' + esc(MARKETS[e.market] || e.market) + '</td><td>' +
        '<b>' + esc(e.pick) + '</b><br><small>' + esc(e.recDirText || '') + '</small></td><td>' +
        (settled && text(e.finalScore) ? '<b>' + esc(e.finalScore) + '</b>' : '—') +
        '</td><td>' +
        (settled ? res + (num(e.pl) !== null ? '（' + (e.pl > 0 ? '+' : '') + fmt(e.pl, 2) + '）' : '') : res) +
        '</td><td>' + esc(e.ruleV || '—') + '</td></tr>';
    }).join('');
    return quickDayBar(Object.values(items).map(e => text(object(e).day))) +
      '<div class="bh-scroll" tabindex="0" aria-label="篮球方向账本横向滚动表"><table><thead><tr>' +
      '<th>日期 / 开赛</th><th>对阵</th><th>玩法</th><th>冻结方向（观察）</th><th>最终比分</th><th>结算</th><th>规则</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  /* ★★★★★ v13 洋哥三盘资金规则（2026-12-03，覆盖v12静态阈值）：独赢盘 + 三盘资金揣摩
     方向优先级：北单sfgg强队水位<1.80→极端热区规避观察(两侧皆负)；365强队临场drift<-2pt(赔率反升·洋哥巴萨信号)→站对面；
     否则 p365close≥59→大热必死站对面、<59→低热安全侧跟强队。命中/ROI按独赢(mnlMain)，规避场不进分母。
     ★标定：113场D盘逐帧(_basket_tray_heat_model.cjs) 全+40.6%/训+39.5%/留+43%/z2.56(首次过1.96)/13天10天正/主锚4中1规避0错。
     盘口仍走独赢(路线对决P=96.9%胜让分)；档位仅展示优先级不决定方向。观察档、不构成投注建议。
     ★纠错：v7"+90.5%"、v8"让分主口径"、v9~v10、v11精选档位规则、v12纯静态阈值(焊死)均历史留痕。*/
  /* ★★ v28 复盘池（2026-12-11，纯展示层，仿足球「精选三盘合流强推·复盘池」）：
     只读 state.tiers（basket_tiers.json 权威），按 S/A 证据等级 + 强推 / 精选 / 优选 档位分组出
     「统计卡 + 逐场明细表」。命中/ROI 一律取权威 summary（triGradeStat/tierStat），不重算、不落盘；
     ★v42(12-17) 消歧义：证据等级(S/A/N)与主表档位(强推/精选/优选)是两套独立口径，
     旧「S级精选」「A级优选」与主表「精选/优选」撞词，造成"这场是精选级别"的误读 → 改「S级证据档」「A级证据档」。
     方向/阈值/账本/结算/ROI分母/S级判定条件一个字节不动。命中率约50%是站对面高赔率结构，卡上明示看 ROI 不看命中率。 */
  /* ★v42 信号切片复盘（2026-12-17，纯展示层 · 观察档）
     目的：把"命中率"按赔率结构拆开。大热高赔组(均赔>3)与低热低赔组(均赔<2)混算出的
     总命中率天然偏低，看板盈亏口径是 ROI/均赔，不是命中率。洋哥资料中已实证的信号面
     (巴萨信号 drift365 / 竞彩较365超买幅度 / 热度59)在此显性化，供复盘筛选，不产生新方向。
     只读 state.tiers.items 的赛前冻结字段 + 权威 mnlWin；不改方向/阈值/S级判定/账本/
     结算/ROI分母/锁档/历史回放；切片不并入主账业绩、不构成投注建议。*/
  function signalSliceHTML() {
    const t = state.tiers;
    if (!t || !Array.isArray(t.items) || !t.items.length) return '';
    const all = t.items;
    const settled = x => x && (x.mnlWin === 'hit' || x.mnlWin === 'miss');
    const drift = x => num(x.ygDrift365);
    const dev = x => { const g = num(x.ygDevGiver); return g !== null ? g : num(x.ygDevJc365); };
    const heat = x => num(x.heatPct);
    const groups = [
      { k: '全量基线', tip: '权威 mnlMain 口径', col: '#94a3b8', f: () => true },
      { k: '让方过热≥4pt', tip: 'ygDevGiver≥4 · 竞彩超买让方（S 门槛之一）', col: '#f59e0b', f: x => dev(x) !== null && dev(x) >= 4 },
      { k: '让方过热≥6pt', tip: 'ygDevGiver≥6', col: '#fb923c', f: x => dev(x) !== null && dev(x) >= 6 },
      { k: '让方大热≥65%', tip: 'ygPGiver≥65 · 大热让方（A+ 门槛之一）', col: '#2563eb', f: x => num(x.ygPGiver) !== null && num(x.ygPGiver) >= 65 },
      { k: 'S级', tip: 'triGrade=S', col: '#e11d48', f: x => text(x.triGrade) === 'S' },
      { k: 'A+级', tip: 'triGrade=A+', col: '#0ea5e9', f: x => text(x.triGrade) === 'A+' },
      { k: '大热≥59', tip: 'heatPct≥59 · 大热必死', col: '#a855f7', f: x => heat(x) !== null && heat(x) >= 59 },
      { k: '低热<59', tip: 'heatPct<59 · 低热安全侧', col: '#38bdf8', f: x => heat(x) !== null && heat(x) < 59 }
    ];
    const stat = arr => {
      let n = 0, hit = 0, os = 0, oc = 0;
      for (const x of arr) if (settled(x)) {
        n++; if (x.mnlWin === 'hit') hit++;
        const q = object(object(x.odds).jcMnl);
        const o = odd(q[x.pickSide]);
        if (o !== null) { os += o; oc++; }
      }
      return { n: n, hit: hit, rate: n ? (100 * hit / n).toFixed(1) : '—',
               avg: oc ? (os / oc).toFixed(2) : '—', all: arr.length };
    };
    const base = stat(all);
    const cards = groups.map(g => {
      const st = stat(all.filter(g.f));
      return '<div class="sl-card" data-sl-k="' + esc(g.k) + '" data-sl-n="' + st.n +
        '" data-sl-hit="' + st.hit + '" data-sl-rate="' + st.rate + '" data-sl-avg="' + st.avg + '">' +
        '<div class="sl-k" style="color:' + g.col + '">' + esc(g.k) + '</div>' +
        '<div class="sl-n">' + st.hit + '/' + st.n + ' <small>=' + st.rate + '%</small></div>' +
        '<div class="sl-m">均赔 ' + st.avg + ' · 共 ' + st.all + ' 场</div>' +
        '<div class="sl-t">' + esc(g.tip) + '</div></div>';
    }).join('');
    const mm = object(object(t.summary).mnlMain);
    const cmp = '<p class="note" style="margin:8px 0;border-left:3px solid #38bdf8;padding-left:8px">' +
      '<b>命中率≠盈亏，混算口径才是"看着差"的根源</b>：全量 ' + esc(mm.n == null ? '—' : mm.n) +
      ' 场命中 ' + esc(mm.rate == null ? '—' : mm.rate) + '% · 均赔 ' + base.avg +
      ' · ROI' + (num(mm.roi) !== null && mm.roi > 0 ? '+' : '') + esc(mm.roi == null ? '—' : mm.roi) +
      '% · z=' + esc(mm.z == null ? '—' : mm.z) + '（权威 mnlMain）。' +
      '抛硬币 50% 命中但均赔≈2.00 → ROI≈0；本站站的是热门注码对面，命中率低是高赔结构的对价，不是失准。' +
      '把"大热≥59"（高均赔）与"低热<59"（低均赔）分开看，命中率差异本就由赔率决定。</p>';
    return '<details class="bh-reference" id="basketSignalSlice" open style="margin:10px 0;padding:10px 12px;border:1px solid rgba(56,189,248,.4);border-radius:10px;background:rgba(56,189,248,.05)">' +
      '<summary style="font-weight:800;color:#7dd3fc">★v42 信号切片复盘（只读 · 按赔率结构拆命中率 · 观察档）</summary>' +
      '<p class="note" style="margin:8px 0">划分只用赛前冻结字段与方向/阈值同源信号（ygDevGiver/ygPGiver 让方过热 · heatPct · pickSide·hot · triGrade），' +
      '<b>不新增方向、不改阈值、不改 S 级判定、不进账本、不改结算与 ROI 分母、不并入主账业绩</b>。' +
      '命中率按权威 mnlWin 统计（不含走水/待结算）；均赔取赛前冻结竞彩 mnl 赔率均值，仅供结构对照，不累计盈亏。</p>' +
      cmp + '<div class="sl-cards">' + cards + '</div></details>';
  }
  function replayPoolHTML() {
    const t = state.tiers;
    if (!t || !Array.isArray(t.items) || !t.items.length) return '';
    const s = t.summary || {};
    const all = t.items;
    // ★v47 新增「过热方 / 最终赛果比分」两栏：只读权威产物，不新造方向、不改任何判定
    const ovById = {};
    for (const r of list(object(state.overheat).items)) ovById[text(r.id)] = r;
    // ★v48 结果拆两栏：受让方方向结果取独立权威文件 basket_recv_view.json（v40 D盘归一受让方+权威赛果），
    //   只读 hit / settled / recv / L，不重算、不改方向/阈值/账本/结算/ROI分母；缺记录就如实留空，不拿别的口径冒充。
    const recvById = {};
    for (const r of list(object(state.recvView).rows)) recvById[text(r.id)] = r;
    // ★v50：按用户要求撤掉「精选 / 优选 / 强推」档位规则，只保留 S / A+ / A- 分级。
    //   triGrade 直接取权威产物（S / A+ / A- / N）；若旧数据仍为 'A' 则按原展示口径拆 A+/A- 作兼容兜底，仅展示不重算。
    const gradeOf = x => {
      const g = text(x.triGrade);
      if (g === 'A') return (x.ygSignal === 'barca' && /受让方/.test(String(x.linePickKind || ''))) ? 'A+' : 'A-';
      if (g === 'S' || g === 'A+' || g === 'A-' || g === 'N') return g;
      return 'N';
    };
    const tgs = object(s.triGradeStat);
    // 分组（按已结算口径：mnlWin==='hit'|'miss'；未结算单列为待结算，不进命中率分母）
    const settled = x => x && (x.mnlWin === 'hit' || x.mnlWin === 'miss');
    const grp = { S: [], 'A+': [], 'A-': [], N: [] };
    for (const x of all) grp[gradeOf(x)].push(x);
    // ★v51：按用户要求，比赛按开赛时间顺序排列（与主视图一致：开赛时间倒序、最新在前；缺 kickTs 回退 day，再按 id）
    const tsOf = x => { const k = num(x.kickTs); if (k !== null && k > 0) return k;
      const d = Date.parse(String(x.day || '') + 'T00:00:00+08:00'); return Number.isFinite(d) ? d / 1000 : 0; };
    for (const k of Object.keys(grp)) {
      grp[k].sort((a, b) => tsOf(b) - tsOf(a) || text(b.day).localeCompare(text(a.day)) || text(a.id).localeCompare(text(b.id)));
    }
    const stat = arr => { let n = 0, hit = 0; for (const x of arr) if (settled(x)) { n++; if (x.mnlWin === 'hit') hit++; }
      return { all: arr.length, n: n, hit: hit, rate: n ? (100 * hit / n).toFixed(1) : '—' }; };
    const stats = {};
    for (const k of Object.keys(grp)) stats[k] = stat(grp[k]);
    const roiOf = o => (o && o.n ? ('ROI' + (o.roi > 0 ? '+' : '') + o.roi + '% · z' + o.z + ' · 均赔' + o.avgOdds) : '无已结算样本');
    const card = (label, st, roi, col) => '<div class="rp-card"><div class="rp-n" style="color:' + col + '">' + st.hit + '/' + st.n +
      '</div><div class="rp-l">' + label + '命中</div><div class="rp-r">' + st.rate + '% · ' + st.all + '场 · ' + roi + '</div></div>';
    const cards = '<div class="rp-cards">' +
      card('S级', stats.S, roiOf(tgs.S && tgs.S.mnl), '#f59e0b') +
      card('A+级', stats['A+'], roiOf(tgs['A+'] && tgs['A+'].mnl), '#2563eb') +
      card('A-级', stats['A-'], roiOf(tgs['A-'] && tgs['A-'].mnl), '#0ea5e9') +
      card('未达级(N)', stats.N, '只读回看·不计分级业绩', '#64748b') +
      '</div>';
    // 明细行：分级 / 日期·开赛 / tid / 对阵 / 过热方 / 联赛 / 冻结方向 / 强度共振 / 让分线 / 结算源 / 赛果比分 / 独赢结果 / 受让方方向结果
    const kicker = x => { const ms = num(x.kickTs);
      return ms !== null && Number.isFinite(new Date(ms * 1000).getTime())
        ? (() => { const hm = new Date(ms * 1000 + 8 * 3600 * 1000).toISOString().slice(11, 16); return hm === '00:00' ? '源未给时刻' : hm; })()
        : '—'; };
    const srcShort = x => String(x.mnlResultSrc || x.settleNote || '').slice(0, 10) || '—';
    const resBadge = x => x.mnlWin === 'hit' ? '<span style="color:#4ade80;font-weight:800">中</span>'
      : x.mnlWin === 'miss' ? '<span style="color:#f87171;font-weight:800">错</span>'
      : '<span style="color:#94a3b8">待结算</span>';
    const mnlResCell = x => '<td data-rp-mnl="' + esc(x.mnlWin || '') + '">' + resBadge(x) + '</td>';
    const recvResCell = x => {
      const r = object(recvById[text(x.id)]);
      const recv = r.recv === 'home' || r.recv === 'away' ? r.recv : '';
      const L = num(r.L);
      const sideName = recv === 'home' ? text(x.home) : recv === 'away' ? text(x.away) : '';
      let mark, col, attr;
      if (r.settled === true && (r.hit === true || r.hit === false)) {
        mark = r.hit ? '受让✓' : '受让✗';
        col = r.hit ? '#4ade80' : '#f87171';
        attr = r.hit ? 'hit' : 'miss';
      } else if (recv) { mark = '待结算'; col = '#94a3b8'; attr = 'pending'; }
      else { mark = '—'; col = '#94a3b8'; attr = 'none'; }
      const tip = recv
        ? 'D盘归一让分线判受让方（basket_recv_view.json）+权威赛果；仅只读展示，不进方向/账本/ROI分母'
        : '无受让方权威记录（该文件仅覆盖有D盘归一让分线的场次），不以让分方向或其它口径冒充';
      return '<td data-rp-recv="' + attr + '" data-rp-recv-side="' + esc(recv) + '" data-rp-recv-line="' + esc(L === null ? '' : L) + '">' +
        '<span style="color:' + col + ';font-weight:800" title="' + tip + '">' + mark + '</span>' +
        (recv ? '<br><small>受让方 ' + (recv === 'home' ? '主' : '客') + (sideName ? ' ' + esc(sideName) : '') +
          (L === null ? '' : ' · ' + esc(L)) + '</small>' : '<br><small style="color:#64748b">无受让方记录</small>') +
        (x.linePickKind ? '<br><small style="color:#64748b">' + esc(String(x.linePickKind)) + '</small>' : '') + '</td>';
    };
    const hotCell = x => '<td data-rp-hot="' + esc(x.hotName || '') + '"><b>' + esc(x.hotName || '未判') + '</b>' +
      (x.hot === 'home' || x.hot === 'away' ? '<br><small>' + (x.hot === 'home' ? '主' : '客') + '</small>' : '') + '</td>';
    const scoreCell = x => {
      const o = object(ovById[text(x.id)]);
      const sc = text(x.mnlScore) || text(o.resultScore);
      const res = text(x.mnlResult) || text(o.result);
      const winner = res === 'home' ? text(x.home) : res === 'away' ? text(x.away) : '';
      return '<td data-rp-score="' + esc(sc) + '" data-rp-winner="' + esc(winner) + '">' +
        (sc ? '<b class="bh-price">' + esc(sc) + '</b>' : '—') +
        (winner ? '<br><small>胜 ' + esc(winner) + '</small>' : '') + '</td>';
    };
    const gradeColor = { S: '#f59e0b', 'A+': '#2563eb', 'A-': '#0ea5e9', N: '#64748b' };
    const rowsOf = arr => arr.map(x => {
      const g = gradeOf(x);
      return '<tr data-rp-row="' + esc(x.id) + '" data-rp-win="' + esc(x.mnlWin || '') + '" data-rp-grade="' + esc(g) + '">' +
        '<td><span data-rp-grade-badge="' + esc(g) + '" style="display:inline-block;padding:1px 8px;border-radius:10px;color:#fff;font-weight:800;background:' + (gradeColor[g] || '#64748b') + '">' + esc(g) + '</span></td>' +
        '<td>' + esc(x.day) + '<br><small style="color:#38bdf8">' + esc(kicker(x)) + '</small></td>' +
        '<td>' + esc(x.id) + '</td>' +
        '<td>' + esc(x.home) + ' vs ' + esc(x.away) + '</td>' +
        hotCell(x) +
        '<td><small>' + esc(x.league || '—') + '</small></td>' +
        '<td><small>' + esc(String(x.direction || '').slice(0, 34)) + '</small></td>' +
        '<td>' + esc(x.blendP == null ? '—' : x.blendP + '%') + '<br><small>' + esc(x.nSrc) + '源·共振' + esc(x.agree) + '</small></td>' +
        '<td>' + (x.line !== null && x.line !== undefined ? '让 ' + esc(x.line) : '—') + '</td>' +
        '<td><small>' + esc(srcShort(x)) + '</small></td>' +
        scoreCell(x) +
        mnlResCell(x) + recvResCell(x) + '</tr>';
    }).join('');
    const tbl = (title, color, arr, key) => {
      const st = stats[key] || { n: 0, hit: 0, rate: '—', all: arr.length };
      return '<h4 style="margin:14px 0 6px;color:' + color + '">' + title + ' <small style="color:#94a3b8;font-weight:400">（已结算 ' + st.n + ' · 命中 ' + st.hit + '/' + st.n + '=' + st.rate + '% · 全部 ' + st.all + ' 场 · 按开赛时间倒序）</small></h4>' +
        '<div class="bh-scroll" tabindex="0"><table class="rp-tbl"><thead><tr>' +
        '<th>分级</th><th>日期/开赛</th><th>tid</th><th>对阵</th><th>过热方</th><th>联赛</th><th>冻结方向(v53受让方)</th><th>强度/共振</th><th>让分线</th><th>结算源</th><th>最终赛果比分 <small style="font-weight:400">主-客</small></th><th>独赢结果</th><th>受让方方向结果</th>' +
        '</tr></thead><tbody>' + (rowsOf(arr) || '<tr><td colspan="13">无场次</td></tr>') + '</tbody></table></div>';
    };
    const mm = s.mnlMain || {};
    return '<details class="bh-reference" id="basketReplayPool" data-replay-version="v53" data-replay-readonly="1" data-rp-s="' + stats.S.hit + '/' + stats.S.n +
      '" data-rp-ap="' + stats['A+'].hit + '/' + stats['A+'].n + '" data-rp-am="' + stats['A-'].hit + '/' + stats['A-'].n +
      '" data-rp-n="' + stats.N.hit + '/' + stats.N.n +
      '" data-rp-a="' + (stats['A+'].hit + stats['A-'].hit) + '/' + (stats['A+'].n + stats['A-'].n) + '"' +
      ' style="margin:10px 0;padding:10px 12px;border:1px solid rgba(245,158,11,.4);border-radius:10px;background:rgba(245,158,11,.05)">' +
      '<summary style="font-weight:800;color:#fbbf24">★ 历史分级复盘池（只读回看 · v53 受让方双信号 S/A+/A- · 非推荐）</summary>' +
      '<p class="note" style="margin:8px 0;border-left:3px solid #86efac;padding-left:8px">' +
      '<b style="color:#86efac">★v53 按用户口径「先贴标签、再用标签+D盘三盘数据反推门槛」重定 S / A+ 门槛（v50 已撤掉精选/优选/强推档位）</b>（未达级单列为 A- / N）。' +
      '这里只把权威产物里<b>赛前已冻结、赛后已结算</b>的分级与结果原样列出，供逐场回看与核对，' +
      '<b>不输出最终推荐方向、不输出跟强队 / 站对面的新判断</b>；区内命中率 / ROI / 均赔为<b>历史复盘的权威统计</b>，' +
      '不是本板业绩、不构成投注建议；切片里的「站对面 / 跟强队」是历史分组标签，不是新方向输出。<br>' +
      '<b style="color:#7dd3fc">分级口径（★v53 用户定稿·受让方双信号）</b>：以「让方(让分线让分方)」过热度定级——标签先定：受让方独赢+受让分双中=S、受让方独赢不中+受让分命中=A+；再用标签反推门槛：S = 让方极度过热（竞彩较365超买让方 devGiver≥4pt 且 365让方独赢概率 pGiver≤56% 且 让方概率未升温 driftGiver≤0）；A+ = 让方大热赢球输盘（pGiver≥65% 且 盘口|L|≥5.5 且 北单让方水位<1.90，只在让分盘出受让方口径）；' +
      'A- = 次过热/走冷观察（不进命中/ROI 分母）；N = 未达级（仅观察）。实证 188 场（S标签76/A+33/不中79，整体受让命中58%）：S 门槛 24 场 → 真S 71%（训练62%/留出82%）、受让命中 83%；A+ 门槛 18 场 → 真A+ 44%、受让命中 61%（单看 pGiver≥65&|L|≥5.5 只有 29%，北单低水是关键拼图）。分级取权威字段，不在前端重算。<br>' +
      '<b style="color:#86efac">★v47 起新增「过热方」与「最终赛果比分」两栏</b>：过热方取赛前冻结 hotName，比分取 tiers.mnlScore 优先、退 overheat.resultScore（顺序 主-客，附胜方队名）；未结算场比分留「—」，不用 0 冒充。' +
      '<b style="color:#86efac">★v48 起把「结果」拆成「独赢结果」与「受让方方向结果」两栏</b>：独赢结果取 tiers.mnlWin 权威结算（中 / 错 / 待结算）；' +
      '受让方方向结果取独立权威文件 basket_recv_view.json 的 D 盘归一受让方（recv）与权威赛果命中（hit / settled），显示「受让✓ / 受让✗ / 待结算」并附受让方主客、归一让分线；' +
      '该文件只覆盖有 D 盘归一让分线的场次，未覆盖场如实显示「—·无受让方记录」，<b>不拿让分方向、镜像或其它口径冒充</b>。两栏彼此独立、互不等价，可逐场对照。</p>' +
      '<p class="note" style="margin:8px 0;border-left:3px solid #f59e0b;padding-left:8px">严格口径：方向赛前冻结 + 权威赛果结算（CVM basket_result.json + basket_dir_ledger.json，ESPN/球探已核验）。' +
      '<b>只作复盘池，不并入主账业绩、不据此放量</b>。命中率约 ' + esc(mm.rate || '50') + '% 是「站对面高赔率结构」，<b style="color:#fca5a5">看 ROI / 均赔，不看命中率</b>；' +
      '未结算场单列不进命中率分母。★v53 起 S 级方向=受让方独赢+让分双信号、A+ 级只在让分盘出受让方（定义即「受让方独赢不中」，故 A+ 不进独赢命中/ROI 分母），未达级(A-/N)不进任何分母；分级不受旧 blendP 覆盖门槛限制（否则会丢掉 14 场真正 S 级，含 devGiver 16.5 的 2043173）；足球侧一切红线零改动。</p>' +
      signalSliceHTML() +
      cards +
      tbl('S级', '#f59e0b', grp.S, 'S') +
      tbl('A+级', '#2563eb', grp['A+'], 'A+') +
      tbl('A-级', '#0ea5e9', grp['A-'], 'A-') +
      tbl('未达级(N)', '#64748b', grp.N, 'N') +
      '</details>';
  }
  /* ★v44 热度分析专用视图（2026-12-17 用户要求：只弄热度分析，判断过热方，找出问题盘）。
     强推 / 跟强队 / 站对面 / 精选优选分级 / 方向账本 / 命中率 / ROI 全部不再展示。
     只读现有权威产物，纯前端计算：不写方向字段、不改任何阈值、不碰足球侧一个字节。 */
  /* ★v45 判据分层 + 阈值重标定（2026-12-17，用户以 12-15 08:00 魔术vs76人「精选样板」追问热度阈值是否要调）。
     验证口径：basket_tiers.json 205 场（已结算 173）+ basket_overheat.json 权威赛果；被解释变量=过热方是否输球。
     全量 / 训练156(12-15前) / 留出17(12-15及后) / 按日整簇bootstrap4000。
     ① 热度绝对值分级(极热≥70/偏热59~70)对「过热方是否输」几乎无预测力：极热≥70 Δ=-0.4pt z=-0.03，
        反而常态<59 Δ=+16.9pt z=1.04 → 59/70 只作背景描述，不当风险阈值。
     ② drift 阈值 -2→-2.5：网格单调 48.5→49.2→51.1→53.8→54.5%，Δ+10.0→+12.8pt，CI下限=基线。
     ③ 竞彩较365超买≥3 无效(+0.8pt, 训练-1.6pt)→降辅助；≥8 才升核心(+17.3pt, n=12 样本小待新完场)。
     ④ 北单水位<2.00 反向(-10.1pt, 训练-14.7pt)→改为「规避带」背景标记，不计风险分。
     ⑤ 降盘升水诱盘(+15.4pt) 与 常态<59(+16.9pt) 为核心判据 / 强化条件。
     ★重点问题盘 = core≥1 且(常态<59 或 dev≥3) 或 dev≥8：全量30场 Δ+15.6pt z0.86，bootstrap CI[44.0,68.8]
       下限高于基线+3.0pt；训练+15.0 / 留出+19.0 同向；对比 v44「≥2条异常」Δ仅+4.3pt。
     ★如实披露：z=0.86<1.96 未达显著、留出 n=5、bootstrap 不跨基线但不构成投注建议；
       方向/阈值以外的引擎、账本、结算、赛果、足球侧一个字节不动。 */
  /* ★v46 口径纠错（2026-12-17）：用户以 2043476（12-15 08:00 魔术vs76人）质疑「这是精选，你竟然是常态？不是极度过热？」。
     查权威产物：该场 ygSignal=bdAvoid、heatGate=「北单极热规避(水位<1.80·两侧皆负区·不下注)」、
     direction=「北单极热·规避观察」、shareAway=61.5%、两端合流、竞彩升温、竞彩较365超买+6.68pt、
     fundConfirm/resonant/heatScore=2、overheatFade「过热反向·站主」——引擎本来就把这一场标成极端热区。
     v44/v45 错在把「热度」窄化成 365 独赢去水概率单口径（53.9%<59 → 常态），漏掉资金/受注过热维度。
     实证（205场/已结算173/训练156/留出17/按日bootstrap4000）：365概率≥70 对「过热方是否输」Δ+0.2pt 无信号；
     改用 5 类可核实资金/受注信号计分，该场 5/5 全中，判「极度过热」。
     极度过热档 34 场过热方输率 23.5%（Δ-17.5pt、CI[11.4,36.1]、训练-21.7/留出+25.6）：
     即极端热区里过热方反而更稳，正合洋哥「两侧皆负区·真强队与诱盘混淆·规避不下注」，
     因此「极度过热」是热度档，不是站对面方向；找出问题盘仍只认 v45 已验证的重点问题盘判据（本板不改其阈值）。 */
  const HEAT_PROBLEM_LABEL = {
    drift: '365临场反升', bookTrend: '降盘升水诱盘', dev8: '竞彩强超买',
    jcOver: '竞彩侧超买(辅助)', bdFund: '北单资金偏差(辅助)', bdLow: '北单极热规避带'
  };
  /* v46 资金/受注热信号 5 类（全部来自 basket_tiers / basket_overheat 权威逐场字段，可核实） */
  const HEAT_SIGNAL_LABEL = {
    bdAvoid: '北单规避带', share60: '北单资金份额≥60%', converge: '两端合流',
    jcUp: '竞彩升温', dev3: '竞彩超买≥3pt'
  };
  function heatSignalCodes(r) {
    const s = [];
    if (r.ygSignal === 'bdAvoid' || (r.bdWater !== null && r.bdWater < 2.00)) s.push('bdAvoid');
    if (r.shareMax !== null && r.shareMax >= 60) s.push('share60');
    if (/两端合流/.test(r.resonance)) s.push('converge');
    if (/升温/.test(r.jcFlow) || (r.jcDrift !== null && r.jcDrift > 0)) s.push('jcUp');
    if (r.dev !== null && r.dev >= 3) s.push('dev3');
    return s;
  }
  function heatAnalysisRows() {
    const tiers = state.tiers, ov = state.overheat;
    if (!tiers || !Array.isArray(tiers.items)) return [];
    const ovById = {};
    for (const r of list(object(ov).items)) ovById[text(r.id)] = r;
    return tiers.items.map(raw => {
      const x = object(raw), ox = object(ovById[text(x.id)]), m = object(ox.metrics);
      const side = (x.hot === 'home' || x.hot === 'away') ? x.hot
        : ((m.hot1 === 'home' || m.hot1 === 'away') ? m.hot1 : null);
      const sideName = side === 'home' ? text(x.home) : side === 'away' ? text(x.away) : '';
      const p365 = num(x.ygP365Close), pTier = num(x.heatPct), pJc = num(m.hotPct);
      // 主热度口径 = 365 临盘强方去水概率；缺 365 逐帧退分档热度，再退竞彩隐含
      const p = p365 !== null ? p365 : (pTier !== null ? pTier : pJc);
      const src = p365 !== null ? '365独赢临盘' : (pTier !== null ? (text(x.heatSrc) || '分档热度') : '竞彩独赢隐含');
      const drift = num(x.ygDrift365), dev = num(x.ygDevJc365), bdWater = num(x.ygBdWater);
      // ★v52：让方视角过热度（S/A+ 门槛依据）
      const gdev = num(x.ygDevGiver), gpg = num(x.ygPGiver), gdrift = num(x.ygDriftGiver), gside = text(x.ygGiver);
      const tg = text(x.triGrade);
      const upDev = num(m.upDev), heatScore = num(m.heatScore);
      const trend = text(object(x.bookAudit).trend);
      // ★v46 资金/受注热维度的权威字段（用于热度分档，不改 v45 问题盘判据）
      const shareHome = num(m.shareHome), shareAway = num(m.shareAway);
      const shareMax = (shareHome === null && shareAway === null) ? null : Math.max(shareHome || 0, shareAway || 0);
      const jcDrift = num(x.jcDrift), jcFlow = text(x.jcFlowTag), resonance = text(m.resonance);
      // ★v45 三层：core(决定问题盘) / aux(辅助) / bg(反向背景，不计风险)
      const problems = [];
      const add = (code, why, t) => problems.push({ code: code, label: HEAT_PROBLEM_LABEL[code], why: why, t: t || 'aux' });
      if (drift !== null && drift <= -2.5) add('drift', '365 强方临场概率 ' + (drift > 0 ? '+' : '') + fmt(drift, 2) + 'pt（≤-2.5，v45 由 -2 收紧）：强方赔率反升，热出缺口；全量 Δ+12.8pt', 'core');
      if (/降盘升水诱盘风险/.test(trend)) add('bookTrend', '书册定性校验：' + trend + '（全量 Δ+15.4pt，最强单判据；只作解释，不作方向）', 'core');
      if (dev !== null && dev >= 8) add('dev8', '竞彩较 365 超买强队 +' + fmt(dev, 2) + 'pt（≥8，核心）：全量 Δ+17.3pt；n=12 样本小，待新完场', 'core');
      if (dev !== null && dev >= 3) add('jcOver', '竞彩强方概率较 365 高 +' + fmt(dev, 2) + 'pt（≥3）：v45 实证 +0.8pt 无单独信号，降为辅助', 'aux');
      if (upDev !== null && Math.abs(upDev) >= 20) add('bdFund', '北单热方换算偏差 ' + (upDev > 0 ? '+' : '') + fmt(upDev, 2) + 'pt（|Δ|≥20）：与竞彩隐含偏离，弱信号辅助', 'aux');
      if (bdWater !== null && bdWater < 2.00) add('bdLow', '北单强方水位 ' + fmt(bdWater, 2) + '<2.00（北单极热规避带/极端热区）：洋哥「两侧皆负区·须核战意与首发·防真强队与诱盘混淆·不下注」；v45 实证过热方反而更稳(-10.1pt)，不计风险分、不作方向', 'bg');
      const coreN = problems.filter(q => q.t === 'core').length;
      const lowHeat = p !== null && p < 59, dev3 = dev !== null && dev >= 3, dev8 = dev !== null && dev >= 8;
      // 问题盘 / 重点问题盘：定义经全量+训练/留出+按日bootstrap验证（见 HEAT_PROBLEM_LABEL 上方注释）
      const isProblem = coreN >= 1 || (lowHeat && dev3);
      const isKey = (coreN >= 1 && (lowHeat || dev3)) || dev8;
      // ★v46 资金/受注热信号计分：5 类全来自权威逐场字段；含规避带或份额≥60% 才算「核心热」
      const heatSignals = heatSignalCodes({ ygSignal: text(x.ygSignal), bdWater: bdWater, shareMax: shareMax,
        resonance: resonance, jcFlow: jcFlow, jcDrift: jcDrift, dev: dev });
      const heatCore = heatSignals.indexOf('bdAvoid') >= 0 || heatSignals.indexOf('share60') >= 0;
      // 365 概率绝对值只作背景：实证对「过热方是否输」无预测力（≥70 Δ+0.2pt）
      const flags = [];
      if (p !== null && p >= 70) flags.push('365概率 ' + fmt(p, 1) + '%≥70（无预测力·背景）');
      if (lowHeat) flags.push('365常态低热（+16.9pt·强化条件）');
      if (x.deep === true && p !== null && p >= 65) flags.push('深盘叠热');
      const gaps = [];
      if (!num(x.ygN365)) gaps.push('365逐帧缺');
      if (!num(x.ygNJc)) gaps.push('竞彩帧缺');
      if (!num(x.ygNBd)) gaps.push('北单让分缺');
      if (m.bdComparable === false && ox.bd) gaps.push('北单让分≠独赢口径');
      // ★v52 热度档改由受让方双信号口径的 triGrade 驱动（与复盘池同源，不再两套口径）：
      //   S=让方极度过热 / A+=让方大热未超买 / A-或N=未达级（常态）；无逐帧特征=数据不足
      const level = (!x.ygGiver && p === null && !heatSignals.length) ? '数据不足'
        : tg === 'S' ? '极度过热'
        : tg === 'A+' ? '偏热'
        : (p === null && !heatSignals.length) ? '数据不足' : '常态';
      return { id: text(x.id), day: text(x.day), league: text(x.league), home: text(x.home), away: text(x.away),
        kickTs: num(x.kickTs), side: side, sideName: sideName, p: p, p365: p365, pJc: pJc, src: src,
        drift: drift, dev: dev, gdev: gdev, gpg: gpg, gdrift: gdrift, gside: gside, triGrade: tg,
        bdWater: bdWater, upDev: upDev, heatScore: heatScore,
        n365: num(x.ygN365), nJc: num(x.ygNJc), nBd: num(x.ygNBd), nSrc: num(x.nSrc),
        jcFlow: jcFlow, resonance: resonance, jcDrift: jcDrift, shareMax: shareMax, trend: trend,
        heatSignals: heatSignals, heatCore: heatCore, signalN: heatSignals.length,
        problems: problems, gaps: gaps, flags: flags, level: level, score: problems.length,
        coreN: coreN, isProblem: isProblem, isKey: isKey, lowHeat: lowHeat, dev3: dev3, dev8: dev8 };
    });
  }
  function bjTime(ts) {
    const n = num(ts);
    if (n === null) return '—';
    const d = new Date((n + 8 * 3600) * 1000);
    return Number.isFinite(d.getTime()) ? d.toISOString().slice(11, 16) : '—';
  }
  function heatLevelBadge(lv) {
    const c = { '极度过热': '#b91c1c', '偏热': '#ea580c', '常态': '#16a34a', '数据不足': '#64748b' }[lv] || '#64748b';
    return '<span style="display:inline-block;padding:1px 7px;border-radius:9px;color:#fff;font-weight:800;background:' + c + '">' + esc(lv) + '</span>';
  }
  function problemBadges(ps) {
    if (!ps.length) return '<span style="color:#16a34a;font-weight:700">✓ 未见异常</span>';
    const col = t => t === 'core' ? '#dc2626' : t === 'aux' ? '#2563eb' : '#7c3aed';
    return ps.map(p => '<span data-heat-problem="' + esc(p.code) + '" data-heat-tier="' + esc(p.t) + '" title="' + esc(p.why) + '" style="display:inline-block;margin:1px 3px 1px 0;padding:1px 6px;border-radius:8px;font-weight:700;color:#fff;background:' +
      col(p.t) + '">' + esc(p.label) + '</span>').join('');
  }
  function heatAnalysisHTML() {
    const rows = heatAnalysisRows();
    if (!rows.length) return '<div class="bh-summary"><p>热度分析尚未生成：basket_tiers.json 未读到；不用 0 场代替未知，也不虚构过热方。</p></div>';
    const needle = state.keyword.trim().toLocaleLowerCase();
    let items = rows.filter(r => (!state.day || r.day === state.day) &&
      (!needle || [r.home, r.away, r.league, r.id, r.day].map(text).join(' ').toLocaleLowerCase().includes(needle)));
    if (state.onlyProblems) items = items.filter(r => r.isProblem);
    items = items.slice().sort((a, b) => (b.kickTs || 0) - (a.kickTs || 0));
    const problemsAll = items.filter(r => r.isProblem);
    const byCode = {};
    for (const r of problemsAll) for (const p of r.problems) byCode[p.code] = (byCode[p.code] || 0) + 1;
    const extreme = items.filter(r => r.level === '极度过热').length, lowCnt = items.filter(r => r.lowHeat).length;
    const clear = items.filter(r => r.sideName).length, noGap = items.filter(r => !r.gaps.length).length;
    const keyIssues = problemsAll.filter(r => r.isKey).length;
    const cards = '<div class="rp-cards">' +
      [['覆盖场次', items.length, '当前筛选'], ['过热方可判', clear, '主/客明确'], ['极度过热', extreme, 'S级门槛'], ['365常态低热', lowCnt, '<59%·强化'],
       ['问题盘', problemsAll.length, '核心或低热超买'], ['重点问题盘', keyIssues, '核心叠强化'], ['证据齐全', noGap, '三源帧无缺']]
      .map(c => '<div class="rp-card"><div class="rp-n">' + c[1] + '</div><div class="rp-l">' + c[0] + '</div><div class="rp-r">' + c[2] + '</div></div>').join('') + '</div>';
    const codeBar = '<p class="bh-muted">★v53 热度档已改由 triGrade(S/A+/A-/N) 驱动；下列 v46 五类资金热信号现仅作问题盘参考。判据分布（核心红 / 辅助蓝 / 极端热区紫）：' + (Object.keys(byCode).length ?
      Object.keys(byCode).map(k => esc(HEAT_PROBLEM_LABEL[k] || k) + ' ' + byCode[k] + ' 场').join(' · ') : '当前筛选下无') +
      '。<b style="color:#fca5a5">★v46 口径纠错</b>：用户以 2043476（12-15 魔术vs76人）质疑「样板场竟然是常态、不是极度过热」，核查属实——' +
      '权威引擎该场 365强队概率53.9%、竞彩较365超买强方+6.68pt；v53 复核：让方(主)超买 devGiver=+6.68pt≥4 且 让方概率 pGiver=53.89%≤56% 且 drift=-2.64pt≤0 → 判 S 级（极度过热）；' +
      'v44/v45 错把「热度」窄化成 365 独赢去水概率单口径（53.9%&lt;59 → 常态），漏掉资金/受注过热维度。' +
      'v46 改多源分档：北单规避带、北单资金份额≥60%、两端合流、竞彩升温、竞彩超买≥3pt 五类计分，' +
      '<b>极度过热</b>=≥3 项且含核心热（规避带或份额≥60%），偏热=≥2 项或 365概率≥59，其余常态；样板场 5/5 判极度过热。' +
      '全量 34 场极度过热、过热方输率 23.5%（Δ-17.5pt、CI[11.4,36.1]、训练-21.7/留出+25.6）——极端热区里过热方反而更稳，' +
      '正合洋哥「真强队与诱盘混淆·须核战意与首发·规避不下注」，故极度过热是热度档、<b>不是给方向或站边结论</b>。' +
      '<b style="color:#7dd3fc">★v45 问题盘判据保持不变</b>（173 场已结算 + 训练156/留出17 + 按日bootstrap4000）：' +
      '365 漂移 -2.5 / 降盘升水诱盘 / 竞彩强超买≥8 为核心，竞彩超买≥3、北单资金偏差为辅助；' +
      '重点问题盘 30 场 Δ+15.6pt、CI[43.3,68.6]、训练+15.0/留出+19.0 同向，对照 v44「≥2条异常」Δ仅+4.3pt。' +
      '<b style="color:#fca5a5">如实披露：z=0.86 未达显著、留出 n=5、极度过热档留出仅个位数样本，仍为观察档，不构成投注建议。</b></p>';
    // ★v55 问题盘清单：改为按开赛时间倒序（最新在前），与主视图/未开赛场次排序一致；同时间再按核心条数、异常条数兜底
    const issueRows = problemsAll.slice().sort((a, b) => (b.kickTs || 0) - (a.kickTs || 0) || b.coreN - a.coreN || b.score - a.score);
    const issueTable = '<div class="bh-scroll" tabindex="0"><table id="basketHeatIssueTable" style="font-size:11.5px"><thead><tr>' +
      '<th>日期/开赛</th><th>对阵（客 vs 主）</th><th>过热方</th><th>热度</th><th>异常</th><th>逐条判据（只读）</th></tr></thead><tbody>' +
      (issueRows.length ? issueRows.map(r => '<tr data-heat-issue="' + esc(r.id) + '" data-issue-score="' + r.score + '" data-issue-core="' + r.coreN + '" data-issue-key="' + (r.isKey ? '1' : '0') + '">' +
        '<td>' + esc(r.day) + ' ' + esc(bjTime(r.kickTs)) + '</td><td>' + esc(r.away) + ' vs ' + esc(r.home) + '</td>' +
        '<td><b>' + esc(r.sideName || '未判') + '</b></td>' +
        '<td class="bh-price">' + (r.p === null ? '—' : fmt(r.p, 1) + '%') + '<br>' + heatLevelBadge(r.level) + '</td>' +
        '<td>' + problemBadges(r.problems) + '<br><small>核心 ' + r.coreN + ' · 辅助/背景 ' + (r.score - r.coreN) + ' 条</small></td>' +
        '<td>' + r.problems.map(p => '· ' + esc(p.why)).join('<br>') + '</td></tr>').join('')
        : '<tr><td colspan="6">当前筛选下没有问题盘（或数据未生成），不用 0 冒充结论。</td></tr>') + '</tbody></table></div>';
    // 逐场热度明细
    const detailTable = '<div class="bh-scroll" tabindex="0"><table id="basketHeatDetailTable" style="font-size:11.5px"><thead><tr>' +
      '<th>日期/开赛</th><th>对阵（客 vs 主）</th><th>过热方</th><th>让方过热(v53门槛)</th><th>热度</th><th>365漂移pt</th><th>竞彩-365pt(强方)</th>' +
      '<th>北单水位</th><th>北单资金偏差</th><th>三源帧(365/竞彩/北单)</th><th>证据完整度</th><th>问题盘</th></tr></thead><tbody>' +
      (items.length ? items.map(r => '<tr data-heat-row="' + esc(r.id) + '" data-heat-level="' + esc(r.level) +
        '" data-heat-grade="' + esc(r.triGrade) + '" data-heat-giver="' + esc(r.gside) + '" data-heat-gdev="' + esc(r.gdev == null ? '' : r.gdev) +
        '" data-heat-signals="' + esc(r.heatSignals.join(',')) + '" data-heat-core="' + (r.heatCore ? '1' : '0') + '">' +
        '<td>' + esc(r.day) + ' ' + esc(bjTime(r.kickTs)) + '</td><td>' + esc(r.away) + ' vs ' + esc(r.home) + '</td>' +
        '<td><b>' + esc(r.sideName || '未判') + '</b></td>' +
        '<td><small>' + (r.gside ? ('让方' + (r.gside === 'home' ? '主' : '客') + '<br>超买 ' + (r.gdev === null ? '—' : (r.gdev > 0 ? '+' : '') + fmt(r.gdev, 2) + 'pt') +
          '<br>让方概率 ' + (r.gpg === null ? '—' : fmt(r.gpg, 1) + '%')) : '—') +
          '<br><b style="color:' + ({ S: '#f59e0b', 'A+': '#2563eb', 'A-': '#0ea5e9', N: '#64748b' }[r.triGrade] || '#64748b') + '">' + esc(r.triGrade || 'N') + '</b></small></td>' +
        '<td class="bh-price">' + (r.p === null ? '—' : fmt(r.p, 1) + '%') + '<br>' + heatLevelBadge(r.level) + '<br><small>' + esc(r.src) + '</small><br><small>资金热 ' + r.signalN + '/5</small></td>' +
        '<td class="bh-price">' + (r.drift === null ? '—' : (r.drift > 0 ? '+' : '') + fmt(r.drift, 2)) + '</td>' +
        '<td class="bh-price">' + (r.dev === null ? '—' : (r.dev > 0 ? '+' : '') + fmt(r.dev, 2)) + '</td>' +
        '<td class="bh-price">' + (r.bdWater === null ? '—' : fmt(r.bdWater, 2)) + '</td>' +
        '<td class="bh-price">' + (r.upDev === null ? '—' : (r.upDev > 0 ? '+' : '') + fmt(r.upDev, 2)) + '</td>' +
        '<td>' + [r.n365, r.nJc, r.nBd].map(v => v === null ? '—' : v).join(' / ') + '</td>' +
        '<td>' + (r.gaps.length ? '<small style="color:var(--mut,#8b98a9)">' + esc(r.gaps.join('、')) + '</small>' : '<span style="color:#16a34a">齐全</span>') +
          (r.resonance ? '<br><small>' + esc(r.resonance) + '</small>' : '') + '</td>' +
        '<td>' + problemBadges(r.problems) +
          (r.heatSignals.length ? '<br><small style="color:#a78bfa">资金热信号 ' + r.heatSignals.length + '/5：' + esc(r.heatSignals.map(c => HEAT_SIGNAL_LABEL[c] || c).join('、')) + '</small>' : '') +
          (r.flags.length ? '<br><small style="color:var(--mut,#8b98a9)">背景 ' + esc(r.flags.join('、')) + '</small>' : '') + '</td></tr>').join('')
        : '<tr><td colspan="12">当前筛选下 0 场；不修改足球筛选，也不会补造比赛。</td></tr>') + '</tbody></table></div>';
    return '<section id="basketHeatAnalysis" data-heat-version="v53" data-heat-total="' + items.length +
      '" data-heat-issues="' + problemsAll.length + '" data-heat-key="' + keyIssues + '" data-heat-extreme="' + extreme + '">' +
      '<h3>热度分析 · 过热方与问题盘（v53 受让方双信号门槛）</h3>' +
      '<p class="bh-missing">只回答两件事：<strong>哪一侧过热、热到什么程度</strong> 与 <strong>哪些是问题盘</strong>。' +
      '<b>★v53 受让方双信号口径（用户定稿：先贴标签，再反推门槛）</b>：S = 让方极度过热（竞彩较365超买让方 devGiver≥4pt 且 让方独赢概率 pGiver≤56% 且 driftGiver≤0）——对应「受让方独赢+受让命中」双中；' +
      'A+ = 让方大热赢球输盘（pGiver≥65% 且 盘口|L|≥5.5 且 北单让方水位<1.90，仅让分盘口径）——对应「受让方独赢不中+受让命中」；A- = 次过热/走冷观察；N = 未达级。' +
      '实证 188 场（标签 S76/A+33/不中79，整体受让命中 58%）：S 门槛 24 场 真S 71%/受让命中 83%（训练62%/留出82%），A+ 门槛 18 场 真A+ 44%/受让命中 61%；' +
      '热度绝对值越高越准被证伪（pGiver 分箱无单调），真正有效的是「竞彩对让方的超买幅度」；A+ 的关键拼图是北单让方低水（缺北单的场次判不了 A+）。' +
      '本表「热度」档直接取自级（极度过热=S / 偏热=A+ / 常态=未达级），与下方复盘池同源，不再两套口径；' +
      '问题盘判据仍沿用 v45 分层（核心：365 临场反升≤-2.5pt / 降盘升水诱盘 / 竞彩强超买≥8pt），只作背景提示。' +
      '主视图不输出方向或站边结论、不输出胜率与收益数字，不构成投注建议。日期列为北京开赛 HH:MM。</p>' +
      cards + codeBar +
      '<h4>问题盘清单（重点 ' + keyIssues + ' 场：核心叠强化 / 全部问题盘 ' + issueRows.length + ' 场 · 按开赛时间倒序）</h4>' + issueTable +
      '<h4>逐场热度明细（' + items.length + ' 场）</h4>' + detailTable + '</section>';
  }
  /* ★v54 未开赛场次「最终等级与方向」栏（用户要求：未开赛的场次把最终等级、方向单独弄一栏展示）。
     只读权威 basket_tiers.json 的赛前冻结字段：triGrade（最终等级）、pickMarket / direction / lineReceiver（最终方向）、
     ygGradeThr 与 ygDevGiver/ygPGiver/ygDriftGiver/ygAbsL/ygBdWGiver（门槛依据）、odds / line / locked / capturedAt。
     不新造方向、不改分级/阈值/账本/结算/ROI 分母；未开赛判定=kickTs>当前时间且无赛果，不把历史待结算场混进来。
     与独立日期 / 关键词筛选联动，按开赛时间倒序（与主视图一致）；主视图热度分析仍不输出方向。 */
  function preMatchHTML() {
    const t = state.tiers;
    if (!t || !Array.isArray(t.items)) return '';
    const now = Date.now() / 1000;
    const gradeColor = { S: '#f59e0b', 'A+': '#2563eb', 'A-': '#0ea5e9', N: '#64748b' };
    const gradeLabel = { S: 'S级 · 让方极度过热', 'A+': 'A+级 · 让方大热赢球输盘', 'A-': 'A-级 · 次热/走冷观察', N: 'N · 未达级' };
    const needle = state.keyword.trim().toLocaleLowerCase();
    let arr = t.items.filter(x => {
      const k = num(x.kickTs);
      return k !== null && k > now && !text(x.mnlWin) && !text(x.mnlScore) && !text(x.settleNote);
    }).filter(x => (!state.day || text(x.day) === state.day) &&
      (!needle || [x.home, x.away, x.league, x.id, x.day, x.triGrade].map(text).join(' ').toLocaleLowerCase().includes(needle)));
    arr = arr.slice().sort((a, b) => (num(b.kickTs) || 0) - (num(a.kickTs) || 0) || text(a.id).localeCompare(text(b.id)));
    const cnt = { S: 0, 'A+': 0, 'A-': 0, N: 0 };
    for (const x of arr) { const g = text(x.triGrade) || 'N'; if (Object.prototype.hasOwnProperty.call(cnt, g)) cnt[g]++; }
    const frozen = arr.filter(x => x.locked === true).length;
    const withOdds = arr.filter(x => object(object(x.odds).jcMnl).home && object(object(x.odds).jcMnl).away).length;
    const nb = (v, d, suf) => { const n = num(v); return n === null ? '—' : (n > 0 ? '+' : '') + n.toFixed(d === undefined ? 2 : d) + (suf || ''); };
    const sideOf = x => ['home', 'away'].includes(text(x.lineReceiver)) ? text(x.lineReceiver)
      : (['home', 'away'].includes(text(x.ygRecv)) ? text(x.ygRecv) : '');
    const nameOf = (x, s) => s === 'home' ? text(x.home) : s === 'away' ? text(x.away) : '';
    const gradeCell = x => {
      const g = text(x.triGrade) || 'N', c = gradeColor[g] || '#64748b';
      return '<td><span data-pm-grade-badge="' + esc(g) + '" style="display:inline-block;padding:1px 8px;border-radius:10px;color:#fff;font-weight:800;background:' + c + '">' + esc(g) + '</span>' +
        '<br><small>' + esc(gradeLabel[g] || '未达级') + '</small></td>';
    };
    const dirCell = x => {
      const g = text(x.triGrade) || 'N', m = text(x.pickMarket), side = sideOf(x), nm = nameOf(x, side);
      const full = text(x.direction);
      if (g === 'S' || g === 'A+') {
        const lead = g === 'S' ? '受让方' : '受让方受让分';
        return '<td data-pm-market="' + esc(m) + '" data-pm-side="' + esc(side) + '" title="' + esc(full) + '">' +
          '<b style="color:' + (gradeColor[g] || '#64748b') + '">' + esc(lead) + ' · ' + (side === 'home' ? '主' : '客') + ' ' + esc(nm) + '</b>' +
          '<br><small>' + esc(m || (g === 'S' ? '独赢+让分盘·受让方' : '让分盘·受让方受让分(A+仅此口径)')) + '</small></td>';
      }
      return '<td data-pm-market="" data-pm-side="" title="' + esc(full) + '"><span style="color:#94a3b8">观望（未达级 · 不出方向）</span></td>';
    };
    const thrCell = x => {
      const th = object(x.ygGradeThr);
      const lines = [
        '竞彩超买让方 ' + nb(x.ygDevGiver, 2, 'pt') + ' · 让方概率 ' + nb(x.ygPGiver, 1, '%') + ' · 让方漂移 ' + nb(x.ygDriftGiver, 2, 'pt'),
        '盘深 |L| ' + (num(x.ygAbsL) === null ? '—' : num(x.ygAbsL).toFixed(1)) + ' · 北单让方水位 ' + (num(x.ygBdWGiver) === null ? '—' : num(x.ygBdWGiver).toFixed(2)),
      ];
      return '<td><small>' + esc(lines.join(' / ')) + '<br><span style="color:#94a3b8">门槛 S dev≥' + esc(th.S_dev) + ' · p≤' + esc(th.S_pMax) +
        ' · drift≤' + esc(th.S_driftMax) + ' ｜ A+ p≥' + esc(th.A_pMin) + ' · |L|≥' + esc(th.A_lineMin) +
        ' · 北单&lt;' + esc(th.A_bdMax) + '</span></small></td>';
    };
    /* ★v55：把让分线从「报价 / 让分线」里拆成独立一栏；数值与受让方均取引擎冻结原值，
       不新造方向、不改判定、不碰阈值。独赢报价列只留竞彩 / 365 独赢价，避免同信息两处重复。 */
    const lineCell = x => {
      const L = num(x.line), side = sideOf(x), lo = object(x.lineOdds);
      const other = side === 'home' ? 'away' : side === 'away' ? 'home' : '';
      return '<td data-pm-line="' + esc(L === null ? '' : L) + '" data-pm-line-recv="' + esc(side) + '">' +
        '<b style="color:#fbbf24">' + (L === null ? '—' : esc(L > 0 ? '+' + L : L)) + '</b>' +
        '<br><small>盘深 ' + (L === null ? '—' : Math.abs(L).toFixed(1)) +
        '<br>受让方 ' + (side ? (side === 'home' ? '主' : '客') + ' ' + esc(nameOf(x, side)) : '—') +
        '<br>让方 ' + (other ? (other === 'home' ? '主' : '客') + ' ' + esc(nameOf(x, other)) : '—') +
        '<br>让分SP ' + (num(lo.home) === null ? '—' : num(lo.home).toFixed(2)) + '/' + (num(lo.away) === null ? '—' : num(lo.away).toFixed(2)) + '</small></td>';
    };
    const oddsCell = x => {
      const jc = object(object(x.odds).jcMnl), eu = object(object(x.odds).euMnl);
      return '<td><small>竞彩 ' + (num(jc.home) === null ? '—' : num(jc.home).toFixed(2)) + '/' + (num(jc.away) === null ? '—' : num(jc.away).toFixed(2)) +
        '<br>365 ' + (num(eu.home) === null ? '—' : num(eu.home).toFixed(2)) + '/' + (num(eu.away) === null ? '—' : num(eu.away).toFixed(2)) + '</small></td>';
    };
    const rows = arr.map(x => {
      const g = text(x.triGrade) || 'N';
      return '<tr data-pm-row="' + esc(x.id) + '" data-pm-grade="' + esc(g) + '" data-pm-direction="' + esc(text(x.direction)) +
        '" data-pm-market="' + esc(text(x.pickMarket)) + '" data-pm-side="' + esc(sideOf(x)) + '" data-pm-locked="' + (x.locked === true ? '1' : '0') + '">' +
        gradeCell(x) +
        '<td>' + esc(x.day) + '<br><small style="color:#38bdf8">' + esc(bjTime(x.kickTs)) + '</small></td>' +
        '<td>' + esc(x.away) + ' vs ' + esc(x.home) + '<br><small style="color:#94a3b8">' + esc(x.league || '—') + ' · ' + esc(x.id) + '</small></td>' +
        dirCell(x) +
        '<td><b>' + esc(x.hotName || '未判') + '</b><br><small>' + (x.hot === 'home' ? '主' : x.hot === 'away' ? '客' : '—') + ' · 热度 ' + nb(x.heatPct, 1, '%') + '</small></td>' +
        thrCell(x) + oddsCell(x) + lineCell(x) +
        '<td><small>' + (x.locked === true ? '<span style="color:#4ade80">已冻结</span>' : '<span style="color:#f87171">未锁</span>') +
        ' · ' + esc(String(x.capturedAt || '—').replace('T', ' ').slice(0, 16)) + '<br>三盘帧 ' +
        [x.ygN365, x.ygNJc, x.ygNBd].map(v => num(v) === null ? '—' : num(v)).join('/') + '（365/竞彩/北单）</small></td>' +
        '<td><small>' + esc(text(x.triGradeReason)) + '</small></td></tr>';
    }).join('');
    const cards = '<div class="rp-cards">' +
      [['未开赛场次', arr.length, '当前筛选'], ['S级', cnt.S, '独赢+让分双信号'], ['A+级', cnt['A+'], '仅让分盘受让分'],
       ['A-级', cnt['A-'], '观望'], ['未达级 N', cnt.N, '观望'], ['赛前已冻结', frozen, 'locked=true'], ['竞彩独赢报价', withOdds, '双边有效']]
      .map(c => '<div class="rp-card"><div class="rp-n">' + c[1] + '</div><div class="rp-l">' + c[0] + '</div><div class="rp-r">' + c[2] + '</div></div>').join('') + '</div>';
    const tbl = '<div class="bh-scroll" tabindex="0"><table id="basketPreMatchTable" class="rp-tbl" style="font-size:11.5px"><thead><tr>' +
      '<th>最终等级</th><th>日期/开赛</th><th>对阵（客 vs 主）</th><th>最终方向（赛前冻结）</th><th>过热方 / 热度</th>' +
      '<th>三盘门槛信号（v53 权威值）</th><th>独赢报价（竞彩 / 365）</th><th>让分线</th><th>冻结状态 / 三盘帧</th><th>分级理由</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="10">当前筛选下无未开赛场次；不用 0 或历史待结算场冒充。</td></tr>') + '</tbody></table></div>';
    return '<section id="basketPreMatch" data-prematch-version="v55" data-prematch-total="' + arr.length +
      '" data-prematch-s="' + cnt.S + '" data-prematch-ap="' + cnt['A+'] + '" data-prematch-am="' + cnt['A-'] + '" data-prematch-n="' + cnt.N +
      '" style="margin:10px 0;padding:10px 12px;border:1px solid rgba(56,189,248,.4);border-radius:10px;background:rgba(56,189,248,.05)">' +
      '<h3 style="color:#7dd3fc">★ 未开赛场次 · 最终等级与方向（v55 只读展示）</h3>' +
      '<p class="note" style="margin:8px 0">按用户要求把<b>尚未开赛</b>的场次单独成栏，直接展示引擎已冻结的<b>最终等级</b>与<b>最终方向</b>，' +
      '逐场给出门槛依据、独赢报价、<b>独立让分线栏</b>（含盘深 / 受让方 / 让方 / 让分SP）与冻结状态，便于赛前核对。判定「未开赛」= 开赛时刻晚于当前时间且无权威赛果；' +
      '历史「已开赛待结算」场不混入本栏，仍在下方复盘池按原口径回看。' +
      '<b>等级取 triGrade、方向取 pickMarket / direction / lineReceiver（与 ygRecv、basket_recv_view.json 的受让方已核一致）、门槛取 ygGradeThr + yg* 赛前冻结值</b>；' +
      'S = 受让方独赢+让分双信号、A+ = 仅让分盘受让分（定义即受让独赢不中，不进独赢分母）、A-/N = 观望不出方向。' +
      '本栏<b>只读权威产物、不新造方向、不改分级/阈值/账本/结算/ROI 分母</b>；主视图热度分析仍不输出方向。' +
      '与独立日期 / 关键词筛选联动，按开赛时间倒序（与主视图一致，最新在前）；日期列为北京开赛 HH:MM。不构成投注建议。</p>' +
      cards + tbl + '</section>';
  }
  /* ★v4 前瞻账本：我方方向 vs 外部过热反向 两套 ROI 逐日滚动对照 */
  function overheatWatchHTML() {
    const w = state.overheatWatch;
    if (!w) return '<details class="bh-reference" id="basketHeatWatch"><summary>过热反向·前瞻对照（观察档）· 尚未生成</summary>' +
      '<p class="bh-muted">overheat_watch.json 尚未生成；运行 _basket_overheat_watch.cjs 后显示。</p></details>';
    const s = w.summary || {};
    const pct = v => (v === null || v === undefined) ? '—' : (v > 0 ? '+' : '') + esc(v) + '%';
    const col = v => (v === null || v === undefined) ? '#94a3b8' : (v > 0 ? '#16a34a' : '#e54545');
    const ours = s.ours || {}, fade = s.fade || {}, nd = s.nonDeep || {};
    const ndO = nd.ours || {}, ndF = nd.fade || {};
    const dayRows = (s.byDay || []).map(d =>
      '<tr><td>' + esc(d.day) + '</td>' +
      '<td style="color:' + col(d.ours.roi) + '">' + pct(d.ours.roi) + ' <small>(' + esc(d.ours.hit) + '/' + esc(d.ours.n) + ')</small></td>' +
      '<td style="color:' + col(d.fade.roi) + '">' + pct(d.fade.roi) + ' <small>(' + esc(d.fade.hit) + '/' + esc(d.fade.n) + ')</small></td></tr>').join('');
    return '<details class="bh-reference" id="basketHeatWatch"><summary>过热反向·前瞻对照（我方跟强队 vs 外部过热站对面）· ' +
      esc(s.total || 0) + ' 场已结算 · 观察档非投注建议</summary>' +
      '<p class="bh-missing">两套方向按<strong>真实独赢赔率</strong>滚动结算，用后续真实场次积累证据，不靠历史尾部拍板。' +
      '★当前：我方跟强队 <strong style="color:' + col(ours.roi) + '">' + pct(ours.roi) + '</strong>（' + esc(ours.hit) + '/' + esc(ours.n) + '），' +
      '外部过热反向 <strong style="color:' + col(fade.roi) + '">' + pct(fade.roi) + '</strong>（' + esc(fade.hit) + '/' + esc(fade.n) + '）。' +
      '<strong style="color:#e11d48">注意：fade 的逐日 ROI 大幅跳动（有单日 −50%）：样本不足以定 edge，仅追踪不下结论。</strong></p>' +
      '<p class="bh-muted">剔除深盘高危区（强赔≤1.25）后：我方 <span style="color:' + col(ndO.roi) + '">' + pct(ndO.roi) + '</span>（n=' + esc(ndO.n) + '），' +
      '过热反向 <span style="color:' + col(ndF.roi) + '">' + pct(ndF.roi) + '</span>（n=' + esc(ndF.n) + '）——fade 的账面优势几乎全在深盘尾部爆冷，稳定性存疑。</p>' +
      '<div class="bh-scroll"><table style="font-size:12px"><thead><tr><th>日期</th><th>我方跟强队 ROI（命中/场）</th><th>过热反向 ROI（命中/场）</th></tr></thead><tbody>' +
      dayRows + '</tbody></table></div>' +
      '<p class="bh-muted">版本 ' + esc(w.version) + ' · 更新 ' + moment(w.updated) + '。本账本只观察、不进方向账本/ROI 引擎。</p></details>';
  }

  /* ★★ 2026-11-19 框架重构：洋哥三盘=顺序链，一盘竞彩独赢资金趋势就能给方向。
     旧版错用让分盘hdc+sfgg+要求让分线一致→大量不可比；北单缺失就跳过→丢方向。
     新版：一盘竞彩独赢(mnl)定方向(站大热门对面)，二盘365缺位标注，三盘北单共振确认。 */
  function overheatHTML() {
    const o = state.overheat;
    if (!o) return '<details class="bh-reference" id="basketHeatOverheat"><summary>三盘资金过热核对（洋哥顺序链·观察档）· 尚未生成</summary>' +
      '<p class="bh-muted">basket_overheat.json 尚未生成；不虚构判定与命中率。</p></details>';
    const s = o.summary || {};
    const allItems = o.items || [];
    // ★2026-11-25 赛前/锁死标记：开赛时刻从同链分档 JSON 取（无时刻就诚实标未锁）
    const tierBy = {};
    list(object(state.tiers).items).forEach(t => { if (t && text(t.id)) tierBy[text(t.id)] = t; });
    const nowS = Date.now() / 1000;
    // ★2026-11-20 过热表接入全局日期筛选（与主列表/账本联动）
    const items = allItems.filter(x => !state.day || text(x.day) === state.day);
    // ★2026-11-24 让分独赢观察候选与 mnl 主口径完全分表：候选不进任何统计/方向账本/ROI
    const candItems = items.filter(x => x._hdcCandidate === true);
    const mnlItems = items.filter(x => !x._hdcCandidate);
    // ★2026-11-20 统计条随日期联动：按筛选后 mnlItems 前端复算，口径与服务端 summarize() 一致
    const fJudged = mnlItems.filter(x => x.hotFlag);
    const fSettled = fJudged.filter(x => x.settle);
    const fN = fSettled.length, fHit = fSettled.filter(x => x.settle === 'hit').length;
    const fHitRate = fN ? +(100 * fHit / fN).toFixed(1) : null;
    const fSe = fN ? +(Math.sqrt(fHitRate * (100 - fHitRate) / fN).toFixed(1)) : null;
    const fWithNorth = mnlItems.filter(x => x.bd).length;
    const fNoNorth = mnlItems.length - fWithNorth;
    const fReson = mnlItems.filter(x => (x.metrics || {}).resonance === '三盘共振·确认').length;
    // ★2026-11-20 二盘补位统计（前端复算，口径与服务端 summarize 一致）
    const fB365 = mnlItems.filter(x => x.b365 && x.b365.mnl).length;
    const fStrong = mnlItems.filter(x => x.strongTier).length;
    const fStrongSet = mnlItems.filter(x => x.strongTier && x.settle);
    const fSN = fStrongSet.length, fSHit = fStrongSet.filter(x => x.settle === 'hit').length;
    const fStrongRate = fSN ? +(100 * fSHit / fSN).toFixed(1) : null;
    const head = '<details class="bh-reference" id="basketHeatOverheat"><summary>三盘资金过热核对（洋哥顺序链口径·观察档）· ' +
      mnlItems.length + ' 场' + (state.day ? '（📅 ' + esc(state.day) + ' 当日）' : '') +
      '（另 ' + candItems.length + ' 场让分独赢候选·不进统计）' + '</summary>' +
      '<p class="bh-missing">观察档，非投注信号，不计入方向账本/引擎/仓位。<strong>洋哥三盘是顺序链：一盘竞彩独赢资金趋势→二盘365操盘→三盘北单资金分布</strong>。' +
      '本板块一盘用竞彩独赢（篮球完全可得，站大热门对面给方向）；<strong>二盘365自2026-11-20起用球探滚动帧补位</strong>（此前被567封死长期缺位，历史场无365=真实缺不回补）；' +
      '三盘北单270让分胜负两项作近似共振确认。<strong>强置信口径=三端合流：竞彩+365+北单同侧（heatScore=3/3）</strong>；北单缺失不吞一盘方向，只降档标"仅一盘"。第4步「临场盘水印证」篮球无连续序列做不到。' +
      '<br><span style="color:#93c5fd">🔄 本表随上游每30分钟重算的数据自动跟进（前端每15分钟自检，updated 变化才重渲）；赛前显示「随盘口更新」，有开赛时刻的场次开赛后标「已锁死」，无时刻标「未锁」不冒充。</span></p>';
    // 快捷日期条（统计条上方：点哪天→下面数字立即变哪天）
    const daybar = quickDayBar(allItems.map(x => text(x.day)));
    // 统计条（★2026-11-20 足球板视觉语言：绿=命中、红=未中、橙=中热、灰=正常；数字随日期筛选联动）
    let stat = '<div style="margin:6px 0;padding:7px 9px;border-radius:7px;background:rgba(147,197,253,.08);border:1px solid rgba(147,197,253,.35);font-size:11.5px;line-height:1.7;color:#cfe3f7">';
    stat += (state.day ? '<b style="color:#93c5fd">📅 ' + esc(state.day) + ' 当日</b>' : '全部日期') +
      ' · 有方向场次 <b>' + mnlItems.length + '</b> · 让分候选(观察) <b style="color:#a78bfa">' + candItems.length + '</b>' +
      ' · 二盘365有帧 <b style="color:#38bdf8">' + fB365 +
      '</b> · 北单三盘确认 <b style="color:#16a34a">' + fWithNorth +
      '</b> · 仅一盘 <b style="color:#f97316">' + fNoNorth +
      '</b> · <b style="color:#eab308">三端合流(强置信) ' + fStrong + '</b> 场' +
      (fSN > 0 ? '（已结 ' + fSHit + '/' + fSN + '=' + fStrongRate + '%）' : '') +
      ' · 明确大热门方向 <b style="color:#e54545">' + fJudged.length + '</b> 场<br>';
    if (fN > 0) {
      stat += '站对面核对：命中 <b style="color:#16a34a;font-size:13px">' + fHit + '/' + fN + '</b>' +
        ' = <b style="color:' + (fHitRate >= 50 ? '#16a34a' : '#e54545') + ';font-size:13px">' + fHitRate + '% ± ' + fSe + 'pt</b>' +
        (fN >= 40 ? '（n≥40）' : '（n&lt;40样本不足）') + '</div>';
    } else {
      stat += '<b>暂无可核对场次</b>：当前筛选下方向未触及结算或从缺赛果 → 命中率留空，不用 0% 冒充战绩。</div>';
    }
    // 逐场表：日期/对阵 | 竞彩独赢隐含(主/客) | 二盘365 | 方向(站对面) | 北单三盘 | 判定 | 赛果·结算
    let table = '<div class="bh-scroll" tabindex="0"><table style="font-size:11.5px"><thead><tr><th>日期/对阵</th><th>竞彩独赢(主/客)</th>' +
      '<th>隐含(主/客)·热度</th><th>二盘365</th><th>方向(站对面)</th><th>北单三盘(份额/共振)</th><th>判定</th><th>赛果·结算</th></tr></thead><tbody>';
    for (const x of mnlItems) {
      const m = x.metrics || {};
      // ★热度分档徽章（仿足球资金热度列：红=极端大热、橙=明确倾向、灰=趋势弱）
      const hp = num(m.hotPct);
      let heatC = '#64748b', heatBg = 'rgba(100,116,139,.12)', heatTag = '趋势弱';
      if (hp !== null && hp >= 75) { heatC = '#dc2626'; heatBg = 'rgba(220,38,38,.16)'; heatTag = '🔥极端大热'; }
      else if (hp !== null && hp >= 65) { heatC = '#e54545'; heatBg = 'rgba(229,69,69,.13)'; heatTag = '🔥大热'; }
      else if (hp !== null && hp >= 55) { heatC = '#ea580c'; heatBg = 'rgba(234,88,12,.13)'; heatTag = '明确倾向'; }
      // ★二盘365徽章：同侧绿✓ / 异侧橙⚠ / 缺灰（滚动帧·真实缺不编造）
      let b365Cell = '<span style="color:var(--mut,#8b98a9)">缺·365未动盘</span>';
      if (x.b365 && x.b365.mnl) {
        const agree = m.b365Agree;
        const p = m.p365H !== null && m.p365A !== null ? fmt(m.p365H, 0) + '/' + fmt(m.p365A, 0) + '%' : '';
        b365Cell = esc(x.b365.mnl.home) + '/' + esc(x.b365.mnl.away) + '<br>' + p +
          ' <span style="font-weight:700;color:' + (agree === true ? '#16a34a' : agree === false ? '#ea580c' : '#8b98a9') + '">' +
          (agree === true ? '✓同侧' : agree === false ? '⚠异侧' : '') + '</span>' +
          (x.b365 && x.b365.crown && x.b365.crown.hdc ? '<br><span style="color:#8b98a9">冠' + esc(x.b365.crown.hdc.line) + '</span>' : '');
      }
      // ★方向徽章（仿足球推荐方向 pill：🎯 站对面）
      const sideTxt = x.fadeSide === 'home' ? '主·' + esc(x.home) : '客·' + esc(x.away);
      const dirCell = '<span style="font-weight:800;color:' + (x.strongTier ? '#eab308' : '#60a5fa') + ';background:' +
        (x.strongTier ? 'rgba(234,179,8,.15)' : 'rgba(37,99,235,.16)') + ';border:1px solid ' +
        (x.strongTier ? '#eab308' : '#2563eb') + ';border-radius:6px;padding:2px 7px;display:inline-block;white-space:nowrap">🎯 ' + sideTxt + '</span>';
      // ★北单三盘徽章：共振绿✓ / 分歧橙⚠ / 缺灰
      let bdTxt = '缺·仅一盘', bdCell = '<span style="color:var(--mut,#8b98a9)">' + bdTxt + '</span>';
      if (x.bd && m.shareHome !== null) {
        const isReso = text(m.resonance).indexOf('共振') >= 0;
        bdTxt = fmt(m.shareHome, 0) + '/' + fmt(m.shareAway, 0) + '%';
        bdCell = bdTxt + ' <span style="font-weight:700;color:' + (isReso ? '#16a34a' : '#ea580c') + '">' + (isReso ? '✓共振确认' : '⚠分歧降档') + '</span>';
      }
      const verdictCls = x.hotFlag ? 'color:' + heatC + ';font-weight:700' : 'color:var(--mut,#8b98a9)';
      // ★三端合流(强置信)判定高亮 + 合流分
      const verdictCell = (x.strongTier ? '<span style="font-weight:800;color:#eab308;background:rgba(234,179,8,.14);border:1px solid #eab308;border-radius:6px;padding:1px 6px;display:inline-block">⭐' : '') +
        esc(x.verdict) + (x.strongTier ? '</span>' : '') +
        (m.heatScore ? '<br><span style="color:#8b98a9">合流 ' + m.heatScore + '/3</span>' : '');
      // ★结算格：绿✅中（按冻结独赢赔率给单位盈亏）/ 红❌未中 −1.00 / 灰⏳
      let setCell;
      if (x.hotFlag && x.settle === 'hit') {
        const odds = x.mnl ? num(object(x.mnl)[x.fadeSide]) : null;
        const pl = odds !== null ? odds - 1 : null;
        setCell = '<span style="color:#16a34a;font-weight:800">✅ 中' + (pl !== null ? ' +' + fmt(pl, 2) : '') + '</span>';
      } else if (x.hotFlag && x.settle === 'miss') {
        setCell = '<span style="color:#e54545;font-weight:800">❌ 未中 −1.00</span>';
      } else if (x.hotFlag) {
        setCell = '<span style="color:var(--mut,#8b98a9)">⏳ 待结算</span>';
      } else {
        setCell = '<span style="color:var(--mut,#8b98a9)">— 趋势弱·不进统计</span>';
      }
      const resCell = x.result
        ? '<b style="color:' + (x.result === 'home' ? '#e54545' : '#2563eb') + '">' + (x.result === 'home' ? '主胜' : '客胜') + '</b>' +
          (x.resultScore ? ' <b>' + esc(x.resultScore) + '</b>' : '')
        : '<span style="color:var(--mut,#8b98a9)">未完赛</span>';
      const tk = tierBy[text(x.id)];
      const kick = tk ? num(tk.kickTs) : null;
      const lockTag = kick !== null && tk.locked === true
        ? (nowS < kick ? '<br><small style="color:#2563eb">🔄 赛前·随盘口更新</small>' : '<br><small style="color:#94a3b8">🔒 开赛后·已锁死</small>')
        : '<br><small style="color:#f59e0b">⚠ 无开赛时刻·未锁</small>';
      table += '<tr><td>' + esc(x.day) + '<br>' + esc(x.away) + '@' + esc(x.home) + '</td>' +
        '<td>' + esc(x.mnl ? x.mnl.home : '—') + ' / ' + esc(x.mnl ? x.mnl.away : '—') + '</td>' +
        '<td>' + fmt(m.pH, 1) + '% / ' + fmt(m.pA, 1) + '%' +
        (hp !== null ? '<br><span style="font-weight:800;color:' + heatC + ';background:' + heatBg + ';border-radius:6px;padding:1px 7px;display:inline-block;margin-top:2px">' + heatTag + ' ' + fmt(hp, 1) + '%</span>' : '') + '</td>' +
        '<td>' + b365Cell + '</td>' +
        '<td>' + dirCell + '</td>' +
        '<td>' + bdCell + '</td>' +
        '<td style="' + verdictCls + '">' + verdictCell + '</td>' +
        '<td>' + resCell + '<br>' + setCell + lockTag + '</td></tr>';
    }
    table += '</tbody></table></div>';
    // ★2026-11-24 让分独赢候选单独展示：只复现外部精选错位线索，永不混入主表统计
    let candHTML = '';
    if (candItems.length) {
      candHTML = '<div style="margin:10px 0;padding:9px 11px;border-radius:7px;background:rgba(167,139,250,.07);border:1px solid rgba(167,139,250,.35)">' +
        '<b style="color:#a78bfa">让分独赢观察候选 ' + candItems.length + ' 场</b>' +
        '<span style="color:#c4b5fd">（竞彩 mnl 未开售但 D盘 jc hdc + 北单 sfgg + 365独赢齐、同线且强方≥55%/≤45%；只取强方对面作候选，按真实让分线单独核对）</span>' +
        '<div class="bh-scroll" tabindex="0" style="margin-top:7px"><table style="font-size:11.5px"><thead><tr>' +
        '<th>日期/对阵</th><th>竞彩 hdc</th><th>365 独赢</th><th>北单 sfgg</th><th>候选方向</th><th>让分线核对</th><th>说明</th></tr></thead><tbody>';
      for (const x of candItems) {
        const m = x.metrics || {};
        const sideTxt = m.candidateSide === 'home' ? '主·' + text(x.home) : m.candidateSide === 'away' ? '客·' + text(x.away) : '—';
        const setTxt = m.settleByLine === 'hitByLine'
          ? '<span style="color:#16a34a;font-weight:800">✅ 候选方向赢盘</span>'
          : m.settleByLine === 'missByLine'
            ? '<span style="color:#e54545;font-weight:800">❌ 候选方向未赢盘</span>'
            : '<span style="color:var(--mut,#8b98a9)">⏳ 待赛果</span>';
        candHTML += '<tr><td>' + esc(x.day) + '<br>' + esc(x.away) + '@' + esc(x.home) + '</td>' +
          '<td>' + esc(x.jc ? x.jc.home : '—') + ' / ' + esc(x.jc ? x.jc.away : '—') + '<br>线 ' + esc(m.lineJc) + '</td>' +
          '<td>' + (x.eu && x.eu.mnl ? esc(x.eu.mnl.home) + ' / ' + esc(x.eu.mnl.away) + '<br>隐含主 ' + fmt(m.p365MnlHome, 1) + '%' : '缺') + '</td>' +
          '<td>' + esc(x.bd ? x.bd.home : '—') + ' / ' + esc(x.bd ? x.bd.away : '—') + '<br>线 ' + esc(m.lineBd) + '</td>' +
          '<td><span style="font-weight:800;color:#a78bfa">候选 ' + esc(sideTxt) + '</span></td>' +
          '<td>' + setTxt + (x.resultScore ? '<br><span style="color:#8b98a9">' + esc(x.resultScore) + '</span>' : '') + '</td>' +
          '<td>' + esc(m.note || '观察档') + '</td></tr>';
      }
      candHTML += '</tbody></table></div>' +
        '<p class="bh-muted" style="color:#c4b5fd">候选不写 hotFlag、不进命中率/ROI/方向账本/引擎/仓位。外部软件“精选”可能用了这一错位，但本站 n&lt;40 且训练/留出未验证，只作复盘样本。</p></div>';
    }
    const foot = '<p class="bh-muted">账本 ' + esc(o.version || '') + ' · 更新 ' + moment(o.updated) + '。' +
      esc(s.caveat || '') + '</p>' +
      '<p class="bh-muted">逻辑（洋哥原文L184-201/L228-256）：三盘顺序链，切勿从三盘倒推。一盘竞彩独赢：隐含概率高方=大热门→站其对面给方向（竞彩独赢去水 pH=(1/H)/(1/H+1/A)）。' +
      '<strong>二盘365：2026-11-20起用球探(titan007)滚动帧补位（365滚动变更表 ch_nbaGoal8，含独赢/让分/总分/半场；皇冠为sbOdds第3组参考列）——t7_bb.py每5分钟只为白名单场落帧、开赛后0帧；历史场无365=真实缺，不回补。</strong>' +
      '三盘北单：100%返还池份额=1/SP归一，与一盘同侧=共振确认、异侧=分歧降档。' +
      '<strong>强置信⭐=三端合流 heatScore 3/3（竞彩+365+北单同侧）——前瞻口径：365篮球无历史源无法回测，历史战绩不含强置信档，n&lt;40不进引擎、不下注信号。</strong>' +
      '绝对大热门阈55%为观察档经验值，非洋哥原文硬阈。</p>';
    return head + daybar + stat + table + candHTML + foot + '</details>';
  }
  function presetHTML() {
    const p = state.preset;
    if (!p) return '<details class="bh-reference" id="basketHeatPreset"><summary>预设盘地基（洋哥 L85）· 尚未生成</summary>' +
      '<p class="bh-muted">basket_preset.json 尚未生成；不能用 0 代替未知，也不虚构预设线。</p></details>';
    const nba = p.nba || [], unavail = p.unavailable || [];
    const head = '<details class="bh-reference" id="basketHeatPreset"><summary>预设盘地基（洋哥 L85 · 三盘地基）· ' + nba.length + ' 场 NBA 估计 + ' + unavail.length + ' 场不可用</summary>' +
      '<p class="bh-missing">观察档，非投注信号。洋哥 L85 算例推导有缺口（119+107=226 却给 215.5），本预设线为可复刻标准法估计，<strong>不是洋哥原公式</strong>；未经篮球样本外验证。样本不足（n=5&lt;40），不得宣称有效。</p>' +
      '<p class="bh-muted">方法：预设让分 = -(两队赛前滚动净胜分之差 + 主场优势3分)，力量差限幅±14（事前稳健约束）；预设总分 = 双方攻防合成。严格只用开赛前完赛场算场均，杜绝前视。主场3分源自 L85 原文假设，非拟合常量。</p>';
    let table = '<div class="bh-scroll" tabindex="0"><table><thead><tr><th>对阵</th><th>样本(主/客)</th><th>预设线</th><th>竞彩实际线</th><th>偏差</th><th>预设总</th><th>实际总</th><th>总偏差</th><th>观察</th></tr></thead><tbody>';
    for (const x of nba) {
      const pr = x.preset || {};
      const dev = x.dev || {};
      const dl = dev.line;
      const devTxt = dl === null || dl === undefined ? '—' : (dl > 0 ? '+' : '') + dl;
      const obs = !pr.ok ? '样本不足' : (pr.meetsYangGe ? '达标·观察' : '低于15场·观察') + (pr.strengthClamped ? ' ·力量差限幅' : '');
      table += '<tr><td>' + esc(x.home) + ' vs ' + esc(x.away) + '</td>' +
        '<td>' + fmt(pr.nHome, 0) + '/' + fmt(pr.nAway, 0) + '</td>' +
        '<td class="bh-price">' + fmt(pr.presetLine, 1) + '</td>' +
        '<td class="bh-price">' + fmt(x.actual && x.actual.line, 1) + '</td>' +
        '<td class="bh-price">' + devTxt + '</td>' +
        '<td class="bh-price">' + fmt(pr.presetTotal, 1) + '</td>' +
        '<td class="bh-price">' + fmt(x.actual && x.actual.total, 1) + '</td>' +
        '<td class="bh-price">' + (dev.total === null || dev.total === undefined ? '—' : (dev.total > 0 ? '+' : '') + dev.total) + '</td>' +
        '<td>' + esc(obs) + '</td></tr>';
    }
    table += '</tbody></table></div>';
    let ua = '';
    if (unavail.length) {
      ua = '<p class="bh-muted">不可用（不编造预设线）：' + unavail.map(x => esc(x.home) + ' vs ' + esc(x.away)).join('、') + '。原因：ESPN 无该联赛逐场比分/统计端点。</p>';
    }
    const verify = '<p class="bh-missing">验证结论（n=5，仅诊断）：预设线方向 3/5=60%±44.7pt、市场实际盘方向 3/5=60%±44.7pt（完全持平）、按偏差反向 2/4=50%±50pt（跨0）。<strong>样本远不足，预设盘地基暂未显示超越市场的价值，禁止进入下注引擎或宣称有效。</strong></p>';
    return head + table + ua + verify + '</details>';
  }
  function referenceHTML() {
    return '<details class="bh-reference" id="basketHeatReference"><summary>洋哥篮球原文摘录与迁移边界</summary>' +
      '<p>“5资料”参考范围：本地“洋哥资料”四份 TXT 已全文读取；以下仅短摘录、概述与出处，不打包私有教程全文。作者方法论声称与统计实证严格分开；四份 TXT 没有可直接上线的独立篮球过热阈值。</p>' +
      '<ul><li>《职业操盘手自传之盘赔我见.txt》L23：作者讨论 NBA 等大赛事受注容量与小比赛失衡风险；L145、L171 提醒“小比赛慎用”。这不是本板已经取得成交资金或完成样本容量检验的证据。</li>' +
      '<li>同文 L27：篮球“绝杀，压哨”体现偶然性；L39：比赛结果具有不确定性。L31 的 NBA 个人数据段仅概述为体育诚信与异常数据风控风险，不提供任何违规方法，也不据此指控具体比赛。</li>' +
      '<li>同文 L85 完整篮球算例（概述）：要求至少 15–20 场样本；国王场均得分 116、主场 119，篮网场均 110、客场 107；作者给出大小分 215.5–216.5。共同对手湖人：篮网客让 4.5、国王客让 3.5；作者称实力差 1 分、主场优势 3 分，给出国王主让 1.5。</li>' +
      '<li><strong>算例不能当生产公式：</strong>119 + 107 = 226，不能直接推导 215.5–216.5，原文缺少这一步推导。实力差与主场相加到主让 1.5，也缺少比较场地、主客转换和盘口方向的完整细节；不自行补公式。主场 3 分是例中假设，不是固定常量；15–20 场也不是已验证的充分样本门槛。</li>' +
      '<li>同文 L217 提到另有篮球开初值文章，当前参考附件未附；《洋哥自传.doc》对应段 81 与 188 为本次需求提供的已核定位，不表示本脚本从 DOC 推导了新规则。</li>' +
      '<li>《关于资金流速详解.txt》L2–6 与主文 L193–199：阅读顺序是一盘→二盘→三盘，不从三盘倒推；作者以赔率解释“流速”，但只有赔率与时间戳，无法测量绝对资金进入速度或真实资金百分比。本板只展示报价与同线概率 Δpp。</li>' +
      '<li>《关于盘级换算详解.txt》L3–10 为足球盘口区间；《北单赔率池赔率查询网址.txt》L3–11 的资金、返还与偏差阈值是作者声称，不是篮球实证。足球 0.25 球、4.7pt、heatScore&gt;=3 均不套篮球；亦不迁移其 15% 等足球示例阈值。</li></ul>' +
      '<p><strong>数学口径：</strong>对有效完整同玩法报价 O，R = 1 / sum(1/O)，q = (1/O) / sum(1/O)。换返还 O* = O × Rref / Rsrc。只有同玩法、同盘口线、同选项方向、同结算口径且报价制式与时间核实后才可比；当前不启用跨源换算差值，更不把北单让分对独赢相减。北单 q 仅称“池赔率归一份额”（未核返还 / 规则，不是真资金百分比）。</p>' +
      '<p><strong>证据与迁移边界：</strong>不采纳“庄家永不亏”“100%真实资金”等无统计验证的断言；没有经过篮球按时间留出 / 前向验证，不输出强推或下注信号。胜率：尚未建立 / 待前向样本；ROI：尚未建立 / 待前向样本，不用 0% 冒充战绩。</p>' +
      '<p>数据白名单：basket-observe-1.1 的竞彩 basketball 接口比赛 ID；仅读取同源 basket_heat.json，不混入足球 MATCHES、足球热度分或其他赛程候选。独立采集流水目录 D:/北单竞彩数据/篮球（原始响应 / 快照流水）；本前端不访问本机目录，也不把 Bet365 候选赛程数当作已关联场数。</p></details>';
  }
  /* 2026-11-25 来源状态折叠：原始 errors 可达数百条（含整页 HTML 拦截页），
     旧版把 sourceErrors() 全量拼进一个 <p>，白占整屏且拖慢渲染。
     现在主视图只留三源状态摘要；原始错误全文放默认收起的 <details>，限长不丢关键首行。 */
  function errorClasses(data, source) {
    const buckets = new Map();
    list(object(object(data.sourceStatus)[source]).errors).map(text).filter(Boolean).forEach(raw => {
      const one = String(raw).split(/\r?\n/)[0].replace(/^\s*\d{6,8}:\s*/, '').trim();
      let key = /<!DOCTYPE|<html/i.test(String(raw)) ? '源站拦截页（HTML 正文已省略）'
        : /HTTP\s*567/.test(one) ? '源站 HTTP 567 访问限制' : (one || '未分类错误');
      if (key.length > 64) key = key.slice(0, 64) + '…';
      buckets.set(key, (buckets.get(key) || 0) + 1);
    });
    return Array.from(buckets.entries()).sort((a, b) => b[1] - a[1]);
  }
  function statusHTML(data) {
    const sources = Object.keys(SOURCES);
    const brief = sources.map(source => {
      const s = object(object(data.sourceStatus)[source]);

      const n = list(s.errors).length;
      return SOURCES[source].replace(/（[^）]*）/, '') + ' ' + (STATES[s.state] || s.state || '未知') + (n ? '·异常' + n : '');
    }).join('　');
    const cards = sources.map(source => {
      const s = object(object(data.sourceStatus)[source]);
      const times = s.state === 'cached_sample'
        ? '导入 ' + moment(s.imported_at) + '；原始采集 ' + moment(s.observed_at) + '；核验 ' + flag(s.captureTimeVerified, '已核', '未核')
        : '尝试 ' + moment(s.attempted_at) + '；最近成功 ' + moment(s.lastSuccess);
      const note = source === 'eu' ? '候选赛程，不是已取报价' : source === 'bd' ? '源侧记录，不是已关联数' : '源侧有效名单';
      const classes = errorClasses(data, source);
      const total = classes.reduce((a, x) => a + x[1], 0);
      const digest = classes.slice(0, 2).map(x => x[0] + (x[1] > 1 ? '×' + x[1] : '')).join('；');
      const more = classes.length > 2 ? '，另有 ' + (classes.length - 2) + ' 类' : '';
      const tail = [clipReason(text(s.reason)), s.stopped === true ? '此源已停用，不绕过重试' : ''].filter(Boolean).join('；');
      return '<div class="bh-status" data-basket-source-status="' + source + '"><strong>' + SOURCES[source] + ' · ' +
        esc(STATES[s.state] || s.state || '未知') + '</strong>' +
        '<p class="bh-muted">' + esc(times) + '</p>' +
        '<p class="bh-muted">源返回计数 ' + fmt(s.count, 0) + '（' + note + '）</p>' +
        (total ? '<p class="bh-missing">采集异常 ' + total + ' 条：' + esc(digest + more) + '</p>' +
          '<details class="bh-err-fold"><summary>查看异常分类（' + classes.length + ' 类，原始全文未删除）</summary><ol>' +
          classes.slice(0, 20).map(x => '<li>' + esc(x[0]) + '（' + x[1] + ' 次）</li>').join('') + '</ol>' +
          '<p class="bh-muted">同型错误归并计数；完整原文仍在 basket_heat.json 的 sourceStatus.' + source + '.errors。</p></details>' : '') +
        (tail ? '<p class="bh-missing">' + esc(tail) + '</p>' : '') + '</div>';
    }).join('');
    return '<details class="bh-sources-fold"><summary>数据源状态（点开查看）：' + esc(brief) + '</summary><div class="bh-statuses">' + cards + '</div></details>';
  }
  function render() {
    if (!state.data) return;
    const data = state.data, rows = data.rows, totals = object(data.totals), market = state.market;
    const banner = modal.querySelector('#basketHeatModeNotice');
    banner.hidden = !imported(data);
    banner.textContent = imported(data) ? IMPORT_NOTICE : '';
    // ★v44：热度分析覆盖历史 205 场，日期下拉必须合并分档产物日期，不能只列当前在售的几场
    const days = Array.from(new Set(rows.map(r => r.day)
      .concat(list(object(state.tiers).items).map(x => text(object(x).day))))).filter(Boolean).sort();
    const select = modal.querySelector('#basketHeatDay');
    select.innerHTML = '<option value="">全部日期</option>' + days.map(d => '<option value="' + esc(d) + '">' + esc(d) + '</option>').join('');
    if (state.day && !days.includes(state.day)) select.insertAdjacentHTML('beforeend', '<option value="' + esc(state.day) + '">' + esc(state.day) + '（本次无场）</option>');
    select.value = state.day;
    const needle = state.keyword.trim().toLocaleLowerCase();
    const filtered = rows.filter(row => (!state.day || row.day === state.day) && (!state.selling || sale(row, market)) &&
      (!needle || [row.home, row.away, row.league, row.id, row.no, row.day].map(text).join(' ').toLocaleLowerCase().includes(needle)))
      .slice().sort((a, b) => timestamp(a.kickoff) - timestamp(b.kickoff) || a.id.localeCompare(b.id));
    const jcCount = rows.filter(r => quote(object(r.markets)[market], market)).length;
    const euCount = rows.filter(r => quote(object(object(r.eu).markets)[market], market)).length;
    const bdCount = rows.filter(r => bdQuote(object(object(r.bd).markets).sfgg)).length;
    modal.querySelector('#basketHeatSummary').innerHTML = '<p><strong data-basket-total="' + rows.length + '">' + rows.length +
      ' 场竞彩篮球白名单比赛</strong> · 本次筛选 ' + filtered.length + ' 场 · ' + MARKETS[market] + '</p><p>' +
      (imported(data) ? '导入 / 结果生成时间 ' : '结果生成时间 ') + moment(data.updated) +
      '（不是抓取时点） · ' + (imported(data) ? '快照导入结果，非本轮实时采集成功' : data.collectionOk === true ? '采集器报告本轮完整成功' : '采集不完整 / 有源失败或部分成功') + '</p>' +
      '<p>所选玩法原始报价覆盖：竞彩 ' + jcCount + ' 场 / Bet365 ' + euCount + ' 场；北单 sfgg 原始 SP ' + bdCount +
      ' 场（不代表同玩法可比）。<strong>已核跨源三盘可比：尚未建立。</strong></p><p class="bh-muted">采集器总量：新鲜竞彩 ' + fmt(totals.freshJC, 0) +
      '；北单关联 ' + fmt(totals.bdLinked, 0) + '；Bet365 候选赛程 ' + fmt(totals.euSchedule, 0) + '；Bet365 关联 ' + fmt(totals.euLinked, 0) +
      '。保留旧行：' + flag(object(data.evidence).retainedPreviousRows, '是', '否') + '。</p>' +
      (text(object(data.evidence).externalLinkBlocker) ? '<p class="bh-missing">外源关联阻断：' + esc(data.evidence.externalLinkBlocker) + '</p>' : '') +
      '<p class="bh-muted">主视图只做热度分析：判断过热方、找出问题盘；不给方向、不给强推、不给命中率 / ROI。下方历史分级复盘池为只读回看，不构成推荐。</p>';
    modal.querySelector('#basketHeatSourceStatus').innerHTML = statusHTML(data);
    // ★v44：主槽只渲热度分析（过热方 + 问题盘）。
    //   方向观察账本 / 精选优选强推分档 / 三盘资金过热「站对面」表 / 预设盘 / 前瞻账本一律不再渲染。
    const topDayBar = modal.querySelector('#basketHeatTopDayBar');
    if (topDayBar) topDayBar.innerHTML = quickDayBar(rows.map(r => r.day)
      .concat(list(object(state.tiers).items).map(x => text(object(x).day))));
    const heatSlot = modal.querySelector('#basketHeatHeatSlot');
    if (heatSlot) heatSlot.innerHTML = heatAnalysisHTML();
    // ★v54：未开赛场次的最终等级与方向单列一栏（只读权威 tiers 产物，不产生新方向）。
    const preMatchSlot = modal.querySelector('#basketHeatPreMatchSlot');
    if (preMatchSlot) preMatchSlot.innerHTML = preMatchHTML();
    // ★v45：只读「历史档位复盘池」回看（用户追问「S级 / A+ / A- / 复盘池呢」）。
    //   纯展示权威 basket_tiers.json 的已结算历史标签，不产生新方向、不输出推荐、不改任何阈值/账本/结算。
    const replaySlot = modal.querySelector('#basketHeatReplaySlot');
    if (replaySlot) replaySlot.innerHTML = replayPoolHTML();
    modal.querySelector('#basketHeatRows').innerHTML = filtered.length ? filtered.map(rowHTML).join('') :
      '<div class="bh-empty" data-basket-empty><strong>' + (rows.length ? '当前独立筛选下 0 场' : '0 场：没有可信竞彩篮球名单，不能构造三盘齐全画面') +
      '</strong><p>' + (rows.length ? '请调整日期、关键词或在售条件；不会修改足球筛选。' : 'Bet365 候选赛程不等于已取得本场报价；缺竞彩身份时不补造比赛。请查看上方逐源错误。') + '</p></div>';
  }
  function validate(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 'basket-observe-1.1' || !Array.isArray(data.rows))
      throw new Error('篮球 JSON 契约不符：需要 basket-observe-1.1 与 rows 数组');
    if (imported(data) && (data.observed_at !== null || data.captureTimeVerified !== false))
      throw new Error('导入快照契约不符：原始采集时刻必须为 null 且 captureTimeVerified=false');
    // 离线导入结果没有 evidence.jc；仍限定版本、导入模式与下方篮球比赛身份。
    if (!imported(data) || object(data.evidence).jc !== undefined) {
      let url;
      try { url = new URL(object(data.evidence).jc); } catch (_) { throw new Error('缺少已核篮球来源证据，拒绝混入足球数据'); }
      if (url.protocol !== 'https:' || url.hostname !== 'webapi.sporttery.cn' || !url.pathname.startsWith('/gateway/uniform/basketball/'))
        throw new Error('来源不在竞彩 basketball 白名单内');
    }
    const seen = new Set();
    data.rows.forEach(raw => {
      const row = object(raw), id = text(row.id);
      if (!/^\d+$/.test(id) || seen.has(id) || !text(row.home).trim() || !text(row.away).trim() ||
          !/^\d{4}-\d{2}-\d{2}$/.test(text(row.day)) || timestamp(row.kickoff) === null)
        throw new Error('篮球 rows 含无效身份、主客、日期、开赛时间或重复 ID；保留上次成功画面');
      seen.add(id);
    });
    return Object.assign({}, data, { rows: data.rows.map(row => Object.assign({}, row, { id: text(row.id) })) });
  }
  async function loadLedger(baseURL) {
    try {
      const url = new URL('basket_dir_ledger.json', baseURL);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      const d = await response.json();
      if (d && typeof d === 'object' && d.items && typeof d.items === 'object' && d.summary && typeof d.summary === 'object') state.ledger = d;
    } catch (_) { /* 账本缺失不影响观察板主画面 */ }
  }
  async function loadPreset(baseURL) {
    try {
      const url = new URL('basket_preset.json', baseURL);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      const d = await response.json();
      if (d && typeof d === 'object' && Array.isArray(d.nba)) state.preset = d;
    } catch (_) { /* 预设盘地基缺失不影响观察板主画面 */ }
  }
  async function loadOverheat(baseURL) {
    try {
      const url = new URL('basket_overheat.json', baseURL);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      const d = await response.json();
      if (d && typeof d === 'object' && Array.isArray(d.items) && d.summary && typeof d.summary === 'object') state.overheat = d;
    } catch (_) { /* 过热核对账本缺失不影响观察板主画面 */ }
  }
  async function loadTiers(baseURL) {
    try {
      const url = new URL('basket_tiers.json', baseURL);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      const d = await response.json();
      if (d && typeof d === 'object' && Array.isArray(d.items) && d.summary && typeof d.summary === 'object') state.tiers = d;
    } catch (_) { /* 分档 JSON 缺失不影响观察板主画面 */ }
  }
  // ★v40 受让方视角（纯展示·独立数据文件）：D盘归一让分线算的受让方 + 权威赛果
  //   不读引擎 lineReceiver（t7bb/hdc 符号未归一是错的），只读独立 basket_recv_view.json。
  //   仅并列展示，不进方向/账本/ROI主账/命中分母。
  async function loadRecvView(baseURL) {
    try {
      const url = new URL('basket_recv_view.json', baseURL);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      const d = await response.json();
      if (d && typeof d === 'object' && Array.isArray(d.rows)) state.recvView = d;
    } catch (_) { /* 受让方视角数据缺失不影响主画面 */ }
  }
  // ★v41 六组合命中率（纯展示·独立文件 basket_combo_stats.json）：S/A × 强推/精选/优选，
  //   独赢/受让/镜像三口径 + 提升差值。全量D盘逐场、权威verified赛果、受让=D盘归一recvClose。
  //   只读展示，不进方向/阈值/账本/结算/ROI主账/S级判定，缺文件不影响主画面。
  async function loadComboStats(baseURL) {
    try {
      const url = new URL('basket_combo_stats.json', baseURL);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      const d = await response.json();
      if (d && typeof d === 'object' && Array.isArray(d.rows)) state.comboStats = d;
    } catch (_) { /* 六组合数据缺失不影响主画面 */ }
  }
  // ★v4 前瞻账本：两套方向（我方跟强队 vs 外部过热反向）按真实赔率滚动结算
  async function loadOverheatWatch(baseURL) {
    try {
      const url = new URL('overheat_watch.json', baseURL);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      const d = await response.json();
      if (d && typeof d === 'object' && Array.isArray(d.rows) && d.summary && typeof d.summary === 'object') state.overheatWatch = d;
    } catch (_) { /* 前瞻账本缺失不影响主画面 */ }
  }
  async function refresh() {
    if (state.loading) return;
    state.loading = true;
    const refreshButton = modal.querySelector('#basketHeatRefresh');
    const notice = modal.querySelector('#basketHeatNotice');
    refreshButton.disabled = true;
    notice.className = 'bh-notice';
    notice.textContent = '正在读取同源篮球 JSON；只刷新本板块，不重载全站。';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const url = new URL('basket_heat.json', scriptURL || window.location.href);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) throw new Error('必须以 HTTP(S) 同源加载 basket_heat.json');
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error', signal: controller.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const next = validate(await response.json());
      const previous = state.data;
      state.data = next;
      await loadLedger(scriptURL || window.location.href);
      await loadPreset(scriptURL || window.location.href);
      await loadOverheat(scriptURL || window.location.href);
      await loadTiers(scriptURL || window.location.href);
      await loadRecvView(scriptURL || window.location.href);
      await loadComboStats(scriptURL || window.location.href);
      await loadOverheatWatch(scriptURL || window.location.href);
      try { render(); } catch (error) { state.data = previous; if (previous) render(); throw error; }
      notice.className = 'bh-notice';
      notice.textContent = (imported(next) ? IMPORT_NOTICE + '。updated 仅为导入 / 结果生成时间。' : '已读取本次采集结果；报价可能为历史快照，以各端观察时点和逐源状态为准。') + '热度分析主表每 2 分钟自动跟进（仅弹窗打开时，数据未变零重渲）。';
    } catch (error) {
      notice.className = 'bh-notice bh-error';
      notice.textContent = '篮球数据读取失败：' + (error && error.name === 'AbortError' ? '请求超过 15 秒' : text(error && error.message) || '未知错误') +
        (state.data ? '。已保留上次成功画面、原时点标识和筛选，旧画面不代表本次成功。' : '。尚无成功快照，不展示虚构比赛；可点击“刷新篮球数据”重试。');
    } finally {
      clearTimeout(timeout);
      state.loading = false;
      refreshButton.disabled = false;
    }
  }
  function styles() {
    if (document.getElementById('basketHeatStyle')) return;
    const style = document.createElement('style');
    style.id = 'basketHeatStyle';
    style.textContent = `
#basketHeatModal{position:fixed;inset:0;z-index:70;display:none;overflow:auto;background:rgba(0,0,0,.72);color:var(--fg,var(--txt,#e6edf3));font-size:13px;line-height:1.65;overscroll-behavior:contain}
#basketHeatModal.show{display:block}
#basketHeatModal *{box-sizing:border-box}
#basketHeatModal .mbox{max-width:1440px;margin:14px auto;padding:16px;border:1px solid var(--line,#2c3848);border-radius:14px;background:var(--card,#1a2230);color:inherit}
#basketHeatModal h2,#basketHeatModal h3,#basketHeatModal h4{color:inherit;margin:0 0 8px}
#basketHeatModal h2{font-size:18px}#basketHeatModal h3{font-size:16px;overflow-wrap:anywhere}#basketHeatModal h4{font-size:14px}
#basketHeatModal p{margin:6px 0;overflow-wrap:anywhere}#basketHeatModal small{font-size:12px;font-weight:400;color:var(--mut,#8b98a9)}
#basketHeatModal .bh-head,#basketHeatModal .bh-filters{display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:space-between}
#basketHeatModal .bh-head{margin-bottom:8px}#basketHeatModal .bh-filters{justify-content:flex-start;padding:10px 12px;position:sticky;top:0;z-index:8;background:var(--card,#1a2230);border:1px solid var(--line,#2c3848);border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.22)}
#basketHeatModal label{display:flex;align-items:center;gap:6px}#basketHeatModal input,#basketHeatModal select,#basketHeatModal button{font:inherit;color:inherit;background:var(--bg,#0f1419);border:1px solid var(--line,#2c3848);border-radius:8px;padding:7px 9px}
#basketHeatModal button{cursor:pointer}#basketHeatModal button:disabled{opacity:.6;cursor:wait}#basketHeatModal :focus-visible{outline:2px solid var(--mut,#8b98a9);outline-offset:3px}
#basketHeatModal .bh-notice,#basketHeatModal .bh-empty,#basketHeatModal .bh-reference,#basketHeatModal .bh-summary{padding:12px;border:1px solid var(--line,#2c3848);border-radius:10px;margin:10px 0;background:var(--bg,#0f1419)}
#basketHeatModal .bh-mode-warning{padding:14px;margin:10px 0;border:3px solid currentColor;border-radius:10px;font-size:16px;font-weight:800;background:var(--bg,#0f1419);color:var(--fg,var(--txt,#e6edf3))}
#basketHeatModal .bh-error{border:2px solid currentColor;font-weight:700}#basketHeatModal .bh-muted,#basketHeatModal .bh-missing{color:var(--mut,#8b98a9)}
#basketHeatModal .bh-missing{overflow-wrap:anywhere}#basketHeatModal .bh-statuses,#basketHeatModal .bh-three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
#basketHeatModal .bh-sources-fold{margin:10px 0;padding:8px 10px;border:1px solid var(--line,#2c3848);border-radius:8px;background:var(--bg,#0f1419)}
#basketHeatModal .bh-sources-fold>summary{font-size:12px;color:var(--mut,#8b98a9);font-weight:600}
#basketHeatModal .bh-err-fold{margin-top:6px}#basketHeatModal .bh-err-fold>summary{font-size:12px;font-weight:600}
#basketHeatModal .bh-err-fold ol{margin:6px 0;padding-left:20px;max-height:180px;overflow:auto}
#basketHeatModal .bh-err-fold li{font-size:12px;overflow-wrap:anywhere;margin:3px 0}
#basketHeatModal .bh-status,#basketHeatModal .bh-source{padding:12px;border:1px solid var(--line,#2c3848);border-radius:10px;min-width:0;background:var(--bg,#0f1419)}
#basketHeatModal .bh-match{margin:16px 0;border:1px solid var(--line,#2c3848);border-radius:12px;padding:14px;background:var(--card,#1a2230)}
#basketHeatModal .bh-match header{padding-bottom:8px}#basketHeatModal .bh-match footer{margin-top:12px;border-top:1px solid var(--line,#2c3848);padding-top:10px}
#basketHeatModal .bh-price{font-variant-numeric:tabular-nums;font-weight:700}#basketHeatModal details{margin:10px 0}#basketHeatModal summary{cursor:pointer;font-weight:700;white-space:normal}
#basketHeatModal .bh-dir{padding:12px;border:1px solid var(--line,#2c3848);border-radius:10px;margin:12px 0;background:var(--card,#1a2230)}
#basketHeatModal .bh-dir-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:10px 0}
#basketHeatModal .bh-dir-card{padding:10px;border:1px solid var(--line,#2c3848);border-radius:8px;background:var(--bg,#0f1419);text-align:center}
#basketHeatModal .bh-dir-card .rl{font-size:12px;color:var(--mut,#8b98a9)}
#basketHeatModal .bh-dir-card .rr{font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:4px}
#basketHeatModal [data-basket-direction]{margin:8px 0;padding:8px;border-left:3px solid #b45309;background:var(--bg,#0f1419);border-radius:0 6px 6px 0}
#basketHeatModal [data-basket-dir-entry]{margin:4px 0}
@media(max-width:900px){#basketHeatModal .bh-dir-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
#basketHeatModal .bh-scroll{max-width:100%;overflow-x:auto;border:1px solid var(--line,#2c3848);border-radius:6px}#basketHeatModal table{width:100%;min-width:660px;border-collapse:collapse;font-size:12px;color:inherit}
#basketHeatModal th,#basketHeatModal td{text-align:left;padding:8px;border-bottom:1px solid var(--line,#2c3848);vertical-align:top}#basketHeatModal ul{padding-left:22px}#basketHeatModal li{margin:8px 0}
/* ★v28 复盘池：统计卡横排 + 分组明细表（注入弹窗 CSS，落地页/主看板均生效） */
#basketHeatModal .rp-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}
@media(max-width:760px){#basketHeatModal .rp-cards{grid-template-columns:repeat(2,1fr)}}
#basketHeatModal .rp-card{background:var(--card2,rgba(127,127,127,.08));border:1px solid var(--line,#2c3848);border-radius:10px;padding:9px;text-align:center}
#basketHeatModal .rp-card .rp-n{font-size:20px;font-weight:800}
#basketHeatModal .rp-card .rp-l{font-size:11px;color:var(--mut,#8b9bab);margin-top:1px}
#basketHeatModal .rp-card .rp-r{font-size:10px;color:var(--mut,#8b9bab);margin-top:4px;line-height:1.4}
#basketHeatModal .rp-tbl th{background:var(--card2,rgba(127,127,127,.08));white-space:nowrap}
#btnBasketHeat{color:var(--fg,var(--txt,#e6edf3));border-color:var(--line,#2c3848)}
/* ★v44 热度分析表：吸顶表头 + 可滚动长表 + 判据列换行 */
#basketHeatModal #basketHeatAnalysis{margin:10px 0;padding:12px;border:1px solid var(--line,#2c3848);border-radius:10px;background:var(--bg,#0f1419)}
#basketHeatModal #basketHeatAnalysis .bh-scroll{max-height:520px;overflow:auto}
#basketHeatModal #basketHeatAnalysis th{position:sticky;top:0;z-index:2;background:var(--card,#1a2230);white-space:nowrap}
#basketHeatModal #basketHeatAnalysis td{white-space:nowrap}
#basketHeatModal #basketHeatIssueTable td:nth-child(6){white-space:normal;min-width:260px}
#basketHeatModal #basketHeatDetailTable td:last-child{white-space:normal;min-width:170px}
#basketHeatModal [data-heat-problem]{cursor:help}
/* ★v42 信号切片卡（纯展示层） */
#basketHeatModal .sl-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}
@media(max-width:900px){#basketHeatModal .sl-cards{grid-template-columns:repeat(2,1fr)}}
#basketHeatModal .sl-card{background:var(--card2,rgba(127,127,127,.08));border:1px solid var(--line,#2c3848);border-radius:10px;padding:9px}
#basketHeatModal .sl-card .sl-k{font-size:12px;font-weight:800}
#basketHeatModal .sl-card .sl-n{font-size:19px;font-weight:800;margin-top:2px}
#basketHeatModal .sl-card .sl-n small{font-size:11px;color:var(--mut,#8b9bab);font-weight:600}
#basketHeatModal .sl-card .sl-m{font-size:10px;color:var(--mut,#8b9bab);margin-top:2px}
#basketHeatModal .sl-card .sl-t{font-size:10px;color:var(--mut,#8b9bab);margin-top:4px;line-height:1.4}
@media(max-width:900px){#basketHeatModal .bh-three,#basketHeatModal .bh-statuses{grid-template-columns:1fr}#basketHeatModal .mbox{margin:8px;padding:12px}#basketHeatModal .bh-match{padding:10px}#basketHeatModal .bh-filters label{flex-wrap:wrap}#basketHeatModal #basketHeatKeyword{max-width:100%;width:190px}}
`;
    document.head.appendChild(style);
  }
  function mountButton() {
    const bar = document.querySelector('.tbr');
    let button = document.getElementById('btnBasketHeat');
    if (!button) {
      button = document.createElement('button');
      button.id = 'btnBasketHeat';
      button.type = 'button';
      button.className = 'sec';
      button.textContent = '篮球看板';
      button.setAttribute('aria-controls', 'basketHeatModal');
      button.setAttribute('aria-haspopup', 'dialog');
      (bar || document.body).appendChild(button);
    } else if (bar && button.parentNode !== bar) bar.appendChild(button);
    button.onclick = window.openBasketHeat;
    if (bar && observer) { observer.disconnect(); observer = null; }
    return !!bar;
  }
  function init() {
    if (modal) return;
    styles();
    modal = document.getElementById('basketHeatModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'basketHeatModal';
      document.body.appendChild(modal);
    }
    modal.classList.add('modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'basketHeatTitle');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = '<div class="mbox"><div class="bh-head"><h2 id="basketHeatTitle">篮球看板 · 热度分析（仅观察）</h2>' +
      '<div><button type="button" id="basketHeatRefresh">刷新篮球数据</button> <button type="button" id="basketHeatClose" aria-label="关闭篮球观察板块">关闭</button></div></div>' +
      '<div id="basketHeatModeNotice" class="bh-mode-warning" data-basket-mode-notice role="status" hidden></div>' +
      '<p><strong style="color:#e11d48">★v53 本板只做热度分析（受让方双信号门槛）</strong>：先把历史场次按赛果贴标签（受让方独赢+受让分双中=S / 受让独赢不中+受让分命中=A+），再用标签+D盘三盘数据反推门槛：S=让方极度过热（竞彩超买让方≥4pt 且 让方概率≤56% 且 未升温），A+=让方大热赢球输盘（让方≥65% 且 |L|≥5.5 且 北单让方水位<1.90）。' +
      '五类资金/受注信号（北单规避带 / 北单资金份额≥60% / 两端合流 / 竞彩升温 / 竞彩超买≥3pt）降为问题盘参考，热度档改由 triGrade(S/A+/A-/N) 驱动；' +
      '以 12-15 魔术vs76人样板场为锚纠错：该场 5/5 信号全中，权威引擎本就标「北单极热规避·两侧皆负区·不下注」，此前被 365 概率单口径误判为常态。' +
      '找出问题盘沿用 v45 已验证核心判据（365 临场反升≤-2.5pt / 降盘升水诱盘 / 竞彩强超买≥8pt）叠常态低热或竞彩超买；' +
      '经 173 场全量 + 训练/留出 + 按日bootstrap 验证。' +
      '按用户要求主视图停用强推 / 跟强队 / 站对面方向 / 精选优选分级 / 方向账本 / 命中率 / ROI 的全部输出；' +
      '下方另设「历史分级复盘池」只读回看 S级 / A+ / A- 及已结算结果（v50 已撤掉精选 / 优选 / 强推档位规则），不产生新方向、不作为推荐；' +
      '<b style="color:#7dd3fc">★v54 新增「未开赛场次 · 最终等级与方向」栏，v55 在其中拆出独立「让分线」栏</b>：把尚未开赛的场次单独成栏，只读展示权威产物已冻结的 triGrade / pickMarket / direction / 受让方与门槛值、独赢报价及让分线（盘深 / 受让方 / 让方 / 让分SP），不新造方向、不改分级与阈值；不构成投注建议。</p>' +
      '<div id="basketHeatNotice" class="bh-notice" role="status" aria-live="polite">尚未读取；首次打开时读取同源 basket_heat.json 与两份热度产物，每 2 分钟自动跟进。</div>' +
      '<div class="bh-filters" id="basketHeatFilters"><label>独立日期 <select id="basketHeatDay" data-basket-filter="day"><option value="">全部日期</option></select></label>' +
      '<label>市场 <select id="basketHeatMarket" data-basket-filter="market"><option value="mnl">mnl · 胜负 / 独赢</option><option value="hdc">hdc · 让分胜负</option><option value="hilo">hilo · 大小分</option></select></label>' +
      '<label>关键词 <input type="search" id="basketHeatKeyword" data-basket-filter="keyword" placeholder="队名 / 联赛 / 篮球 ID"></label>' +
      '<label><input type="checkbox" id="basketHeatOnlyProblems" data-basket-filter="onlyProblems">只看问题盘</label>' +
      '<label><input type="checkbox" id="basketHeatSelling" data-basket-filter="selling">只看所选玩法赛前在售（排除旧行）</label></div>' +
      '<div id="basketHeatTopDayBar"></div>' +
      '<div id="basketHeatHeatSlot"></div>' +
      '<div id="basketHeatPreMatchSlot"></div>' +
      '<div id="basketHeatSummary" class="bh-summary"><p>总场数 / 结果生成时间：尚未读取，不用 0 代替未知。</p><p>本板不给胜率、ROI 与方向结论。</p></div>' +
      '<div id="basketHeatSourceStatus" class="bh-statuses"></div>' +
      '<details class="bh-reference" id="basketHeatRawRows"><summary>逐场三盘原始报价（数据核对用 · 无方向 / 无结论）</summary><div id="basketHeatRows"></div></details>' +
      '<div id="basketHeatReplaySlot"></div>' +
      referenceHTML() + '</div>';
    modal.querySelector('#basketHeatRefresh').addEventListener('click', refresh);
    modal.querySelector('#basketHeatClose').addEventListener('click', window.closeBasketHeat);
    modal.querySelector('#basketHeatDay').addEventListener('change', event => { state.day = event.target.value; render(); });
    modal.querySelector('#basketHeatMarket').addEventListener('change', event => {
      if (Object.prototype.hasOwnProperty.call(MARKETS, event.target.value)) { state.market = event.target.value; render(); }
    });
    modal.querySelector('#basketHeatKeyword').addEventListener('input', event => { state.keyword = event.target.value; render(); });
    modal.querySelector('#basketHeatSelling').addEventListener('change', event => { state.selling = event.target.checked; render(); });
    modal.querySelector('#basketHeatOnlyProblems').addEventListener('change', event => { state.onlyProblems = event.target.checked; render(); });
    modal.addEventListener('click', event => {
      // ★快捷日期条（主列表/账本/过热三表联动）：点 pill 即切日
      const qb = event.target.closest('[data-bh-quickday]');
      if (qb) { state.day = qb.getAttribute('data-bh-quickday') || ''; render(); return; }
      if (event.target === modal) window.closeBasketHeat();
    });
    modal.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); window.closeBasketHeat(); }
      if (event.key === 'Tab') {
        const focusables = Array.from(modal.querySelectorAll('button:not(:disabled),select,input,summary,[tabindex="0"]')).filter(el => el.getClientRects().length);
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    if (!mountButton()) {
      observer = new MutationObserver(mountButton);
      observer.observe(document.body, { childList: true, subtree: true });
    }
    startTierWatch();
  }
  window.openBasketHeat = function () {
    init();
    if (!modal.classList.contains('show')) state.focus = document.activeElement;
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    modal.querySelector('#basketHeatClose').focus();
    if (!state.data && !state.loading) refresh();
  };
  window.closeBasketHeat = function () {
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    if (state.focus && state.focus.isConnected) state.focus.focus();
  };
  /* ★ 2026-12-07 实时化：用户要求「篮球看板未开赛实时数据更新，别漏 S 级」。
     旧逻辑每15分钟才自检、且只在弹窗打开时发请求 → 未开赛场次（水位/SP/分档）长时间停在打开那一刻。
     修法（纯展示层，不碰判定/账本/方向/阈值）：①间隔 15min→2min；②主画面 basket_heat.json 也纳入
     自检（旧版只在手动刷新/初次打开时读一次），updated 变化才就地重渲，保留筛选/焦点/滚动；
     ③S/A/N 分档篮<=basket_tiers.json 与三盘资金过热表照旧按 updated 变化重渲对应槽位。 */
  function startTierWatch() {
    if (window.__bkTierWatch) return;
    window.__bkTierWatch = true;
    // ★v44：只盯两份热度产物；任一 updated 变化即重渲热度分析槽（方向/分级/站对面表已停用）
    const WATCH = [
      { key: 'tiers', file: 'basket_tiers.json' },
      { key: 'overheat', file: 'basket_overheat.json' }
    ];
    const mainWatch = async () => {
      if (!modal || !modal.classList.contains('show') || state.loading) return;
      try {
        const url = new URL('basket_heat.json', scriptURL || window.location.href);
        if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
        const r = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
        if (!r.ok) return;
        const d = await r.json();
        if (!d || !d.updated || d.updated === (state.data && state.data.updated)) return; // 未变：零重渲
        const next = validate(d);
        const prev = state.data;
        state.data = next;
        // 保住筛选/焦点/滚动：render() 只读 state.day/selling/keyword/market，不改这些控件
        const focusId = (document.activeElement && document.activeElement.id) || '';
        const scroller = modal.querySelector('.bh-scroll, #basketHeatRows');
        const st = scroller ? scroller.scrollTop : null;
        try { render(); } catch (e) { state.data = prev; return; }
        if (focusId) { const el = document.getElementById(focusId); if (el && el.focus) try { el.focus(); } catch (e) {} }
        if (scroller && st != null) scroller.scrollTop = st;
      } catch (_) { /* 自检失败不影响已有画面，下一轮重试 */ }
    };
    setInterval(async () => {
      if (!modal || !modal.classList.contains('show')) return;
      await mainWatch();
      for (const cfg of WATCH) {
        try {
          const before = state[cfg.key] && state[cfg.key].updated;
          const url = new URL(cfg.file, scriptURL || window.location.href);
          if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) continue;
          const r = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin', mode: 'same-origin', redirect: 'error' });
          if (!r.ok) continue;
          const d = await r.json();
          // ★v4 通用校验：前瞻账本用 rows、其余用 items；两者都要有 summary
          if (!d || !d.summary || !(Array.isArray(d.items) || Array.isArray(d.rows))) continue;
          state[cfg.key] = d;
          if (d.updated !== before) {
            const slot = modal.querySelector('#basketHeatHeatSlot');
            if (slot) slot.innerHTML = heatAnalysisHTML();
          }
        } catch (_) { /* 自检失败不影响已有画面，下一轮重试 */ }
      }
    }, 2 * 60 * 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
