/* 结构上盘 · 上盘赢盘 S/A+/A-（2026-12-31 v4 跨源大样本重标定）
 * 与 ui.js / 结构下盘 / 三盘资金过热完全隔离：本文件只追加入口、弹窗与只读展示。
 * 3360 场独立已结算（引擎同源 an 1849 + D盘365逐帧 1850，按 tid 去重），2026-11-07 ~ 12-30。
 * ★ 命中定义：让球方(上盘)赢盘 = favDiff > 盘口；走盘不计命中分母；ROI 按上盘水位 1+water。
 * ★ v3 证伪：旧 651 场 × 84.2 万组 pan_gap 窄区间网格严重过拟合，在 3360 场实测
 *   S 54.0%(100场) / A+ 41.5%(212场)，A+ 低于 44.4% 合并基线；365独立源 A+ 仅 19.2%。
 *   pan_gap 在引擎多源聚合与 365 单公司口径下分布完全不可迁移，弃用为分档主轴。
 * ★ v4：只用跨源口径自洽的三物理量 |p1| 盘深、water 上盘水位、lineUp 上盘盘口变化。
 *   S=|p1|∈[0.75,1.0)&water<0.90&lineUp<=0（两源 61.0% / 60.7%，按日5折全部≥基线）；
 *   A+ 两源 56.0% / 53.7%；三类弱区强制标注规避。已锁定档永不回刷。
 */
