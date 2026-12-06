(function () {
'use strict';
const RT = window.RT, h = RT.h;

RT.bandSH = function (k) { return k < 4 ? 'L' : k > 12 ? 'H' : 'N'; };
RT.bandSC = function (k) { return k < 2 ? 'L' : k > 10 ? 'H' : 'N'; };

RT.superSub = function (p) {
  const out = {};
  if (isFinite(p.ps) && isFinite(p.ts)) {
    const pa = RT.toBarAbs(p.ps, p.unit);
    out.tsatS = RT.pToT(p.ref, pa, 'dew');
    out.sh = p.ts - out.tsatS;
  }
  if (isFinite(p.pd) && isFinite(p.tl)) {
    const pa = RT.toBarAbs(p.pd, p.unit);
    out.tsatD = RT.pToT(p.ref, pa, 'bub');
    out.sc = out.tsatD - p.tl;
  }
  return out;
};
// Fixed metering device target superheat, rule of thumb from wet bulb and outdoor dry bulb (degrees C in, K out)
RT.targetSH = function (wbC, dbC) {
  const wbF = wbC * 9 / 5 + 32, dbF = dbC * 9 / 5 + 32;
  return ((3 * wbF - 80 - dbF) / 2) * 5 / 9;
};

const DEF = { ref: 'R410A', unit: 'barg', ps: '', ts: '', pd: '', tl: '', wb: '', db: '', msh: '' };

function view() {
  const s = RT.data.settings.sh = Object.assign({}, DEF, RT.data.settings.sh || {});
  const node = h('div');
  const out = h('div');
  const ids = RT.ORDER.filter(function (id) { return RT.REF[id].pt; });
  function badge(band) { return band === 'N' ? RT.badge('ok', 'Typical') : band === 'L' ? RT.badge('warn', 'Low') : RT.badge('warn', 'High'); }
  function draw() {
    const r = RT.superSub({ ref: s.ref, unit: s.unit, ps: RT.num(s.ps), ts: RT.num(s.ts), pd: RT.num(s.pd), tl: RT.num(s.tl) });
    const kids = [];
    const card = h('div', { class: 'card' });
    if (r.sh != null) {
      if (!isFinite(r.sh)) card.append(h('p', { class: 'st-bad' }, 'Suction pressure is outside the table range for ' + s.ref + '.'));
      else card.append(h('div', { class: 'muted' }, 'Superheat'), h('div', { class: 'big' }, RT.fmt(r.sh, 1) + ' K', badge(RT.bandSH(r.sh))),
        h('div', { class: 'small muted' }, 'Evaporating (dew point) ' + RT.fmt(r.tsatS, 1) + ' °C, line ' + RT.fmt(RT.num(s.ts), 1) + ' °C'));
    }
    if (r.sc != null) {
      if (!isFinite(r.sc)) card.append(h('p', { class: 'st-bad' }, 'Liquid pressure is outside the table range for ' + s.ref + '.'));
      else card.append(h('div', { class: 'muted', style: 'margin-top:12px' }, 'Subcooling'), h('div', { class: 'big' }, RT.fmt(r.sc, 1) + ' K', badge(RT.bandSC(r.sc))),
        h('div', { class: 'small muted' }, 'Condensing (bubble point) ' + RT.fmt(r.tsatD, 1) + ' °C, liquid ' + RT.fmt(RT.num(s.tl), 1) + ' °C'));
    }
    if (!card.children.length) card.append(h('p', { class: 'muted', style: 'margin:0' }, 'Enter the suction pressure and line temperature for superheat, and the liquid pressure and liquid line temperature for subcooling.'));
    kids.push(card);
    const wb = RT.num(s.wb), db = RT.num(s.db);
    if (isFinite(wb) && isFinite(db)) {
      const t = RT.targetSH(wb, db);
      const msh = r.sh;
      const lines = [h('div', { class: 'muted' }, 'Target superheat, fixed metering device'), h('div', { class: 'big' }, RT.fmt(Math.max(t, 0), 1) + ' K')];
      if (t < 4) lines.push(h('p', { class: 'small', style: 'margin:6px 0 0' }, 'The formula gives a very low or negative target for these conditions. Charge by the maker’s data or by weight, and do not run the unit in conditions outside its chart.'));
      if (isFinite(msh) && isFinite(t)) lines.push(h('p', { class: 'small', style: 'margin:6px 0 0' }, 'Measured ' + RT.fmt(msh, 1) + ' K is ' + RT.fmt(Math.abs(msh - t), 1) + ' K ' + (msh > t ? 'above' : 'below') + ' target. ' + (msh > t ? 'Looks undercharged or restricted.' : 'Looks overcharged or has too much flow.')));
      kids.push(h('div', { class: 'card' }, lines));
    }
    out.replaceChildren.apply(out, kids);
  }
  function ni(key, label, hint) { return RT.field(label, RT.numInput(s[key], function (v) { s[key] = v; RT.save(); draw(); }), hint); }
  node.append(
    h('p', { class: 'muted' }, 'Work out superheat and subcooling from gauge and thermometer readings when you do not have the digital kit. Blends use the dew point for superheat and the bubble point for subcooling.'),
    RT.field('Refrigerant', RT.select(RT.refOptions(ids), s.ref, function (e) { s.ref = e.target.value; RT.save(); draw(); })),
    RT.field('Gauge units', RT.select(RT.P_UNITS, s.unit, function (e) { s.unit = e.target.value; RT.save(); draw(); })),
    h('h3', null, 'Superheat'),
    h('div', { class: 'row' }, ni('ps', 'Suction pressure'), ni('ts', 'Suction line temp (°C)', 'Near the bulb or compressor')),
    h('h3', null, 'Subcooling'),
    h('div', { class: 'row' }, ni('pd', 'Liquid line pressure'), ni('tl', 'Liquid line temp (°C)')),
    out,
    h('div', { class: 'card' },
      h('h3', { style: 'margin-top:0' }, 'Fixed metering devices (optional)'),
      h('p', { class: 'small muted' }, 'Piston or capillary systems have no set superheat. Many engineers use target superheat = (3 x indoor wet bulb - 80 - outdoor dry bulb) / 2, worked in °F. This is a rule of thumb for air conditioning, so use the maker’s chart if you have it.'),
      h('div', { class: 'row' }, ni('wb', 'Indoor wet bulb (°C)'), ni('db', 'Outdoor dry bulb (°C)'))),
    h('div', { class: 'card small muted' }, 'Typical bands used here: superheat 4 to 12 K, subcooling 2 to 10 K. Targets depend on the machine, so follow the maker’s figures when you have them.'));
  draw();
  return { title: 'Superheat and subcooling', node: node };
}
RT.views.sh = view;
})();
