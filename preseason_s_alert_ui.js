/* ★ 赛前S动态预警（观察层）渲染器 v1 — 纯展示层
   依赖 window.__PRESEASON_S_ALERT__（preseason_s_alert.js）。
   不碰 __TRI_ELITE__/__FUNDPLATE_HISTORY__ 等判定数据；不碰方向/账本/阈值/结算/ROI/锁档。
   每 60s 重算可见性：开赛(kickTs<=now) 或 已进入真S(__TRI_ELITE_LIVE__.upcoming.elite) → 该行消失；全消失则整块隐藏。
*/
(function () {
  if (window.__psaTimer) return;
  var BOX_ID = 'preseasonSAlertBox';
  var dec = function (s) {
    try { return (window.engine && engine.decodeName && engine.decodeName(String(s || ''))) || String(s || ''); }
    catch (e) { return String(s || ''); }
  };
  var bj = function (ts) {
    var d = new Date(Number(ts) + 8 * 3600 * 1000);
    return isNaN(d.getTime()) ? '?' : d.toISOString().slice(5, 16).replace('T', ' ');
  };
  function isTrueS(tid) {
    try {
      var u = (window.__TRI_ELITE_LIVE__ || {}).upcoming || {};
      var elite = u.elite || [];
      for (var i = 0; i < elite.length; i++) {
        if (String(elite[i].tid).replace(/^T/, '') === String(tid).replace(/^T/, '')) return true;
      }
    } catch (e) {}
    return false;
  }
  function visibleRows() {
    var data = window.__PRESEASON_S_ALERT__ || {};
    var now = Date.now();
    return (data.rows || []).filter(function (r) {
      if (Number(r.kickTs) <= now) return false;   // 已开赛 → 消失
      if (isTrueS(r.tid)) return false;            // 已转真S → 消失（走正式S标签，不再重复预警）
      return true;
    });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' })[c]; }); }
  // 只读 __TRI_TRAIL__ 取当前实时帧数（alias v2 已把 W_ 碎片桥接到数字 key）；不写任何数据。
  function liveSrc(tid) {
    try {
      var items = (window.__TRI_TRAIL__ || {}).items || {};
      var it = items[String(tid)] || items['T' + tid];
      if (!it || !it.seg) return null;
      var seg = it.seg;
      var n = function (o) { return o && typeof o.n === 'number' ? o.n : null; };
      var jc = n(seg.jc), bd = n(seg.bd), eu = n(seg.eu);
      if (jc == null && bd == null && eu == null) return null;
      return '实时帧（三盘资金板块同源）：竞彩' + (jc == null ? '-' : jc) + ' / 北单' + (bd == null ? '-' : bd) + ' / 365 ' + (eu == null ? '-' : eu);
    } catch (e) { return null; }
  }
  function rowHTML(r) {
    var pct = function (arr) { return (arr || []).map(function (x) { return (+x).toFixed(1); }).join(' / '); };
    var live = liveSrc(r.tid);
    return '<div style="padding:8px 10px;border-bottom:1px dashed rgba(255,255,255,.12)">' +
      '<div style="font-weight:700;font-size:13px;color:#f59e0b">' + esc(bj(r.kickTs)) + ' ' + esc(r.league || '') +
        ' · ' + esc(dec(r.home)) + ' vs ' + esc(dec(r.away)) +
        ' <span style="font-size:11px;color:#fbbf24;background:rgba(245,158,11,.14);border:1px solid #f59e0b;border-radius:6px;padding:1px 6px;margin-left:6px">赛前S预警·观察层</span></div>' +
      '<div style="font-size:12px;color:#cbd5e1;margin-top:3px">方向（预警推演·非投注建议）：<b style="color:#fca5a5">' + esc(r.dir) + '</b></div>' +
      '<div style="font-size:11px;color:#94a3b8;margin-top:2px">依据：' + esc(r.dirBasis) + ' ｜ signs=[' + esc((r.signs || []).join(',')) + '] same=' + esc(r.same) + ' nSrc=' + esc(r.nSrc) + ' 盘口' + esc(r.hcap0) + '→' + esc(r.hcap1) + '</div>' +
      '<div style="font-size:11px;color:#94a3b8;margin-top:2px">欧赔 ' + pct(r.euOpen) + '% → ' + pct(r.euClose) + '%</div>' +
      '<div style="font-size:11px;color:#64748b;margin-top:2px">' + esc(r.why) + '</div>' +
      '<div style="font-size:10px;color:#475569;margin-top:2px">' + (live ? esc(live) : esc(r.src)) + '</div>' +
      '<div style="font-size:10px;color:#64748b;margin-top:2px">建立快照：' + esc(r.src) + '</div>' +
      '</div>';
  }
  function render() {
    var rows = visibleRows();
    var box = document.getElementById(BOX_ID);
    if (!rows.length) { if (box) box.style.display = 'none'; return; }
    if (!box) {
      box = document.createElement('div');
      box.id = BOX_ID;
      box.style.cssText = 'margin:10px 8px;border:1px solid #f59e0b;border-radius:10px;background:linear-gradient(135deg,rgba(245,158,11,.08),rgba(0,0,0,0));overflow:hidden';
      // 挂到 body 顶部筛选区之后、主表之前（不碰任何现有容器）
      var header = document.querySelector('header') || document.body.firstElementChild;
      if (header && header.nextSibling) document.body.insertBefore(box, header.nextSibling);
      else document.body.appendChild(box);
    }
    box.style.display = '';
    box.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;background:rgba(245,158,11,.14);border-bottom:1px solid #f59e0b">' +
        '<span style="font-weight:800;color:#f59e0b;font-size:14px">⚠ 赛前S动态预警（观察层 · 非锁档 · 非投注建议）</span>' +
        '<span style="font-size:11px;color:#94a3b8">' + rows.length + ' 场 · 开赛/转真S自动消失 · 每60s重算</span>' +
      '</div>' +
      '<div style="font-size:11px;color:#64748b;padding:6px 10px;background:rgba(0,0,0,.15)">D盘独立源交叉核验：三端齐+同向收敛+浅盘，但账本方向链未生成、引擎暂未判S，故提前亮预警。方向为预警推演，非锁档方向、不构成投注建议；以引擎正式S标签为准。<br><span style="color:#fbbf24">方向/欧赔/依据为建立时静态快照；帧数每60s随三盘资金板块实时刷新</span></div>' +
      rows.map(rowHTML).join('');
  }
  // 等 DOM 就绪后首次渲染
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
  // D盘/线上外链每2分钟重拉，这里60s重算可见性即可（开赛按本机时间，转真S读外链）
  window.__psaTimer = setInterval(render, 60 * 1000);
  // tri_trail 是 gzip 异步解压 + alias v2 异步桥接，首屏 render 时常还没就绪 → 实时帧读不到。
  // 数据就绪事件 + 短重试（≤30s）让"来源"行尽快显示实时帧；只重渲染本框，不碰任何判定数据。
  window.addEventListener('tri-trail-ready', render, true);
  var _rt = 0, _rtTimer = setInterval(function () {
    if (++_rt > 15) { clearInterval(_rtTimer); return; }
    render();
  }, 2000);
})();
