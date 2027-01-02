/* 高命中增强层·独立展示 UI（非红线，不依赖 ui.js，不改变原 S/A 判定） */
(function () {
  /* 源站队名/联赛名部分汉字以 PUA 图标字体编码下发给 span.review；
     内嵌与主站 engine.js 一致的 PUA_MAP，独立解码，不依赖主站脚本加载顺序。 */
const PUA_MAP = {
    'e900':'中',
    'e901':'亚',
    'e905':'伊',
    'e906':'伯',
    'e907':'俄',
    'e908':'威',
    'e909':'学',
    'e90b':'安',
    'e90c':'尼',
    'e90d':'尔',
    'e90e':'巴',
    'e90f':'希',
    'e910':'布',
    'e911':'帕',
    'e912':'年',
    'e914':'弗',
    'e915':'德',
    'e916':'欧',
    'e917':'比',
    'e918':'沃',
    'e919':'沙',
    'e91a':'法',
    'e91b':'波',
    'e91c':'泰',
    'e91d':'洛',
    'e91e':'海',
    'e91f':'澳',
    'e922':'米',
    'e924':'索',
    'e926':'纳',
    'e927':'维',
    'e928':'美',
    'e929':'罗',
    'e92c':'诺',
    'e92e':'赛',
    'e92f':'赫',
    'e930':'超',
    'e931':'足',
    'e932':'达',
    'e933':'迪',
    'e934':'马',
    'e935':'高',
    'e936':'鲁',
    'e937':'加',
    'e938':'勒',
    'e939':'古',
    'e93a':'哈',
    'e93b':'哥',
    'e93c':'埃',
    'e93d':'城',
    'e93e':'基',
    'e93f':'士',
    'e940':'姆',
    'e941':'拉',
    'e942':'拿',
    'e943':'斯',
    'e944':'日',
    'e945':'曼',
    'e946':'森',
    'e947':'瓦',
    'e948':'科',
    'e949':'育',
    'e94a':'英',
    'e94b':'莫',
    'e94d':'里',
    'e94e':'雷',
    'e94f':'韩',
    'e951':'克',
    'e952':'后',
    'e953':'塞',
    'e954':'多',
    'e955':'夫',
    'e956':'意',
    'e957':'普',
    'e958':'格',
    'e95a':'瑞',
    'e95c':'艾',
    'e95e':'西',
    'e95f':'队',
    'e960':'阿',
    'e963':'兰',
    'e964':'内',
    'e965':'利',
    'e966':'南',
    'e967':'卡',
    'e968':'吉',
    'e969':'圣',
    'e96a':'堡',
    'e96b':'塔',
    'e96c':'备',
    'e96d':'大',
    'e96e':'奥',
    'e970':'女',
    'e971':'恩',
    'e972':'托',
    'e973':'林',
    'e974':'梅',
    'e975':'特',
    'e976':'球',
    'e977':'甲',
    'e978':'联',
    'e979':'萨',
    'e97a':'葡',
    'e97c':'青'
  };

  function decodePua(s) {
    if (!s) return '';
    var t = String(s).replace(/<[^>]*>/g, '');
    t = t.replace(/&#x([eE][0-9a-fA-F]{2,4});/g, function (m, code) {
      return PUA_MAP[code.toLowerCase()] || '';
    });
    t = t.replace(/[\ue000-\uf8ff]/g, function (ch) {
      return PUA_MAP[ch.codePointAt(0).toString(16)] || '';
    });
    return t.replace(/&#x?[0-9a-fA-F]+;/g, '').replace(/\s+/g, '').trim();
  }
  function plain(s) {
    if (s == null || s === '') return '';
    var raw = String(s);
    if (/<[^>]*>|&#x[eE][0-9a-fA-F]{2,4};|[\ue000-\uf8ff]/.test(raw)) {
      try {
        if (typeof window.decodeName === 'function') {
          var d = window.decodeName(raw);
          if (d && String(d).length >= 2) return String(d).replace(/\s+/g, ' ').trim();
        }
      } catch (e) {}
      return decodePua(raw).replace(/\s+/g, ' ').trim();
    }
    return raw.replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  function esc(s) {
    return plain(s).replace(/[&<>"]/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c];
    });
  }
  function pct(o) { return o && o.n ? (o.n + '场 ' + o.pct + '%') : '—'; }
  function ruleHtml(r) {
    var h = (r.rules || []).map(function (x) { return esc(x); }).join('<br>');
    if (r.revHint) h = (h ? h + '<br>' : '') + '<span style="color:#ff9a9a">' + esc(r.revHint) + '</span>';
    return h;
  }
  function liveTable(rows) {
    return '<table style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px;">' +
      '<colgroup><col style="width:11%"><col style="width:23%"><col style="width:9%"><col style="width:8%"><col style="width:10%"><col style="width:7%"><col style="width:32%"></colgroup>' +
      '<thead><tr style="background:#1a2533;color:#9fd8ff;white-space:nowrap"><th style="padding:5px;text-align:left">日期/编号</th><th>对阵</th><th>临场末盘</th><th>原方向</th><th>增强输出</th><th>档位</th><th>命中规则 / 反向警示</th></tr></thead>' +
      '<tbody>' + rows.map(function (r) {
        var warn = r.revZone && r.origPick === 'under';
        var bg = warn ? 'background:#3a1a1e;' : (r.tier === 'S+' ? 'background:#14291f;' : '');
        return '<tr style="' + bg + 'border-top:1px solid #263444;">' +
          '<td style="padding:5px;white-space:nowrap">' + esc(r.day) + '<br><span style="color:#8fa2ba">' + esc(r.tid) + '</span></td>' +
          '<td style="white-space:nowrap">' + esc(r.home) + ' vs ' + esc(r.away) + '<br><span style="color:#8fa2ba">' + esc(r.league) + '</span></td>' +
          '<td style="white-space:nowrap">' + (r.aLast == null ? '—' : esc(r.aLast)) + '</td>' +
          '<td style="white-space:nowrap">' + esc(r.origPick === 'under' ? '买受让' : '买强队') + '</td>' +
          '<td style="white-space:nowrap;font-weight:700;color:' + (warn ? '#ff9a9a' : '#8ff0bd') + '">' + esc(r.dirOut) + '</td>' +
          '<td style="white-space:nowrap">' + (r.tier ? '<b style="color:#8ff0bd">' + esc(r.tier) + '</b>' : '<span style="color:#ff9a9a">反向区</span>') + '</td>' +
          '<td style="word-break:break-word">' + ruleHtml(r) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  function histTable(rows) {
    return '<table style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px;">' +
      '<colgroup><col style="width:9%"><col style="width:21%"><col style="width:7%"><col style="width:7%"><col style="width:10%"><col style="width:6%"><col style="width:7%"><col style="width:8%"><col style="width:25%"></colgroup>' +
      '<thead><tr style="background:#1a2533;color:#9fd8ff;white-space:nowrap"><th style="padding:5px;text-align:left">日期/编号</th><th>对阵</th><th>临场末盘</th><th>原方向</th><th>增强输出</th><th>档位</th><th>实际比分</th><th>结算</th><th>命中规则 / 反向警示</th></tr></thead>' +
      '<tbody>' + rows.map(function (r) {
        var warn = r.revZone && r.origPick === 'under';
        var col = r.plOut === 1 ? '#8ff0bd' : (r.plOut === 0.5 ? '#ffd479' : '#ff9a9a');
        var bg = r.plOut === 1 ? 'background:#14291f;' : (warn ? 'background:#3a1a1e;' : '');
        var flipNote = '';
        if (warn) flipNote = '<br><span style="color:#8fa2ba;font-size:11px">原向' + (r.plOrig === 1 ? '命中' : (r.plOrig === 0.5 ? '半赢' : '未中')) + '→' + (r.plOut === 1 ? '纠偏命中' : (r.plOut === 0.5 ? '半赢' : '仍差')) + '</span>';
        return '<tr style="' + bg + 'border-top:1px solid #263444;">' +
          '<td style="padding:5px;white-space:nowrap">' + esc(r.day) + '<br><span style="color:#8fa2ba">' + esc(r.tid) + '</span></td>' +
          '<td style="white-space:nowrap">' + esc(r.home) + ' vs ' + esc(r.away) + '<br><span style="color:#8fa2ba">' + esc(r.league) + '</span></td>' +
          '<td style="white-space:nowrap">' + (r.aLast == null ? '—' : esc(r.aLast)) + '</td>' +
          '<td style="white-space:nowrap">' + esc(r.origPick === 'under' ? '买受让' : '买强队') + '</td>' +
          '<td style="white-space:nowrap;font-weight:700;color:' + (warn ? '#ff9a9a' : '#8ff0bd') + '">' + esc(r.dirOut) + '</td>' +
          '<td style="white-space:nowrap">' + (r.tier ? '<b style="color:#8ff0bd">' + esc(r.tier) + '</b>' : '<span style="color:#ff9a9a">反向区</span>') + '</td>' +
          '<td style="white-space:nowrap;font-weight:700;color:#ffd479">' + esc(r.score) + '</td>' +
          '<td style="white-space:nowrap;font-weight:700;color:' + col + '">' + esc(r.status) + flipNote + '</td>' +
          '<td style="word-break:break-word">' + ruleHtml(r) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  function boot() {
    var D = window.__HI_HIT_OVERLAY__;
    if (!D || !document.body) return;
    if (document.getElementById('hihitDock')) return;
    var S = D.summary || {}, HS = D.histStats || {};
    var dock = document.createElement('div');
    dock.id = 'hihitDock';
    dock.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99995;font:13px/1.5 -apple-system,"Microsoft YaHei",sans-serif;color:#dbe3ee;';
    dock.innerHTML =
      '<div id="hihitBtn" style="cursor:pointer;background:linear-gradient(135deg,#123d2c,#163043);border:1px solid #36c275;border-radius:22px;padding:9px 16px;box-shadow:0 4px 20px rgba(0,0,0,.5);font-weight:700;color:#8ff0bd;">' +
      '★ 高命中增强层 · S+ ' + (S.sPlus || 0) + ' / A+ ' + (S.aPlus || 0) + ' · 反向警示 ' + (S.revZone || 0) + ' ▴' +
      '</div>' +
      '<div id="hihitBox" style="display:none;width:980px;max-width:95vw;max-height:74vh;overflow:auto;background:#0f1722;border:1px solid #2f5d4b;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.7);margin-top:8px;padding:14px 16px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #26394c;padding-bottom:8px;">' +
      '<b style="color:#8ff0bd;font-size:15px;">★ 高命中增强层（41万帧逐帧 + 真值三切点验证 · 不动红线）</b>' +
      '<span id="hihitClose" style="cursor:pointer;color:#9fb2c8;padding:0 6px;">✕</span></div>' +
      '<div style="font-size:12px;color:#9fb2c8;margin:8px 0;">快照 ' + esc(D.updated) +
      ' · 逐帧末盘 ' + esc(D.framesUpdated || '待同步') + ' · 原始数据 ' + esc(D.source) + '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
      '<button id="hihitTabHist" class="hihitTab" style="padding:5px 14px;border-radius:6px;border:1px solid #36c275;background:#14291f;color:#8ff0bd;font-weight:700;cursor:pointer;">历史结算层 (' + (HS.histRows || 0) + ')</button>' +
      '<button id="hihitTabLive" class="hihitTab" style="padding:5px 14px;border-radius:6px;border:1px solid #2f4a60;background:#16222e;color:#9fb2c8;cursor:pointer;">近3日 / 当前 (' + (D.items || []).length + ')</button>' +
      '</div>' +
      '<div id="hihitPaneHist">' +
      '<div style="background:#14291f;border:1px solid #2e6b4b;border-radius:6px;padding:8px 10px;font-size:12.5px;margin-bottom:10px;">' +
      '<div>· 历史实盘结算 ' + esc(HS.span) + '：全量推荐 ' + pct(HS.base) + '（基线）</div>' +
      '<div>· S+1 ' + pct(HS.s1) + ' ｜ S+2 ' + pct(HS.s2) + ' ｜ S+3 ' + pct(HS.s3) + ' ｜ S+4 ' + pct(HS.s4) + ' ｜ <b>S+统一 ' + pct(HS.sAll) + '</b> ｜ A+ ' + pct(HS.aPlus) + '</div>' +
      '<div>· 反向区纠偏：原买受让 ' + pct(HS.revOrig) + ' → 反转买强队 ' + pct(HS.revFlip) + '</div>' +
      '<div>· 结算按让球盘 realHcap（主让为正），0.25/0.75 计半赢半输；仅计真实完赛（剔除未开赛 0:0 占位），末盘开赛前30分钟截止。</div>' +
      '</div>' + histTable(D.hist || []) + '</div>' +
      '<div id="hihitPaneLive" style="display:none;">' +
      '<div style="background:#14291f;border:1px solid #2e6b4b;border-radius:6px;padding:8px 10px;font-size:12.5px;margin-bottom:10px;">' +
      Object.keys(D.backtest || {}).map(function (k) { return '<div>· ' + esc(D.backtest[k]) + '</div>'; }).join('') +
      '</div>' + liveTable(D.items || []) + '</div>' +
      '<div style="font-size:11.5px;color:#7f93ab;margin-top:8px">仅展示独立增强层判定；原页面 S/A/合流标签与红线判据完全不变。临场末盘来自线上实时 eu365 逐帧池，开赛前30分钟截止。</div>' +
      '</div>';
    document.body.appendChild(dock);
    var btn = dock.querySelector('#hihitBtn'), box = dock.querySelector('#hihitBox');
    btn.onclick = function () { box.style.display = box.style.display === 'none' ? 'block' : 'none'; };
    dock.querySelector('#hihitClose').onclick = function () { box.style.display = 'none'; };
    var tH = dock.querySelector('#hihitTabHist'), tL = dock.querySelector('#hihitTabLive');
    var pH = dock.querySelector('#hihitPaneHist'), pL = dock.querySelector('#hihitPaneLive');
    function tab(isHist) {
      pH.style.display = isHist ? 'block' : 'none';
      pL.style.display = isHist ? 'none' : 'block';
      tH.style.borderColor = isHist ? '#36c275' : '#2f4a60';
      tH.style.background = isHist ? '#14291f' : '#16222e';
      tH.style.color = isHist ? '#8ff0bd' : '#9fb2c8';
      tL.style.borderColor = isHist ? '#2f4a60' : '#36c275';
      tL.style.background = isHist ? '#16222e' : '#14291f';
      tL.style.color = isHist ? '#9fb2c8' : '#8ff0bd';
    }
    tH.onclick = function () { tab(true); };
    tL.onclick = function () { tab(false); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
