/* ============================================================
 * tri_trail_alias.js  —  v2  2026-12-08
 * 目的：修【展示层数据链 bug】
 *   v1：修"数字 key 完全不存在"场（维京等）——用 (day,kickoff,home,away)
 *       四字段精确相等把账本数字 tid 桥接到 W_ 碎片条目。
 *   v2（本次）：修"数字 key 已存在但缺盘"场（女王公vs狼队等）——
 *       同一场跨源队名译名不同（账本"女王公/狼队"，竞彩 W_ 碎片
 *       "女王巡游/伍尔弗"），v1 四字段精确匹配失败；且数字 key 已有
 *       bd/eu 两段、唯独缺竞彩 jc 段，不能整体替换。
 *       → 用【严格别名归一 + day+kickoff+league 三字段】桥接同场，
 *         把碎片里数字 key 缺失的盘（jc/jcRq/rqAxis 等）合并进去，
 *         只补不覆盖，不动 align/ok（判定链字段）。
 *
 * 安全护栏（防串场，最高优先级）：
 *   1. 只在【严格别名表】内的队名做归一，绝不推广模糊阈值/LCS。
 *   2. 桥接必须 day + kickoff + league 三字段完全相等。
 *   3. 归一后【主客双端队名都相等】才算同场（单端相等不算）。
 *   4. 同一 (day,kickoff,league) 下若多个候选都能匹配 → 全部拒绝（歧义不猜）。
 *   5. 只合并数字 key 里为 null/缺失的盘段；已有盘段一个字节不覆盖。
 *   6. 已结算场(result 且 !=pending)不注入；冻结复盘口径不动。
 *
 * 红线：不改方向/账本/阈值/结算/ROI/S判据/锁档；不动 appHash；不新增方向。
 *       只补 __TRI_TRAIL__ 运行时对象里展示用的 seg 缺盘，账本 __FUNDPLATE_HISTORY__ 只读。
 * 幂等：重复执行无害；别名 key / 盘段已存在则不覆盖。
 * ============================================================ */
