(function () {
'use strict';
const RT = window.RT, h = RT.h;

function calc(p) {
  if (!(p.wc > 0) || !(p.rho > 0) || !(p.pct > 0 && p.pct <= 100)) return { error: 'Enter the water capacity, density and fill percentage.' };
  if (!isFinite(p.tare) || p.tare < 0) return { error: 'Enter the tare weight (empty cylinder).' };
  const byVol = p.pct / 100 * p.wc * p.rho;
  let limit = byVol, governs = 'the ' + p.pct + '% volume rule';
  if (p.marked > 0 && p.marked < byVol) { limit = p.marked; governs = 'the marked maximum fill'; }
  const out = { byVol: byVol, limit: limit, governs: governs, grossLimit: p.tare + limit };
  if (isFinite(p.gross) && p.gross > 0) {
    out.net = p.gross - p.tare;
    out.remaining = limit - out.net;
    out.pctFull = out.net / limit * 100;
  }
  return out;
}
RT.recoverCalc = calc;

const DEF = { ref: 'R410A', rho: '', wc: '', tare: '', marked: '', pct: '80', gross: '' };

function view() {
  const s = RT.data.settings.rec = Object.assign({}, DEF, RT.data.settings.rec || {});
  const node = h('div');
  const out = h('div');
  const ids = RT.ORDER.filter(function (id) { return RT.REF[id].rhoL20; });
  function rhoOf() {
    const manual = RT.num(s.rho);
    if (s.ref === 'other') return manual;
    return RT.REF[s.ref].rhoL20;
  }
  function draw() {
    const r = calc({ wc: RT.num(s.wc), rho: rhoOf(), tare: RT.num(s.tare), marked: RT.num(s.marked), pct: RT.num(s.pct), gross: RT.num(s.gross) });
    if (r.error) { out.replaceChildren(h('div', { class: 'notice' }, r.error)); return; }
    const kids = [h('div', { class: 'card' },
      h('div', { class: 'muted' }, 'Maximum refrigerant in this cylinder'),
      h('div', { class: 'big' }, RT.fmt(r.limit, 2) + ' kg'),
      h('div', { class: 'small muted' }, 'Set by ' + r.governs + '. Volume rule alone gives ' + RT.fmt(r.byVol, 2) + ' kg.'),
      RT.kv('Stop filling at a scale reading of', RT.fmt(r.grossLimit, 2) + ' kg gross'))];
    if (r.net != null) {
      const over = r.remaining < 0, near = r.pctFull >= 90;
      kids.push(h('div', { class: 'card', style: 'border-color:' + (over ? 'var(--bad)' : near ? 'var(--warn)' : 'var(--ok)') },
        RT.kv('Refrigerant in the cylinder now', RT.fmt(r.net, 2) + ' kg'),
        RT.kv('Room left', over ? 'NONE, over by ' + RT.fmt(-r.remaining, 2) + ' kg' : RT.fmt(r.remaining, 2) + ' kg'),
        h('div', { class: 'bar', style: 'margin:8px 0' }, h('i', { style: 'width:' + Math.max(0, Math.min(100, r.pctFull)) + '%;background:' + (over ? 'var(--bad)' : near ? 'var(--warn)' : 'var(--acc)') })),
        h('div', { class: over ? 'st-bad' : near ? 'st-warn' : 'muted' }, over ? 'Over the limit. Stop recovering into this cylinder.' : near ? 'Nearly full. Use another cylinder.' : RT.fmt(r.pctFull, 0) + '% of the safe fill used.')));
    }
    const refd = RT.REF[s.ref];
    if (refd && (refd.cls === 'A3' || refd.cls === 'A2L')) kids.push(h('div', { class: 'notice' }, refd.id + ' is flammable. Use recovery equipment and cylinders rated for it, and follow the flammable refrigerant procedures.'));
    if (s.ref === 'R744' || s.ref === 'R717') kids.push(h('div', { class: 'notice' }, s.ref + ' needs specialist cylinders and procedures. This simple volume rule is not suitable.'));
    out.replaceChildren.apply(out, kids);
  }
  function ni(key, label, hint) { return RT.field(label, RT.numInput(s[key], function (v) { s[key] = v; RT.save(); draw(); }), hint); }
  const rhoField = h('div');
  function drawRho() {
    rhoField.replaceChildren(s.ref === 'other'
      ? ni('rho', 'Liquid density (kg per litre)', 'From the supplier data sheet')
      : h('p', { class: 'small muted' }, 'Liquid density used: ' + RT.fmt(RT.REF[s.ref].rhoL20, 3) + ' kg/L at 20 °C.'));
  }
  node.append(
    h('p', { class: 'muted' }, 'Find the most you can put in a recovery cylinder and when to stop on the scales. The cylinder marking always has the final say.'),
    RT.field('Refrigerant', RT.select(RT.refOptions(ids).concat([{ v: 'other', l: 'Other (enter density)' }]), s.ref, function (e) { s.ref = e.target.value; RT.save(); drawRho(); draw(); })),
    rhoField,
    h('div', { class: 'row' }, ni('wc', 'Water capacity WC (L or kg)', 'Stamped on the cylinder'), ni('tare', 'Tare weight TW (kg)', 'Empty weight')),
    h('div', { class: 'row' }, ni('marked', 'Marked max fill (kg)', 'Optional'), ni('pct', 'Fill limit (% volume)')),
    ni('gross', 'Scale reading now (kg gross)', 'Optional, cylinder with contents'),
    out,
    h('div', { class: 'card small muted' }, 'The 80% rule leaves room for the liquid to expand as it warms. Never mix refrigerants in one cylinder. Check the cylinder is in test date and the right type for the gas.'));
  drawRho();
  draw();
  return { title: 'Recovery cylinder', node: node };
}
RT.views.recover = view;
})();