(function(){
  'use strict';
  var CALIB={
    n:3360,range:'2026-11-07 ~ 2026-12-30',baseline:'引擎源 47.1% / 365独立源 42.5%',
    train:'引擎同源 an 1849 场（按日5折交叉验证）',holdout:'D盘365逐帧 1850 场独立时间外验证',
    conclusion:'「上盘赢盘」S / A+ / A-；命中=让球方赢盘，赛前锁定，赛果只读回填。v4 弃用不可迁移的 pan_gap 窄网格，S 跨源 61.0% / 60.7%、A+ 56.0% / 53.7%，弱区跨源全部低于基线。',
    official:'样本来源：①线上引擎 an 同源历史（bake_pack + bake_pack_cvm + 赛前锁定归档）1849 场；②D盘365逐帧（eu+asia 全序列）独立重建 1850 场；统一以 D盘赛果文件真值结算，剔除烘焙未开赛伪 0:0。旧 v3（651场×84.2万组 pan_gap 网格）在 3360 场复核：S 仅 54.0%(100场)、A+ 仅 41.5%(212场)，独立 365 源 A+ 仅 19.2%(26场)，pan_gap 跨源口径不可迁移，确认为过拟合。北单 fund 814 场映射后热度偏差全落在 [-3,3)，属赔率反推代理、无独立增量 alpha；结构下盘专区与结构下盘板块仅只读参考，不跨板块耦合。三盘资金过热与结构下盘零改动。',
    tests:[
      ['S · 半一盘 + 中低水 + 不升盘','引擎源 123 场 61.0%/ROI+2.0% · 365源 56 场 60.7%/ROI+1.8%','|p1|∈[0.75,1.0) & water<0.90 & lineUp≤0。两源差 0.3pp；按日 5 折 66.7/63.4/55.6/50/50 全部≥各自基线；近5日实盘 6 场 66.7%。'],
      ['A+ · 次强双通道','引擎源 205 场 56.0% · 365源 152 场 53.7%','S 之外：①|p1|∈[0.75,1.0)（引擎源 143 场 53.1% / 365源 104 场 54.8%）；②lineUp∈[-0.26,-0.05) & water<0.90 & |p1|≥0.5（引擎源 62 场 63.2% / 365源 48 场 51.2%）。'],
      ['A- · 其余弱区','引擎源 1521 场 44.8% · 365源 1642 场 40.7%','S+A+ 合计引擎源 328 场 57.9% / 365源 208 场 55.7%；A- 为观察档，不构成投注建议。'],
      ['上盘弱区 · 三类跨源规避标','引擎源 42.4% · 365源 35.3% · 近5日 31.8%','①上盘超高水 water≥1.0（35.3% / 40.5% / 近5日30.0%）；②浅盘 |p1|∈[0.25,0.5)（44.6% / 30.8% / 31.1%）；③上盘大幅升盘 lineUp≥0.26（24.7% / 43.8%）。三段跨源跨时段全部低于基线，强制 A- 并标「上盘弱区」。']
    ]
  };
  function num(v){if(v==null||v===''||!isFinite(+v))return null;return +v;}
  /* ★ 2026-12-31 v4 上盘弱区（3360场跨源，与 collect_struct_up.py::su_trap 逐字同源）。 */
  function _suTrap(r){
    var w=num(r&&r.water);if(w==null)w=num(r&&r.h1);
    var hc=num(r&&r.p1);if(hc==null)hc=num(r&&r.hcap);
    var ahc=hc==null?null:Math.abs(hc),lu=num(r&&r.lineUp);
    return (w!=null&&w>=1.0)||(ahc!=null&&ahc>=0.25&&ahc<0.5)||(lu!=null&&lu>=0.26);
  }
  /* ★ 2026-12-31 v4 上盘赢盘标准只读复算（与 collect_struct_up.py::su_grade 逐字同源）。 */
  function _suGrade(r){
    var w=num(r&&r.water);if(w==null)w=num(r&&r.h1);
    var hc=num(r&&r.p1);if(hc==null)hc=num(r&&r.hcap);
    var ahc=hc==null?null:Math.abs(hc),lu=num(r&&r.lineUp);
    if(ahc==null||w==null||lu==null)return 'A-';
    if(_suTrap(r))return 'A-';
    if(ahc>=0.75&&ahc<1.0&&w<0.90&&lu<=0)return 'S';
    if((ahc>=0.75&&ahc<1.0)||(lu>=-0.26&&lu<=-0.05&&w<0.90&&ahc>=0.5))return 'A+';
    return 'A-';
  }
  /* ★ 2026-12-29 v4 开赛即锁定：已锁定场次直接采用开赛时刻锁定的 lockGrade，
     赛后只回填赛果/结算，绝不以开赛后盘口或后续规则变化改写分析结果。 */
  function _suGradeOf(r){
    if(r&&r.locked&&(r.lockGrade==='S'||r.lockGrade==='A+'||r.lockGrade==='A-'))return r.lockGrade;
    return _suGrade(r);
  }
  function _suKickMs(r){
    var d=String(r&&r.day||''),t=String(r&&r.time||'').slice(-5);
    if(!/^\d{8}$/.test(d)||!/^\d{2}:\d{2}$/.test(t))return 0;
    return new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T'+t+':00').getTime();
  }
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function f2(v){return v==null?'—':(+v).toFixed(2);}
  function pct(v){return v==null?'—':(v>0?'+':'')+(v*100).toFixed(1)+'%';}
  function lineText(h){if(h==null)return '—';var a=Math.abs(h);return (h>0?'主让 ':'客让 ')+a.toFixed(2).replace(/0$/,'');}
  function kickParts(m){
    try{if(typeof heatKick==='function'){var k=heatKick(m);if(k&&k.day&&k.time)return {day:String(k.day),time:String(k.time)};}}catch(e){}
    var d=String(m.day||m._day||''),t=String(m.time||m.match_time||m.kickoff||'').slice(-5);
    return {day:d,time:t};
  }
  function kickMs(m){
    var k=kickParts(m),d=k.day,t=k.time;
    if(!/^\d{8}$/.test(d)||!/^\d{2}:\d{2}$/.test(t))return 0;
    return new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T'+t+':00').getTime();
  }
  function analyze(m){
    var a=m.analysis||(typeof packAnalysis==='function'?packAnalysis(m.tid):null)||{};
    var p1=num(a.p1),h1=num(a.h1),a0=num(a.a0),h0=num(a.h0),hcap=num(a.grade_hcap_a),water=num(a.grade_water_a);
    if(hcap==null||Math.abs(hcap)<1e-9||p1==null||h1==null||a0==null||h0==null)return null;
    if(water==null)water=h1;
    var dp=+(p1-a0).toFixed(3),dh=+(h1-h0).toFixed(3),home=hcap>0,lineUp=+(home?dp:-dp).toFixed(3);
    var o0h=num(a.o0h),o1h=num(a.o1h),o0a=num(a.o0a),o1a=num(a.o1a);
    var dph=(o0h&&o1h&&o0h>1&&o1h>1)?1/o1h-1/o0h:null;
    var dpa=(o0a&&o1a&&o0a>1&&o1a>1)?1/o1a-1/o0a:null;
    var d=home?dph:dpa,dpup=d==null?null:+d.toFixed(4),tags=[];
    if(lineUp>=.05&&dh<=-.05)tags.push('升盘降水');
    if(lineUp<=-.05&&dh>=.05)tags.push('降盘升水');
    if(dpup!=null&&dpup>=.03)tags.push('欧赔上盘变热');
    if(dpup!=null&&dpup<=-.03)tags.push('欧赔上盘变冷');
    if(Math.abs(hcap)<.5&&water>=.95)tags.push('浅盘高水');
    if(!tags.length)return null;
    var kp=kickParts(m);
    return {tid:String(m.tid||''),day:kp.day,time:kp.time,
      league:m.league||'—',home:m.home||'—',away:m.away||'—',state:String(m.state),
      p1:p1,h1:h1,water:water,a0:a0,h0:h0,dp:dp,dh:dh,lineUp:lineUp,dPup:dpup,
      upperHome:home,upperTeam:home?(m.home||'主队'):(m.away||'客队'),tags:tags,score:tags.length,
      pg:num(a.pan_gap),p1:p1,h1:h1,water:water,hcap:hcap,dp:dp,dh:dh,lineUp:lineUp,dPup:dpup,
      grade:_suGrade({pg:num(a.pan_gap),lineUp:lineUp,dh:dh,water:water,p1:p1,h1:h1}),
      pan_predict:a.pan_predict||'—',dirCode:a.dirCode||'—',tier:a.tier!=null?a.tier:(a.grade_tier||'—'),
      kickMs:kickMs(m)};
  }
  function liveRows(){
    var ms=typeof MATCHES!=='undefined'?MATCHES:[],now=Date.now(),out=[],seen={};
    function fromArchive(r){
      var key=String(r.day||'')+'|'+String(r.tid||'');if(seen[key]||String(r.state)!=='0')return null;
      // 归档行时间已是明确赛期，禁止再走 heatKick 的主看板推断，避免跨日候选被误判为已开赛。
      var ad=String(r.day||''),at=String(r.time||'').slice(-5),km=0;
      if(/^\d{8}$/.test(ad)&&/^\d{2}:\d{2}$/.test(at))km=new Date(ad.slice(0,4)+'-'+ad.slice(4,6)+'-'+ad.slice(6,8)+'T'+at+':00').getTime();
      if(km&&km<=now)return null;
      seen[key]=1;
      var x={tid:String(r.tid||''),day:String(r.day||''),time:String(r.time||''),grade:'A-',league:r.league||'—',home:r.home||'—',away:r.away||'—',state:'0',p1:num(r.p1),h1:num(r.h1),water:num(r.water)!=null?num(r.water):num(r.h1),hcap:num(r.hcap),a0:num(r.a0),h0:num(r.h0),dp:num(r.dp),dh:num(r.dh),lineUp:num(r.lineUp),dPup:num(r.dPup),upperHome:!!r.upperHome,upperTeam:r.upperTeam||'—',oddsSource:r.oddsSource||'',tags:r.tags||[],score:r.score||0,pg:num(r.pg),pan_predict:r.pan_predict||'—',dirCode:r.dirCode||'—',tier:r.tier||'—',kickMs:km};
      x.grade=_suGrade(x);return x;
    }
    // 独立实时包优先：全量未开赛候选，不受主看板日期筛选影响。
    if(window.__SU_LIVE__&&Array.isArray(window.__SU_LIVE__.rows))window.__SU_LIVE__.rows.forEach(function(r){var x=fromArchive(r);if(x)out.push(x);});
    // 再合并主看板当前实时分析，覆盖独立包两次采集之间的新变化。
    for(var i=0;i<ms.length;i++){
      var m=ms[i];if(String(m.state)!=='0')continue;
      var r=analyze(m);if(!r)continue;
      var key=r.day+'|'+r.tid;if(seen[key])continue;
      if(r.kickMs&&r.kickMs<=now)continue;
      seen[key]=1;out.push(r);
    }
    // 独立包尚未到位时，才用历史档中的未开赛条目兜底。
    if(!out.length&&window.__SU_HIST__&&Array.isArray(window.__SU_HIST__.rows))window.__SU_HIST__.rows.forEach(function(r){var x=fromArchive(r);if(x)out.push(x);});
    var gr={S:0,'A+':1,'A-':2};out.sort(function(a,b){return ((a.kickMs||9e15)-(b.kickMs||9e15))||(gr[a.grade||'A-']-gr[b.grade||'A-'])||b.score-a.score||String(a.tid).localeCompare(String(b.tid));});
    return out;
  }
  function dayTime(r){
    var d=String(r&&r.day||''),t=String(r&&r.time||'').slice(-5);
    return /^\d{8}$/.test(d)?(d.slice(4,6)+'-'+d.slice(6,8)+' '+t):(t||'—');
  }
  function tagHtml(tags){
    return tags.map(function(t){var c=t==='升盘降水'?'#f59e0b':t==='降盘升水'?'#38bdf8':t==='欧赔上盘变热'?'#fb7185':t==='欧赔上盘变冷'?'#34d399':'#a78bfa';return '<span style="display:inline-block;padding:2px 6px;margin:2px 3px 2px 0;border:1px solid '+c+';border-radius:6px;color:'+c+';font-size:10.5px;white-space:nowrap">'+esc(t)+'</span>';}).join('');
  }
  /* ★ 2026-12-30 v5：开赛前1分钟全欧赔复核锁档留痕（只读展示，不改写 v4 S/A+/A- 判定） */
  function lockHtml(r){
    if(!r||!r.locked)return '<span style="color:var(--mut)">回溯</span>';
    var basis=r.lockBasis==='prekick_1m'?'T-1分欧赔复核':(r.lockBasis==='prekick_1m_fallback'?'T-1分兜底':'开赛锁');
    var a=r.euAudit||{},v=a.verdict||'',c=v==='欧赔一致偏冷'?'#fb7185':v==='欧赔一致偏热'?'#34d399':v==='欧赔分歧'?'#a78bfa':v?'#94a3b8':'';
    var s=(a.meanPp==null?'':(' '+(a.meanPp>0?'+':'')+(+a.meanPp).toFixed(1)+'pp'));
    return '<span style="color:#34d399;font-weight:700">'+esc(basis)+'</span>'
      +(r.lockFrameAt?'<div style="font-size:9.5px;color:var(--mut)">'+esc(String(r.lockFrameAt).slice(11,16))+'截止 '+esc(String(a.cutoff||'').slice(8,12))+'</div>':'')
      +(v?'<div style="font-size:9.5px;color:'+c+'">'+esc(v)+esc(s)+'</div>':'');
  }
  function rowHtml(r){
    return '<tr onclick="closeStructUp();if(typeof jumpToMatch===\'function\')jumpToMatch(\''+esc(r.tid)+'\')" style="cursor:pointer">'
      +'<td style="white-space:nowrap">'+esc(dayTime(r))+'</td><td style="font-weight:800;color:'+(r.grade==='S'?'#f59e0b':r.grade==='A+'?'#60a5fa':'#94a3b8')+'">'+esc(r.grade||'A-')+(_suTrap(r)?'<span style="display:block;font-size:9.5px;color:#fda4af">上盘弱区</span>':'')+'</td><td>'+esc(r.league)+'</td>'
      +'<td><b>'+esc(r.home)+'</b> <span style="color:var(--mut)">vs</span> '+esc(r.away)+'</td>'
      +'<td style="color:#fb7185;font-weight:700;white-space:nowrap">'+esc(r.upperTeam)+'</td>'
      +'<td style="white-space:nowrap">'+lineText(r.p1)+'</td><td>'+f2(r.water)+'</td>'
      +'<td style="white-space:nowrap">lineUp '+(r.lineUp>0?'+':'')+f2(r.lineUp)+'<br>dh '+(r.dh>0?'+':'')+f2(r.dh)+'</td>'
      +'<td style="white-space:nowrap">'+pct(r.dPup)+(r.oddsSource?'<br><span style="font-size:9.5px;color:var(--mut)">'+esc(r.oddsSource)+'</span>':'')+'</td><td>'+tagHtml(r.tags)+'</td><td style="font-weight:800">'+r.score+'</td></tr>';
  }
  function emptyRow(cols,text){return '<tr><td colspan="'+cols+'" style="padding:18px;text-align:center;color:var(--mut)">'+esc(text)+'</td></tr>';}
  function ensureModal(){
    var m=document.getElementById('structUpModal');if(m)return m;
    m=document.createElement('div');m.className='modal';m.id='structUpModal';
    m.innerHTML='<div class="mbox" style="max-width:1240px;position:relative">'
      +'<button class="xclose" onclick="closeStructUp()" style="position:absolute;right:8px;top:8px;z-index:2">关闭</button>'
      +'<h2 style="color:#fb7185">结构上盘 <span style="font-size:11px;color:var(--mut);font-weight:400">独立观察 · 不触碰结构下盘与三盘资金过热</span></h2>'
      +'<div id="structUpContent"></div></div>';
    document.body.appendChild(m);return m;
  }
  function mountBtn(){
    var tbr=document.querySelector('.tbr');if(!tbr||document.getElementById('btnStructUp'))return;
    var b=document.createElement('button');b.type='button';b.id='btnStructUp';b.className='sec';
    b.textContent='结构上盘 · 0';b.onclick=openStructUp;tbr.appendChild(b);refreshBtn();
  }
  function refreshBtn(){
    var b=document.getElementById('btnStructUp');if(!b)return;
    var rows=liveRows(),n=rows.length,c={S:0,'A+':0,'A-':0};rows.forEach(function(r){c[r.grade||'A-']=(c[r.grade||'A-']||0)+1;});b.textContent='结构上盘 · '+n;b.title='S '+c.S+' / A+ '+c['A+']+' / A- '+c['A-']+'；上盘打出分档';
  }
  function calibrationHtml(){
    var h='<div style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--card2)">'
      +'<div style="font-weight:800;color:#fbbf24">上盘赢盘 S/A+/A- 标准：让球方赢盘为命中，走盘不计命中分母</div>'
      +'<div style="font-size:12px;margin-top:4px">独立已结算 <b>'+CALIB.n+'</b> 场（'+CALIB.range+'）；全量基线 '+CALIB.baseline+'。标定：'+CALIB.train+'；时间外：'+CALIB.holdout+'。</div>'
      +'<div style="font-size:12px;margin-top:4px">结论：'+CALIB.conclusion+'</div>'
      +'<div style="font-size:11.5px;margin-top:4px;color:var(--mut)">'+esc(CALIB.official)+'</div>'
      +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:6px;margin-top:8px">'
      +CALIB.tests.map(function(x){return '<div style="font-size:11.5px;border-top:1px solid var(--line);padding-top:5px"><b>'+esc(x[0])+'</b>：'+esc(x[1])+'<br><span style="color:var(--mut)">'+esc(x[2])+'</span></div>';}).join('')+'</div></div>';
    h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0"><span style="padding:4px 9px;border-radius:7px;background:#7c2d12;color:#fed7aa;font-size:12px">S：|p1|∈[0.75,1.0) 半一/一球 + 上盘水&lt;0.90 + lineUp≤0（两源 61.0% / 60.7%）</span><span style="padding:4px 9px;border-radius:7px;background:#1e3a5f;color:#bfdbfe;font-size:12px">A+：S外 ①|p1|∈[0.75,1.0) ②lineUp∈[-0.26,-0.05)+水&lt;0.90+盘深≥0.5（两源 56.0% / 53.7%）</span><span style="padding:4px 9px;border-radius:7px;background:#334155;color:#cbd5e1;font-size:12px">A-：其余（观察档）</span><span style="padding:4px 9px;border-radius:7px;background:#4c0519;color:#fda4af;font-size:12px">上盘弱区：水≥1.0 或 浅盘[0.25,0.5) 或 lineUp≥0.26 → 强制 A-（365源仅 35.3%）</span></div>';
    h+='<div style="font-size:11px;color:var(--mut);line-height:1.7">★ 2026-12-31 v4 大样本复盘纠错：旧 v3 用 651 场 × 84.2 万组 pan_gap 窄区间网格标出「S 83.8% / A+ 61.0%」，在 3360 场独立已结算（引擎同源 1849 + D盘365逐帧 1850）上实测只有 <b>S 54.0% / A+ 41.5%</b>（A+ 低于 44.4% 基线，365独立源 A+ 仅 19.2%）—— pan_gap 两源口径不可迁移，属于过拟合，已废弃为分档主轴。<br>★ v4 改用跨源口径自洽的三物理量（盘深 |p1|、上盘水位 water、上盘盘口变化 lineUp），S 两源 <b>61.0% / 60.7%</b>、A+ 两源 <b>56.0% / 53.7%</b>，三类弱区明确规避；北单 fund 为赔率反推热度代理，无独立增量 alpha，不硬凑。<br>★ 锁档链不变：开赛前1分钟四路欧赔复核留痕 + T-1分硬截止，已锁定档永不回刷，赛果只读回填；历史表同时给出「原锁定档」与「v4只读复算」双口径。未开赛候选不进历史表。结构下盘 / 三盘资金过热板块零改动。</div>';
    h+=liveStatHtml();
    return h;
  }
  function statOf(a){
    var w=0,l=0,p=0,pl=0,n=0;
    for(var i=0;i<a.length;i++){var s=a[i].settle;if(!s)continue;n++;if(s.u>0)w++;else if(s.u<0)l++;else p++;pl+=(+s.pl||0);}
    return {n:n,w:w,l:l,p:p,rate:(w+l)?(100*w/(w+l)).toFixed(1):'—',roi:n?(100*pl/n).toFixed(1):'—'};
  }
  function liveStatHtml(){
    var out=liveStatBody();
    return '<div id="suLiveStat" style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--card2);margin-top:9px">'+out+'</div>';
  }
  function liveStatBody(){
    var rows=(window.__SU_HIST__&&window.__SU_HIST__.rows)||[];
    var settled=rows.filter(function(r){return r.settle;});
    var g={S:[],'A+':[],'A-':[]},g4={S:[],'A+':[],'A-':[]};
    rows.forEach(function(r){
      var x=_suGradeOf(r);g[x]=g[x]||[];g[x].push(r);
      var y=r.v4Grade||_suGrade(r);g4[y]=g4[y]||[];g4[y].push(r);
    });
    var out='<div style="font-weight:800;color:#34d399">线上归档实盘 · 上盘赢盘命中率（走盘不计命中分母）</div>';
    out+='<div style="font-size:12px;margin-top:4px">共 '+rows.length+' 场已登记，其中 '+settled.length+' 场有赛果结算。已锁定档永不回刷，以下为双口径对照：</div>';
    out+='<div style="font-size:11.5px;margin-top:7px;color:var(--mut)">① 赛前锁定原档（历史留痕，含 v3 及以前锁定档）</div>';
    out+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px;margin-top:4px">';
    ['S','A+','A-'].forEach(function(k){var s=statOf(g[k]||[]);out+='<div style="font-size:11.5px;border-top:1px solid var(--line);padding-top:5px"><b style="color:'+(k==='S'?'#f59e0b':k==='A+'?'#60a5fa':'#94a3b8')+'">'+k+'</b>：'+s.n+' 场 · '+s.w+'胜'+s.l+'负'+s.p+'走 · 命中 '+s.rate+'% · ROI '+(s.roi>0?'+':'')+s.roi+'%</div>';});
    out+='</div>';
    out+='<div style="font-size:11.5px;margin-top:8px;color:#67e8f9">② v4 标准只读复算（同批赛前锁定帧特征，不改写 lockGrade 留痕）</div>';
    out+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px;margin-top:4px">';
    ['S','A+','A-'].forEach(function(k){var s=statOf(g4[k]||[]);out+='<div style="font-size:11.5px;border-top:1px solid var(--line);padding-top:5px"><b style="color:'+(k==='S'?'#f59e0b':k==='A+'?'#60a5fa':'#94a3b8')+'">'+k+'</b>：'+s.n+' 场 · '+s.w+'胜'+s.l+'负'+s.p+'走 · 命中 '+s.rate+'% · ROI '+(s.roi>0?'+':'')+s.roi+'%</div>';});
    out+='</div>';
    var trap=rows.filter(function(r){return _suTrap(r)&&r.settle;}),ts=statOf(trap);
    out+='<div style="font-size:11.5px;margin-top:6px;color:#fda4af">v4 上盘弱区（水≥1.0 或 浅盘[0.25,0.5) 或 lineUp≥0.26，已强制 A-）：'+ts.n+' 场 · '+ts.w+'胜'+ts.l+'负'+ts.p+'走 · 命中 '+ts.rate+'% · ROI '+(ts.roi>0?'+':'')+ts.roi+'% —— 此形态上盘打不出，规避。</div>';
    return out;
  }
  function renderLive(){
    var rows=liveRows(),top=rows.slice(0,12),gc={S:0,'A+':0,'A-':0};rows.forEach(function(r){gc[r.grade||'A-']++;});var h='<div style="font-weight:800;font-size:14px;margin:12px 0 5px;color:#fb7185">未开赛上盘候选（'+rows.length+' 场：S '+gc.S+' / A+ '+gc['A+']+' / A- '+gc['A-']+'，按开赛时间升序，展示前 12）</div>';
    h+='<div style="overflow-x:auto;border:1px solid var(--line);border-radius:9px"><table style="width:100%;border-collapse:collapse;font-size:11.5px;white-space:nowrap"><thead><tr style="background:var(--card2);color:var(--mut)"><th>开赛</th><th>档位</th><th>联赛</th><th>对阵</th><th>上盘方向</th><th>盘口</th><th>上盘水</th><th>盘路</th><th>欧赔变化</th><th>结构标签</th><th>评分</th></tr></thead><tbody>';
    h+=top.length?top.map(rowHtml).join(''):emptyRow(11,'当前没有符合上盘分档的未开赛场次');h+='</tbody></table></div>';
    h+='<p style="font-size:11px;color:var(--mut);line-height:1.7">方向按实际让球方计算：主让看主赔/主盘，客让看客赔且盘口变化取反。档位按 v4 3360 场跨源大样本标定的 S/A+/A- 只读复算（盘深 |p1|、上盘水位 water、上盘盘口变化 lineUp）；命中「上盘弱区」形态的场次一律 A- 并标注，规避；标签只是书籍方法论中的盘口结构记录，不是下注信号；点击行可定位主看板。</p>';
    return h;
  }
  function historyHtml(){
    var D=window.__SU_HIST__||{},rows=D.rows||[],days=D.days||[];
    var h='<div id="suHistTitle" style="font-weight:800;font-size:14px;margin:14px 0 5px;color:#38bdf8">赛前锁定 / 完赛上盘分档历史（'+rows.length+' 场）</div>';
    h+='<div style="margin-bottom:6px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'
      +'<label style="font-size:12px;color:var(--mut)">日期 <input id="suHistDay" type="date" style="margin-left:5px" onchange="filterSuHistory()"></label>'
      +'<label style="font-size:12px;color:var(--mut)">等级 <select id="suHistGrade" style="margin-left:5px" onchange="filterSuHistory()"><option value="">全部</option><option value="S">S</option><option value="A+">A+</option><option value="A-">A-</option><option value="弱区">上盘弱区</option></select></label>'
      +'<span id="suHistCount" style="font-size:11px;color:var(--mut)"></span></div>';
    h+='<div style="overflow-x:auto;border:1px solid var(--line);border-radius:9px"><table style="width:100%;border-collapse:collapse;font-size:11.5px;white-space:nowrap"><thead><tr style="background:var(--card2);color:var(--mut)"><th>赛期</th><th>档位</th><th title="结构标签命中数（标签评分）">评分</th><th>联赛</th><th>对阵</th><th>上盘方向</th><th>盘口/水</th><th>标签</th><th>锁定</th><th>赛果</th><th>上盘结算</th></tr></thead><tbody id="suHistBody"></tbody></table></div>';
    h+='<p style="font-size:11px;color:var(--mut);line-height:1.7">★ <b>开赛前1分钟复核锁档</b>（2026-12-30 v5，判据 2026-12-31 v4）：在 T-1 分截止前汇总四路欧赔变化（主引擎 o0→o1、coLive 多公司、365逐帧、竞彩/北单官方欧赔），以严格早于开赛前60秒的末帧按 v4 阈值重算并锁定 S/A+/A-；开赛前最后1分钟与开赛后的任何盘口/赔率一律不进分析，赛果与结算只读回填。欧赔一致偏冷/偏热/分歧只是复核警示留痕，不擅自改写 S/A+/A- 阈值。未开赛场次只在「未开赛上盘候选」展示，不进历史；历史已锁定档永不回刷，保留 origGrade/origSettle 审计并另列 v4Grade 只读复算。来源：'+esc(D.source||'struct_up_hist.js')+'</p>';
    return h;
  }
  window.filterSuHistory=function(){
    var dv=document.getElementById('suHistDay'),gv=document.getElementById('suHistGrade'),body=document.getElementById('suHistBody');if(!body)return;
    var v=dv?dv.value:'',g=gv?gv.value:'';
    var all=(window.__SU_HIST__&&window.__SU_HIST__.rows)||[],rows=all;
    if(v)rows=rows.filter(function(r){return String(r.day||'')===v.replace(/-/g,'');});
    if(g==='弱区')rows=rows.filter(function(r){return _suTrap(r);});
    else if(g)rows=rows.filter(function(r){return _suGradeOf(r)===g;});
    var now=Date.now();
    body.innerHTML=rows.length?rows.slice().reverse().map(function(r){
      var s=r.settle,km=_suKickMs(r),started=km>0&&km<=now;
      var res=r.hs==null?(started?'<span style="color:var(--mut)">待赛果</span>':'—'):r.hs+' : '+r.as_;
      var gr=_suGradeOf(r);
      var settle=s?(s.label+(s.pl==null?' <span style="color:var(--mut)">仅方向·无水位</span>':' <span style="color:'+(s.pl>=0?'#34d399':'#fb7185')+'">'+(s.pl>=0?'+':'')+(s.pl*100).toFixed(1)+'%</span>')):(started?'<span style="color:var(--mut)">待结算</span>':'—');
      return '<tr data-su-key="'+esc(r.key||'')+'"><td>'+esc(r.day||'—')+' '+esc(r.time||'')+'</td><td style="font-weight:800;color:'+(gr==='S'?'#f59e0b':gr==='A+'?'#60a5fa':'#94a3b8')+'">'+esc(gr)+(_suTrap(r)?'<span style="font-size:9px;color:#fda4af"> 弱区</span>':'')+(r.v4Grade&&r.v4Grade!==gr?'<span style="font-size:9px;color:#67e8f9"> v4:'+esc(r.v4Grade)+'</span>':'')+(r.origGrade&&r.origGrade!==gr?'<span style="font-size:9px;color:var(--mut)"> 原'+esc(r.origGrade)+'</span>':'')+'</td><td style="text-align:center;font-weight:700;color:#fbbf24">'+(r.score==null?'—':esc(r.score))+'</td><td>'+esc(r.league)+'</td><td>'+esc(r.home)+' vs '+esc(r.away)+'</td><td style="color:#fb7185">'+esc(r.upperTeam||'—')+'</td><td>'+lineText(r.p1)+' / '+f2(r.h1)+'</td><td>'+tagHtml(r.tags||[])+'</td><td>'+lockHtml(r)+'</td><td>'+res+'</td><td>'+settle+'</td></tr>';
    }).join(''):emptyRow(11,(v||g)?'该筛选条件下暂无上盘分档历史':'暂无上盘分档历史');
    var c=document.getElementById('suHistCount');if(c)c.textContent='显示 '+rows.length+' 场';
    var t=document.getElementById('suHistTitle');if(t)t.textContent='赛前锁定 / 完赛上盘赢盘分档历史（'+all.length+' 场）';
  };
  function refreshLiveStat(){var e=document.getElementById('suLiveStat');if(e)e.innerHTML=liveStatBody();}
  function loadHist(){
    if(window.__SU_HIST__){window.filterSuHistory();refreshLiveStat();return;}
    var s=document.createElement('script');s.src='struct_up_hist.js?v='+Date.now();
    s.onload=function(){window.filterSuHistory();refreshLiveStat();};s.onerror=function(){var b=document.getElementById('suHistBody');if(b)b.innerHTML=emptyRow(10,'历史文件读取失败');};
    document.head.appendChild(s);
  }
  window.openStructUp=function(){
    var m=ensureModal(),rows=liveRows();
    document.getElementById('structUpContent').innerHTML=calibrationHtml()+renderLive()+historyHtml();
    m.classList.add('show');loadHist();refreshBtn();
  };
  window.closeStructUp=function(){var m=document.getElementById('structUpModal');if(m)m.classList.remove('show');};
  document.addEventListener('DOMContentLoaded',function(){mountBtn();setTimeout(mountBtn,300);});
  setInterval(function(){refreshBtn();var m=document.getElementById('structUpModal');if(m&&m.classList.contains('show'))window.openStructUp();},60000);
})();