(function(){
  'use strict';
  var RULE = 'tri_trail_alias_v2_20261208';
  var _done = false;

  function norm(s){ return String(s == null ? '' : s).trim(); }

  /* ★ 严格队名别名表：只放逐场核对过的同队异写，映射到规范键。
     每一行都经过 day+kickoff+league+竞彩快照交叉核对；禁止推广成模糊匹配。
     格式：[正则, 规范键]。规范键只需"同队归一后相等"，不追求真实队名。 */
  var TEAM_CANON = [
    [ /^女王公$/,            'QPR' ],
    [ /^女王巡游$/,          'QPR' ],
    [ /^女王公园巡游者$/,    'QPR' ],
    [ /^狼队$/,              'WOLVES' ],
    [ /^伍尔弗$/,            'WOLVES' ],
    [ /^阿讷西$/,            'ANNECY' ],
    [ /^阿纳西$/,            'ANNECY' ],
    [ /^阿斯科$/,            'ASCOLI' ],
    [ /^阿斯科利$/,          'ASCOLI' ],
    [ /^尤维斯$/,            'JUVESTABIA' ],
    [ /^尤文斯$/,            'JUVESTABIA' ],
    [ /^卡坦扎$/,            'CATANZARO' ],
    [ /^卡坦萨$/,            'CATANZARO' ],
    [ /^普雷斯$/,            'PRESTON' ],
    [ /^普雷斯顿$/,          'PRESTON' ],
    [ /^朴茨茅$/,            'PORTSMOUTH' ],
    [ /^朴次茅$/,            'PORTSMOUTH' ],
    [ /^朴茨茅斯$/,          'PORTSMOUTH' ],
    [ /^西布朗$/,            'WBA' ],
    [ /^西布罗姆维奇$/,      'WBA' ],
    [ /^加的夫$/,            'CARDIFF' ],
    [ /^卡迪夫$/,            'CARDIFF' ],
    [ /^卡迪夫城$/,          'CARDIFF' ],
    [ /^根特预备队$/,        'GENT_B' ],
    [ /^根特后$/,            'GENT_B' ],
    [ /^维尔通$/,            'VIRTON' ],
    [ /^鹿特丹精英$/,        'EXCELSIOR' ],
    [ /^SBV$/,               'EXCELSIOR' ],
    [ /^SBV精英$/,           'EXCELSIOR' ]
  ];
  function canon(s){
    var v = norm(s);
    for (var i=0;i<TEAM_CANON.length;i++){
      if (TEAM_CANON[i][0].test(v)) return TEAM_CANON[i][1];
    }
    return v; // 未登记队名：原样，不做模糊匹配
  }
  function cleanLeague(s){ return norm(s).replace(/<[^>]*>/g,''); }
  function groupKey(v){ return [norm(v.day), norm(v.kickoff), cleanLeague(v.league)].join('|'); }

  // 只补数字 key 缺失的盘段；一次都记进 merged 清单供验收
  var merged = [];
  function mergeMissingSeg(digit, frag, tid, added){
    var ds = digit.seg || (digit.seg = {});
    var fs = frag.seg || {};
    var changed = false;
    ['jc','jcRq','rqAxis','rq','bd','eu'].forEach(function(k){
      var have = ds[k];
      var haveN = have && have.n > 0;
      var want = fs[k];
      var wantN = want && want.n > 0;
      if (!haveN && wantN){
        ds[k] = want;   // 只补空盘，绝不覆盖已有盘
        changed = true;
        added.push({tid:tid, seg:k, n:want.n});
      }
    });
    return changed;
  }

  function buildAndApply(){
    try{
      var W = window;
      if (!W.__TRI_TRAIL__ || !W.__TRI_TRAIL__.items) return false;
      var items = W.__TRI_TRAIL__.items;

      var FH = W.__FUNDPLATE_HISTORY__ || W.FUNDPLATE_HISTORY || null;
      if (!FH || !FH.items) return false;

      // 建 W_ 碎片索引：groupKey -> [碎片...]（只收有 seg 的）
      var wGroups = {};
      Object.keys(items).forEach(function(k){
        if (!/^W_/.test(k)) return;
        var v = items[k];
        if (!v || !v.seg) return;
        var gk = groupKey(v);
        (wGroups[gk] = wGroups[gk] || []).push(v);
      });

      var addedKeys = 0;
      var addedSeg = [];
      FH.items.forEach(function(e){
        if (!e) return;
        if (e.result && e.result !== 'pending') return; // 已结算不动
        var tid = String(e.tid || '');
        if (!tid || /^W_/.test(tid) || /^T/.test(tid)) return;
        var gk = groupKey(e);
        var cands = wGroups[gk] || [];
        if (!cands.length) return;

        var ch = canon(e.home), ca = canon(e.away);
        // 护栏4：多候选全部命中则拒绝（歧义不猜）
        var hits = cands.filter(function(f){
          return canon(f.home) === ch && canon(f.away) === ca;
        });
        if (hits.length !== 1) return;
        var frag = hits[0];

        // v1 场景：数字 key 完全不存在 → 补数字 key 别名（整体指向碎片）
        if (items[tid] == null){
          items[tid] = frag; addedKeys++;
        }
        var tkey = 'T' + tid;
        if (items[tkey] == null){ items[tkey] = frag; addedKeys++; }

        // v2 场景：数字 key 已存在但缺盘 → 只补缺失盘段，不动 align/ok
        var digit = items[tid] || items[tkey];
        if (digit && digit !== frag && digit.seg){
          mergeMissingSeg(digit, frag, tid, addedSeg);
        }
      });

      merged = addedSeg;
      var info = { rule:RULE, addedKeys:addedKeys, addedSeg:addedSeg.length,
                   segDetail:addedSeg.slice(0,60), at:Date.now() };
      try{ W.__TRI_ALIAS_INFO__ = info; }catch(_e){}
      return (addedKeys + addedSeg.length);
    }catch(_e){
      try{ W.__TRI_ALIAS_ERR__ = String(_e && _e.message || _e); }catch(__e){}
      return false;
    }
  }

  function kick(){
    if (_done) return;
    var n = buildAndApply();
    if (n === false) return;
    _done = true;
    try{ window.dispatchEvent(new Event('tri-trail-ready')); }catch(_e){}
  }

  var tries = 0;
  var timer = setInterval(function(){
    tries++;
    kick();
    if (_done || tries > 120) clearInterval(timer);
  }, 100);
  kick();
})();
