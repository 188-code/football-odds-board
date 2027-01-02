/* 高命中增强层·独立展示 UI（非红线，不依赖 ui.js，不改变原 S/A 判定） */
(function () {
  function plain(s) {
    var t = String(s == null ? '' : s).replace(/<[^>]*>/g, '');
    t = t.replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
      var n = parseInt(h, 16); return (n >= 0xe000 && n <= 0xf8ff) ? '' : String.fromCharCode(n);
    });
    t = t.replace(/&#(\d+);/g, function (_, d) {
      var n = +d; return (n >= 0xe000 && n <= 0xf8ff) ? '' : String.fromCharCode(n);
    });
    t = t.replace(/&x[0-9a-fA-F]+;/gi, '').replace(/&[a-z]+;/gi, '');
    return t.replace(/\s+/g, ' ').trim();
  }
  function esc(s) {
    return plain(s).replace(/[&<>"]/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c];
    });
  }
  function boot() {
    var D = window.__HI_HIT_OVERLAY__;
    if (!D || !document.body) return;
    if (document.getElementById('hihitDock')) return;
    var S = D.summary || {};
    var dock = document.createElement('div');
    dock.id = 'hihitDock';
    dock.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99995;font:13px/1.5 -apple-system,"Microsoft YaHei",sans-serif;color:#dbe3ee;';
    dock.innerHTML =
      '<div id="hihitBtn" style="cursor:pointer;background:linear-gradient(135deg,#123d2c,#163043);border:1px solid #36c275;border-radius:22px;padding:9px 16px;box-shadow:0 4px 20px rgba(0,0,0,.5);font-weight:700;color:#8ff0bd;">' +
      '★ 高命中增强层 · S+ ' + (S.sPlus || 0) + ' / A+ ' + (S.aPlus || 0) + ' · 反向警示 ' + (S.revZone || 0) + ' ▴' +
      '</div>' +
      '<div id="hihitBox" style="display:none;width:880px;max-width:94vw;max-height:70vh;overflow:auto;background:#0f1722;border:1px solid #2f5d4b;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.7);margin-top:8px;padding:14px 16px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #26394c;padding-bottom:8px;">' +
      '<b style="color:#8ff0bd;font-size:15px;">★ 高命中增强层（41万帧逐帧 + 真值三切点验证 · 不动红线）</b>' +
      '<span id="hihitClose" style="cursor:pointer;color:#9fb2c8;padding:0 6px;">✕</span></div>' +
      '<div style="font-size:12px;color:#9fb2c8;margin:8px 0;">快照 ' + esc(D.updated) +
      ' · 逐帧末盘 ' + esc(D.framesUpdated || '待同步') + ' · 原始数据 ' + esc(D.source) + '</div>' +
      '<div style="background:#14291f;border:1px solid #2e6b4b;border-radius:6px;padding:8px 10px;font-size:12.5px;margin-bottom:10px;">' +
      Object.keys(D.backtest || {}).map(function (k) { return '<div>· ' + esc(D.backtest[k]) + '</div>'; }).join('') +
      '</div>' +
      '<table style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px;">' +
      '<colgroup><col style="width:11%"><col style="width:23%"><col style="width:9%"><col style="width:8%"><col style="width:10%"><col style="width:7%"><col style="width:32%"></colgroup>' +
      '<thead><tr style="background:#1a2533;color:#9fd8ff;white-space:nowrap"><th style="padding:5px;text-align:left">日期/编号</th><th>对阵</th><th>临场末盘</th><th>原方向</th><th>增强输出</th><th>档位</th><th>命中规则 / 反向警示</th></tr></thead>' +
      '<tbody>' + (D.items || []).map(function (r) {
        var warn = r.revZone && r.origPick === 'under';
        var bg = warn ? 'background:#3a1a1e;' : (r.tier === 'S+' ? 'background:#14291f;' : '');
        var rules = (r.rules || []).join('<br>');
        if (r.revHint) rules = (rules ? rules + '<br>' : '') + '<span style="color:#ff9a9a">' + esc(r.revHint) + '</span>';
        return '<tr style="' + bg + 'border-top:1px solid #263444;">' +
          '<td style="padding:5px;white-space:nowrap">' + esc(r.day) + '<br><span style="color:#8fa2ba">' + esc(r.tid) + '</span></td>' +
          '<td style="white-space:nowrap">' + esc(r.home) + ' vs ' + esc(r.away) + '<br><span style="color:#8fa2ba">' + esc(r.league) + '</span></td>' +
          '<td style="white-space:nowrap">' + (r.aLast == null ? '—' : esc(r.aLast)) + '</td>' +
          '<td style="white-space:nowrap">' + esc(r.origPick === 'under' ? '买受让' : '买强队') + '</td>' +
          '<td style="white-space:nowrap;font-weight:700;color:' + (warn ? '#ff9a9a' : '#8ff0bd') + '">' + esc(r.dirOut) + '</td>' +
          '<td style="white-space:nowrap">' + (r.tier ? '<b style="color:#8ff0bd">' + esc(r.tier) + '</b>' : '<span style="color:#ff9a9a">反向区</span>') + '</td>' +
          '<td style="word-break:break-word">' + rules + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<div style="font-size:11.5px;color:#7f93ab;margin-top:8px">仅展示独立增强层判定；原页面 S/A/合流标签与红线判据完全不变。临场末盘来自 D:/北单竞彩数据/365逐帧，开赛前30分钟截止。</div>' +
      '</div>';
    document.body.appendChild(dock);
    var btn = dock.querySelector('#hihitBtn'), box = dock.querySelector('#hihitBox');
    btn.onclick = function () { box.style.display = box.style.display === 'none' ? 'block' : 'none'; };
    dock.querySelector('#hihitClose').onclick = function () { box.style.display = 'none'; };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
