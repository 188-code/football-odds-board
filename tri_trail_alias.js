/* ============================================================
 * tri_trail_alias.js  —  v1  2026-12-08
 * 目的：修【展示层数据链 bug】——账本用数字 tid(如 3073200)，
 *       tri_trail 实时条目用 W_<base64> 碎片 key，前端 _latestTrailItem
 *       按 T[String(e.tid)] 查不到 → 回退到账本冻结的旧 trail
 *       （eu 267帧 / 拐点 11-26 / nSrc=1），用户看到"序列不齐·只观察"，
 *       与实时三盘(jc20/bd76/eu383, nSrc=3, converge=true)矛盾。
 * 修法：用 (day,kickoff,home,away) 四字段把账本数字 tid 桥接到 W_ 碎片条目，
 *       给 __TRI_TRAIL__.items 补一批【数字 tid 别名 key】指向同一份实时对象。
 *       这样前端所有按数字 tid 查询点(_latestTrailItem/_fpConvLabel/_rqStrongOf/
 *       _twoPanObserve/_fpTrailCell)自动命中实时 trail，无需改 ui.js 一行。
 * 红线：不改方向/账本/阈值/结算/ROI/S判据/锁档；不动 appHash；不新增方向。
 *       只补展示数据索引。已结算场(有 result 且 !=pending)不注入。
 * 幂等：重复执行无害；别名 key 已存在则不覆盖。
 * ============================================================ */
(function(){
  'use strict';
  var RULE = 'tri_trail_alias_v1_20261208';
  var _done = false;

  function norm(s){ return String(s == null ? '' : s).trim(); }

  // 只给未结算场补别名；从账本 fundplate 条目取 (day,kickoff,home,away) → 数字tid
  function buildAndApply(){
    try{
      var W = window;
      if (!W.__TRI_TRAIL__ || !W.__TRI_TRAIL__.items) return false;
      var items = W.__TRI_TRAIL__.items;

      // 账本来源：__FUNDPLATE_HISTORY__（内联网页）或 window.FUNDPLATE_HISTORY
      var FH = W.__FUNDPLATE_HISTORY__ || W.FUNDPLATE_HISTORY || null;
      if (!FH || !FH.items) return false;

      // 建 W_ 碎片索引：day|kickoff|home|away -> 碎片条目
      var wIdx = {};
      Object.keys(items).forEach(function(k){
        if (!/^W_/.test(k)) return;
        var v = items[k];
        if (!v || !v.seg) return;
        var key = [norm(v.day), norm(v.kickoff), norm(v.home), norm(v.away)].join('|');
        if (!wIdx[key]) wIdx[key] = v;
      });

      var added = 0;
      FH.items.forEach(function(e){
        if (!e) return;
        // 已结算场不注入（冻结复盘口径不动）
        if (e.result && e.result !== 'pending') return;
        var tid = String(e.tid || '');
        if (!tid || /^W_/.test(tid) || /^T/.test(tid)) return;
        var key = [norm(e.day), norm(e.kickoff), norm(e.home), norm(e.away)].join('|');
        var frag = wIdx[key];
        if (!frag) return;
        // 数字 key 不存在才补（不覆盖已存在的实时条目）
        if (items[tid] == null){
          items[tid] = frag;
          added++;
        }
        // 兼容 T 前缀查询（若有代码用 T3073200）
        var tkey = 'T' + tid;
        if (items[tkey] == null){ items[tkey] = frag; added++; }
      });

      try{ W.__TRI_ALIAS_INFO__ = { rule:RULE, added:added, at:Date.now() }; }catch(_e){}
      return added;
    }catch(_e){
      try{ W.__TRI_ALIAS_ERR__ = String(_e && _e.message || _e); }catch(__e){}
      return false;
    }
  }

  function kick(){
    if (_done) return;
    var n = buildAndApply();
    if (n === false) return; // 数据未就绪，下一轮再试
    _done = true;
    // 触发资金板就地重绘（ui.js 已注册 tri-trail-ready 监听器）
    try{
      window.dispatchEvent(new Event('tri-trail-ready'));
    }catch(_e){}
  }

  // __TRI_TRAIL__ 与 __FUNDPLATE_HISTORY__ 均可能 gzip 异步落地，轮询等待
  var tries = 0;
  var timer = setInterval(function(){
    tries++;
    kick();
    if (_done || tries > 120) clearInterval(timer); // 最多 ~12s
  }, 100);
  // 首帧立即试一次
  kick();
})();
