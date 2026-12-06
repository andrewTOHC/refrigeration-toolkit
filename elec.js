(function () {
'use strict';
const RT = window.RT, h = RT.h;

RT.threePhase = function (v, i, pf, rla) {
  const kw = Math.sqrt(3) * v * i * pf / 1000;
  return { kw: kw, kva: Math.sqrt(3) * v * i / 1000, pct: isFinite(rla) && rla > 0 ? i / rla * 100 : NaN };
};
RT.imbalance = function (a) {
  const vals = a.filter(isFinite);
  if (vals.length < 3) return NaN;
  const avg = (vals[0] + vals[1] + vals[2]) / 3;
  const dev = Math.max(Math.abs(vals[0] - avg), Math.abs(vals[1] - avg), Math.abs(vals[2] - avg));
  return dev / avg * 100;
};
RT.single = function (cs, cr, sr) {
  const sum = cs + cr;
  const diff = Math.abs(sr - sum);
  return { sum: sum, diff: diff, pct: diff / sr * 100 };
};
RT.capCheck = function (rated, measured, type, tol) {
  const dev = (measured - rated) / rated * 100;
  const lo = type === 'start' ? 0 : -tol, hi = type === 'start' ? 20 : tol;
  return { dev: dev, ok: dev >= lo && dev <= hi, lo: lo, hi: hi };
};
RT.megger = function (mohm) {
  if (mohm >= 5) return ['ok', 'Good'];
  if (mohm >= 1) return ['warn', 'Acceptable, keep an eye on it'];
  if (mohm >= 0.5) return ['bad', 'Poor, motor suspect'];
  return ['bad', 'Fail, do not run it'];
};

const DEF = { v: '400', i: '', pf: '0.85', rla: '', v1: '', v2: '', v3: '', i1: '', i2: '', i3: '', wt: 'single', r1: '', r2: '', r3: '', ir: '', irv: '500', cr: '', cm: '', ct: 'run', ctol: '6' };

function view() {
  const s = RT.data.settings.elec = Object.assign({}, DEF, RT.data.settings.elec || {});
  const node = h('div');
  function ni(key, label, hint, after) { return RT.field(label, RT.numInput(s[key], function (v) { s[key] = v; RT.save(); after(); }), hint); }
  function msg(kind, text) { return h('p', { class: kind === 'ok' ? 'st-ok' : kind === 'warn' ? 'st-warn' : 'st-bad', style: 'margin:8px 0 0;font-weight:600' }, text); }
  function section(title, fields, out, help) {
    return h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, title), help ? h('p', { class: 'small muted' }, help) : null, fields, out);
  }

  // loading
  const o1 = h('div');
  function r1() {
    const v = RT.num(s.v), i = RT.num(s.i), pf = RT.num(s.pf), rla = RT.num(s.rla);
    if (!isFinite(v) || !isFinite(i)) { o1.replaceChildren(); return; }
    const x = RT.threePhase(v, i, isFinite(pf) ? pf : 0.85, rla);
    const k = [RT.kv('Input power', RT.fmt(x.kw, 2) + ' kW'), RT.kv('Apparent power', RT.fmt(x.kva, 2) + ' kVA')];
    if (isFinite(x.pct)) {
      k.push(RT.kv('Current against rated', RT.fmt(x.pct, 0) + '%'));
      k.push(x.pct > 110 ? msg('bad', 'Overloaded. Look for high head pressure, low voltage or a mechanical fault.') : x.pct < 50 ? msg('warn', 'Lightly loaded. Could be low charge, a restriction, a weak compressor or a light load.') : msg('ok', 'Current is in a normal range.'));
    }
    o1.replaceChildren.apply(o1, k);
  }
  node.append(section('Three-phase motor loading', h('div', null,
    h('div', { class: 'row' }, ni('v', 'Line voltage (V)', '', r1), ni('i', 'Current (A)', 'Average of the phases', r1)),
    h('div', { class: 'row' }, ni('pf', 'Power factor', 'Assume 0.85 if unknown', r1), ni('rla', 'Rated current RLA (A)', 'Nameplate', r1))), o1));

  // imbalance
  const o2 = h('div');
  function r2() {
    const v = RT.imbalance([RT.num(s.v1), RT.num(s.v2), RT.num(s.v3)]);
    const c = RT.imbalance([RT.num(s.i1), RT.num(s.i2), RT.num(s.i3)]);
    const k = [];
    if (isFinite(v)) {
      k.push(RT.kv('Voltage imbalance', RT.fmt(v, 1) + '%'));
      k.push(v > 5 ? msg('bad', 'Too high. Do not run the motor. Fix the supply.') : v > 2 ? msg('warn', 'High. Investigate the supply, connections and other loads.') : msg('ok', 'Voltage imbalance is acceptable.'));
    }
    if (isFinite(c)) {
      k.push(RT.kv('Current imbalance', RT.fmt(c, 1) + '%'));
      k.push(c > 10 ? msg('bad', 'High. A phase imbalance, a loose connection or a winding fault is likely.') : msg('ok', 'Current imbalance is acceptable.'));
    }
    o2.replaceChildren.apply(o2, k);
  }
  node.append(section('Voltage and current imbalance', h('div', null,
    h('div', { class: 'row' }, ni('v1', 'V L1-L2', '', r2), ni('v2', 'V L2-L3', '', r2), ni('v3', 'V L3-L1', '', r2)),
    h('div', { class: 'row' }, ni('i1', 'A L1', '', r2), ni('i2', 'A L2', '', r2), ni('i3', 'A L3', '', r2))), o2,
    'Imbalance is the largest deviation from the average, as a percentage of the average. Current imbalance is typically several times the voltage imbalance.'));

  // windings
  const o3 = h('div'), wf = h('div');
  function r3() {
    const a = RT.num(s.r1), b = RT.num(s.r2), c = RT.num(s.r3);
    const k = [];
    if (s.wt === 'single') {
      if ([a, b, c].every(isFinite)) {
        const x = RT.single(a, b, c);
        k.push(RT.kv('Common-start plus common-run', RT.fmt(x.sum, 2) + ' ohm'), RT.kv('Start-run measured', RT.fmt(c, 2) + ' ohm'));
        k.push(x.pct <= 5 ? msg('ok', 'Windings add up. No open circuit between them.') : msg('bad', 'Readings do not add up. Check your leads and the terminal marking, or the windings are faulty.'));
      }
    } else if ([a, b, c].every(isFinite)) {
      const avg = (a + b + c) / 3;
      const dev = Math.max(Math.abs(a - avg), Math.abs(b - avg), Math.abs(c - avg)) / avg * 100;
      k.push(RT.kv('Largest deviation from average', RT.fmt(dev, 1) + '%'));
      k.push(dev <= 5 ? msg('ok', 'Windings are balanced.') : msg('bad', 'Windings are unbalanced. Suspect a shorted turn or a bad connection.'));
    }
    o3.replaceChildren.apply(o3, k);
  }
  function drawW() {
    wf.replaceChildren(s.wt === 'single'
      ? h('div', { class: 'row' }, ni('r1', 'Common-start (ohm)', '', r3), ni('r2', 'Common-run (ohm)', '', r3), ni('r3', 'Start-run (ohm)', '', r3))
      : h('div', { class: 'row' }, ni('r1', 'U-V (ohm)', '', r3), ni('r2', 'V-W (ohm)', '', r3), ni('r3', 'W-U (ohm)', '', r3)));
  }
  drawW(); r3();
  node.append(section('Winding resistance', h('div', null,
    RT.field('Motor', RT.select([{ v: 'single', l: 'Single phase compressor' }, { v: 'three', l: 'Three phase motor' }], s.wt, function (e) { s.wt = e.target.value; RT.save(); drawW(); r3(); })), wf), o3,
    'Isolate and discharge first. These are very low resistances, so use a meter that reads to 0.1 ohm or better and check the lead resistance.'));

  // insulation
  const o4 = h('div');
  function r4() {
    const m = RT.num(s.ir);
    if (!isFinite(m)) { o4.replaceChildren(); return; }
    const x = RT.megger(m);
    o4.replaceChildren(msg(x[0], x[1]));
  }
  node.append(section('Insulation resistance', h('div', null, h('div', { class: 'row' }, ni('ir', 'Reading (megohm)', 'To earth, motor leads disconnected', r4), ni('irv', 'Test voltage (V DC)', '500 V for 400 V motors', r4))), o4,
    'Rule of thumb bands, so check the compressor maker’s figure. Never apply a megger to a hermetic compressor while it is under vacuum. Isolate and prove dead first.'));

  // capacitor
  const o5 = h('div');
  function r5() {
    const rated = RT.num(s.cr), m = RT.num(s.cm), tol = RT.num(s.ctol);
    if (!isFinite(rated) || !isFinite(m) || !(rated > 0)) { o5.replaceChildren(); return; }
    const x = RT.capCheck(rated, m, s.ct, isFinite(tol) ? tol : 6);
    o5.replaceChildren(RT.kv('Deviation from rated', RT.fmt(x.dev, 1) + '%'), RT.kv('Allowed', RT.fmt(x.lo, 0) + '% to +' + RT.fmt(x.hi, 0) + '%'), msg(x.ok ? 'ok' : 'bad', x.ok ? 'Capacitor is within tolerance.' : 'Out of tolerance. Replace it with the same value and voltage rating.'));
  }
  node.append(section('Capacitor', h('div', null,
    RT.field('Type', RT.select([{ v: 'run', l: 'Run capacitor' }, { v: 'start', l: 'Start capacitor' }], s.ct, function (e) { s.ct = e.target.value; RT.save(); r5(); })),
    h('div', { class: 'row' }, ni('cr', 'Rated (µF)', '', r5), ni('cm', 'Measured (µF)', '', r5), ni('ctol', 'Tolerance ±%', 'Run caps', r5))), o5,
    'Discharge the capacitor safely through a resistor before touching it, then measure with a meter that has a capacitance range. Run capacitors are usually ±6% or ±5%, and start capacitors typically 0 to +20%.'));
  r1(); r2(); r4(); r5();
  node.append(h('div', { class: 'card small muted' }, 'These checks help you decide what to test next. Work on live electrical equipment only if you are competent and authorised, and follow your isolation and lock-off procedure.'));
  return { title: 'Electrical checks', node: node };
}
RT.views.elec = view;
})();
