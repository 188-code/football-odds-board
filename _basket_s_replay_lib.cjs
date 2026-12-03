/* 篮球 S级复盘核心（只读）：从D盘三盘原始帧 + CVM权威赛果逐场重建S级证据。
   被 _basket_tier_engine.cjs v19 与独立报告共用；不改方向/结算/阈值。 */
'use strict';
const fs = require('fs');
const path = require('path');
const YG = require('./_basket_tray_feature_lib.cjs');
const SNAP = 'D:/北单竞彩数据/篮球/快照流水';
const B365 = 'D:/北单竞彩数据/篮球/b365';

const norm2 = (h, a) => { const ph = 1 / h, pa = 1 / a, s = ph + pa; return [ph / s, pa / s]; };
const P = (h, a, strong) => norm2(h, a)[strong === 'home' ? 0 : 1] * 100;
const toTs = iso => { const t = new Date(iso).getTime(); return Number.isFinite(t) ? t : null; };
const r2 = v => v == null ? null : Math.round(v * 100) / 100;
const oddFor = x => {
  const eu = x.odds && x.odds.euMnl, jc = x.odds && x.odds.jcMnl;
  const src = x.mainSrc || x.heatSrc, side = x.pickSide;
  if (src === '365独赢' && eu && eu[side]) return +eu[side];
  if (src === '竞彩独赢' && jc && jc[side]) return +jc[side];
  if (eu && eu[side]) return +eu[side];
  if (jc && jc[side]) return +jc[side];
  if (side === x.hot && x.odds) return +x.odds.strong;
  return x.strongOdds;
};

