/* ============================================================
 * tri_trail_alias.js  —  v3  2026-12-09
 * 目的：修【展示层数据链 bug】—— 同一场比赛竞彩/北单/365 三端
 *       用了三套不同译名时，v2 因队名/联赛字段对不上而放弃合并，
 *       导致主显示行 seg.jc=null / seg.bd 只有1帧（伪序列）。
 *   典型：曼联 vs RB莱比锡（欧冠 2026-12-09 04:00）
 *     账本 T3073168：曼彻斯 / RB莱 / 欧冠联赛  → jc=null, bd=1, eu=449
 *     竞彩碎片      ：曼联   / 莱红牛 / 欧冠    → jc=14
 *     北单碎片      ：曼联   / 莱比锡 / 欧冠    → bd=175
 *
 * v3 相对 v2 的四点增强（全部仅展示层 seg）：
 *   1. TEAM_CANON 增【逐场核对过】的严格队名别名（曼彻斯/曼联/曼彻斯特联、
 *      RB莱/莱红牛/RB莱比锡），仍是精确表、绝不推广模糊/LCS。
 *   2. 新增 LEAGUE_CANON（欧冠联赛/欧冠/欧冠杯→UCL 等），groupKey 用归一联赛。
 *   3. 多候选不再"全部拒绝"：同 groupKey 下所有【归一后主客双端相等】的碎片
 *      全部纳入合并（它们是同源互补盘段，不是不同比赛）。防串场靠：
 *      day+kickoff+归一league 三字段 + 双端队名归一全等 + 严格别名表。
 *   4. 伪序列补齐：digit 里 n<=2 的盘段视为伪序列，若碎片同名盘段 n>=10，
 *      用碎片盘段替换（记录到 upgraded 清单）；真实有效盘段(>=3)一个字节不覆盖。
 *
 * 安全护栏（最高优先级）：
 *   - 只动 __TRI_TRAIL__ 的 seg 盘段；不动 align/ok/nSrc/dir/recDir。
 *   - 账本 __FUNDPLATE_HISTORY__ 只读，不写。
 *   - 已结算场(result 且 !=pending)不注入。
 *   - 严格别名表外的队名原样，不猜。
 *   - 幂等：重复执行无害。
 * 红线：不改方向/S级条件/阈值/账本/结算/ROI/锁档；不动 appHash；不新增方向。
 * 验收：window.__TRI_ALIAS_INFO__.rule=tri_trail_alias_v3_20261209；
 *       addedSeg / upgraded 清单逐场可核；align/ok 全程零漂移。
 * ============================================================ */
(function(){
  'use strict';
  var RULE = 'tri_trail_alias_v3_20261209';
  var _done = false;

  function norm(s){ return String(s == null ? '' : s).trim(); }

  /* 严格队名别名表：每一组都经过 day+kickoff+联赛+D盘快照三方交叉核对。
     禁止推广成模糊阈值/LCS；只放逐场核过的同队异写。 */
  var TEAM_CANON = [
    // —— v2 既有 ——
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
    [ /^SBV精英$/,           'EXCELSIOR' ],
    // —— v3 新增：曼联 vs RB莱比锡（欧冠 2026-12-09 04:00 逐场核对） ——
    [ /^曼彻斯$/,            'MANU' ],
    [ /^曼联$/,              'MANU' ],
    [ /^曼彻斯特联$/,        'MANU' ],
    [ /^RB莱$/,              'RBLEIPZIG' ],
    [ /^莱红牛$/,            'RBLEIPZIG' ],
    [ /^莱比锡$/,            'RBLEIPZIG' ],
    [ /^RB莱比锡$/,          'RBLEIPZIG' ]
  ];
  function canon(s){
    var v = norm(s);
    for (var i=0;i<TEAM_CANON.length;i++){
      if (TEAM_CANON[i][0].test(v)) return TEAM_CANON[i][1];
    }
    return v; // 未登记队名：原样，不做模糊匹配
  }

  /* 联赛归一：只放逐场核对过的同赛事异写。 */
  var LEAGUE_CANON = [
    [ /^(欧冠|欧冠联赛|欧冠杯|欧洲冠军联赛)$/, 'UCL' ]
  ];
  function canonLeague(s){
    var v = norm(s).replace(/<[^>]*>/g,'');
    for (var i=0;i<LEAGUE_CANON.length;i++){
      if (LEAGUE_CANON[i][0].test(v)) return LEAGUE_CANON[i][1];
    }
    return v;
  }
  function cleanLeague(s){ return norm(s).replace(/<[^>]*>/g,''); }
  function groupKey(v){ return [norm(v.day), norm(v.kickoff), canonLeague(v.league)].join('|'); }

  var merged = [];
  var upgraded = [];
  /* 只补数字 key 缺失/伪序列的盘段。
     - n=0/null 且碎片有 → 补（added）
     - n<=2 伪序列且碎片 n>=10 → 替换（upgraded）
     - 有效盘段(n>=3)一律不动 */
  function mergeMissingSeg(digit, frag, tid, added, upg){
    var ds = digit.seg || (digit.seg = {});
    var fs = frag.seg || {};
    var changed = false;
    ['jc','jcRq','rqAxis','rq','bd','eu'].forEach(function(k){
      var have = ds[k];
      var haveN = have && have.n > 0 ? have.n : 0;
      var want = fs[k];
      var wantN = want && want.n > 0 ? want.n : 0;
      if (!wantN) return;
      if (haveN === 0){
        ds[k] = want; changed = true;
        added.push({tid:tid, seg:k, n:wantN});
      } else if (haveN <= 2 && wantN >= 10){
        ds[k] = want; changed = true;
        upg.push({tid:tid, seg:k, from:haveN, to:wantN});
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
        // v3：所有【归一后主客双端相等】的碎片全部纳入（同源互补盘段）
        var hits = cands.filter(function(f){
          return canon(f.home) === ch && canon(f.away) === ca;
        });
        if (!hits.length) return;
        var frag = hits[0];

        var tkey = 'T' + tid;
        // 主条目 = 已存在的真实条目（优先 T<tid>，其次 <tid>）；两者都不存在才用碎片。
        // 绝不用"盘段总量"去换掉真实条目——那会污染 align/ok（v3 曾踩坑，已撤）。
        var digit = items[tkey] || items[tid] || frag;
        // 只在 key 缺失时新建别名（v1 场景）；已存在的条目一律不替换。
        if (items[tid] == null){ items[tid] = digit; addedKeys++; }
        if (items[tkey] == null){ items[tkey] = digit; addedKeys++; }

        // 合并所有命中碎片的缺失/伪序列盘段（不动 align/ok，不动条目对象）
        if (digit && digit.seg){
          for (var i=0;i<hits.length;i++){
            if (hits[i] === digit) continue;
            mergeMissingSeg(digit, hits[i], tid, addedSeg, upgraded);
          }
        }
      });

      merged = addedSeg;
      var info = { rule:RULE, addedKeys:addedKeys, addedSeg:addedSeg.length,
                   segDetail:addedSeg.slice(0,80), upgraded:upgraded.slice(0,80),
                   upgradedN:upgraded.length, at:Date.now() };
      try{ W.__TRI_ALIAS_INFO__ = info; }catch(_e){}
      return (addedKeys + addedSeg.length + upgraded.length);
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