function build(items, opts) {
  const result = opts.result || {};
  const feat = opts.feat || YG.buildFeatureMap();
  const S = (items || []).filter(x => x.triGrade === 'S');
  const ids = new Set(S.map(x => String(x.id)));
  const raw = {};
  for (const id of ids) raw[id] = { jc: [], eu: [], bd: [], b3: [] };
  if (fs.existsSync(SNAP)) {
    for (const f of fs.readdirSync(SNAP).filter(x => x.endsWith('.jsonl')).sort()) {
      for (const line of fs.readFileSync(path.join(SNAP, f), 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let o; try { o = JSON.parse(line); } catch (e) { continue; }
        const id = String(o.id || ''); if (!ids.has(id) || o.kind !== 'poll') continue;
        const t = toTs(o.observed_at); if (!t) continue;
        const q = o.quote || {};
        const rec = { t, iso: o.observed_at, file: f, eligible: o.analysisEligible,
                      line: q.line != null ? +q.line : null, h: +(q.home || 0), a: +(q.away || 0) };
        if (o.source === 'jc' && o.market === 'mnl' && q.home && q.away) raw[id].jc.push(rec);
        else if (o.source === 'eu' && o.market === 'mnl' && q.home && q.away) raw[id].eu.push(rec);
        else if (o.source === 'bd' && o.market === 'sfgg' && q.home && q.away) raw[id].bd.push(rec);
      }
    }
  }
  if (fs.existsSync(B365)) {
    for (const f of fs.readdirSync(B365).filter(x => x.endsWith('.jsonl')).sort()) {
      for (const line of fs.readFileSync(path.join(B365, f), 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let o; try { o = JSON.parse(line); } catch (e) { continue; }
        const id = String(o.id || ''); if (!ids.has(id) || o.kind !== 'poll') continue;
        const t = toTs(o.observed_at); if (!t) continue;
        const m = (o.quote || {}).b365 && (o.quote || {}).b365.mnl;
        if (m && m.home && m.away) raw[id].b3.push({ t, iso: o.observed_at, file: f, h: +m.home, a: +m.away });
      }
    }
  }

  const rows = [];
  for (const x of S) {
    const id = String(x.id), f = feat.get(id) || {};
    const kick = x.kickTs ? x.kickTs * 1000 : (f.kickTs || null);
    const pre = arr => arr.filter(v => !kick || v.t < kick).sort((a, b) => a.t - b.t);
    const jc = pre(raw[id].jc), eu = pre(raw[id].eu), bd = pre(raw[id].bd), b3 = pre(raw[id].b3);
    const strong = f.strong || x.hot;
    const last = arr => arr.length ? arr[arr.length - 1] : null;
    const lj = last(jc), le = last(eu), lb = last(bd), l3 = last(b3);
    const euPlate = eu.length >= 2 ? eu : b3.length >= 2 ? b3 : jc;
    const fe = euPlate[0], fc = last(euPlate);
    const pOpen = fe ? r2(P(fe.h, fe.a, strong)) : null;
    const pClose = fc ? r2(P(fc.h, fc.a, strong)) : null;
    const drift = pOpen != null && pClose != null ? r2(pClose - pOpen) : null;
    const jcClose = lj ? r2(P(lj.h, lj.a, strong)) : null;
    const devJc = jcClose != null && pClose != null ? r2(jcClose - pClose) : null;
    const bdWater = lb ? (strong === 'home' ? lb.h : lb.a) : null;
    const src365 = eu.length >= 2 ? 'D盘eu' : b3.length >= 2 ? 't7bb' : 'jcOnly';
    const rv = result[id + ':mnl'] || {};
    const productResult = x.mnlResult || null;
    const hardIssues = [], warnings = [];
    if (src365 !== x.ygSrc365) hardIssues.push('365源不符');
    if (pClose != null && x.ygP365Close != null && Math.abs(pClose - x.ygP365Close) > 0.5) hardIssues.push('p365close偏差');
    if (drift != null && x.ygDrift365 != null && Math.abs(drift - x.ygDrift365) > 0.5) hardIssues.push('drift偏差');
    if (bdWater != null && x.ygBdWater != null && Math.abs(bdWater - x.ygBdWater) > 0.05) hardIssues.push('北单水位偏差');
    if (rv.verified === true && productResult && rv.result !== productResult) hardIssues.push('赛果不符');
    if (kick && euPlate.length && euPlate[euPlate.length - 1].t >= kick) hardIssues.push('赛后帧泄漏');
    const gapMin = kick && fc ? Math.round((kick - fc.t) / 60000) : null;
    if (gapMin != null && gapMin > 120) warnings.push('临盘帧缺口' + gapMin + '分钟');
    const set = x.mnlWin === 'hit' || x.mnlWin === 'miss';
    let mech;
    if (hardIssues.length) mech = '数据/配对需修正';
    else if (!set) mech = '待结算';
    else if (x.mnlWin === 'hit') mech = x.ygSignal === 'barca' ? '巴萨信号兑现' : '高热站对面兑现';
    else if (bdWater != null && bdWater >= 1.8 && bdWater < 1.9) mech = '未中·北单水位临界1.80~1.90';
    else if (devJc != null && devJc >= 3) mech = '未中·竞彩较365超买强队但未触发规避';
    else if (x.ygSignal === 'barca') mech = '未中·巴萨信号失效(强队真赢)';
    else mech = '未中·高热站对面失效(强队真赢)';
    rows.push({
      id, day: x.day, name: x.home + ' vs ' + x.away, tier: x.tier, signal: x.ygSignal, src365,
      frames: { jc: jc.length, eu: eu.length, bd: bd.length, t7: b3.length },
      raw: {
        jcLast: lj && { iso: lj.iso, home: lj.h, away: lj.a, strongP: jcClose, eligible: lj.eligible },
        euLast: le && { iso: le.iso, home: le.h, away: le.a, strongP: r2(P(le.h, le.a, strong)), eligible: le.eligible },
        bdLast: lb && { iso: lb.iso, home: lb.h, away: lb.a, line: lb.line, strongWater: bdWater, eligible: lb.eligible },
        t7Last: l3 && { iso: l3.iso, home: l3.h, away: l3.a, strongP: r2(P(l3.h, l3.a, strong)) },
        pOpen, pClose, drift, devJc, gapMin
      },
      product: { p365close: x.ygP365Close, drift365: x.ygDrift365, bdWater: x.ygBdWater, pick: x.pickSide,
                 heatFade: x.heatFade, odds: oddFor(x), mnlWin: x.mnlWin, mnlResult: productResult, score: x.mnlScore },
      authority: { verified: rv.verified === true, result: rv.result || null, score: rv.score || null, src: rv.src || null },
      hardIssues, warnings, mech
    });
  }
  const hit = rows.filter(x => x.product.mnlWin === 'hit');
  const miss = rows.filter(x => x.product.mnlWin === 'miss');
  const summary = {
    sTotal: rows.length, settled: hit.length + miss.length, hit: hit.length, miss: miss.length,
    hardIssueRows: rows.filter(x => x.hardIssues.length).length,
    hardIssueCodes: rows.reduce((o, x) => { for (const c of x.hardIssues) o[c] = (o[c] || 0) + 1; return o; }, {}),
    warningRows: rows.filter(x => x.warnings.length).length,
    warningCodes: rows.reduce((o, x) => { for (const c of x.warnings) o[c] = (o[c] || 0) + 1; return o; }, {}),
    hitMech: hit.reduce((o, x) => (o[x.mech] = (o[x.mech] || 0) + 1, o), {}),
    missMech: miss.reduce((o, x) => (o[x.mech] = (o[x.mech] || 0) + 1, o), {}),
    pending: rows.filter(x => !x.product.mnlWin).map(x => x.id),
    frameCoverage: { jc: rows.filter(x => x.frames.jc > 0).length, eu: rows.filter(x => x.frames.eu > 0).length,
                     bd: rows.filter(x => x.frames.bd > 0).length, t7: rows.filter(x => x.frames.t7 > 0).length },
    honest: '复盘只诊断：①数据/配对错可修正；②方向判错不得回刷历史命中率，也不能事后改阈值。D盘eu/bd逐帧在采集器标 analysisEligible=false，属近似参考；北单sfgg为让分盘，不冒充第三独赢源。'
  };
  return { version: 'basket_s_replay_v1_20261204', summary, rows };
}

module.exports = { build };
