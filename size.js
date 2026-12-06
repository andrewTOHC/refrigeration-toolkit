(function () {
'use strict';
const RT = window.RT, h = RT.h;

const IMPERIAL = [
  ['1/4"', 6.35, 0.76], ['3/8"', 9.525, 0.81], ['1/2"', 12.7, 0.81], ['5/8"', 15.875, 0.89], ['3/4"', 19.05, 0.89],
  ['7/8"', 22.225, 1.14], ['1-1/8"', 28.575, 1.27], ['1-3/8"', 34.925, 1.4], ['1-5/8"', 41.275, 1.52],
  ['2-1/8"', 53.975, 1.78], ['2-5/8"', 66.675, 2.03], ['3-1/8"', 79.375, 2.29]
];
const METRIC = [
  ['10 mm', 10, 1], ['12 mm', 12, 1], ['15 mm', 15, 1], ['16 mm', 16, 1], ['18 mm', 18, 1], ['22 mm', 22, 1],
  ['28 mm', 28, 1.5], ['35 mm', 35, 1.5], ['42 mm', 42, 1.5], ['54 mm', 54, 2], ['64 mm', 64, 2], ['76.1 mm', 76.1, 2]
];

function calc(p) {
  const R = RT.REF[p.ref];
  if (!R || !R.size) return { error: 'No property data for that refrigerant.' };
  const tb = R.size;
  const nums = ['kw', 'tev', 'tcond', 'sub', 'minPct', 'leq', 'maxdT', 'vmin', 'vmax'];
  for (let i = 0; i < nums.length; i++) if (!isFinite(p[nums[i]])) return { error: 'Fill in every box with a number.' };
  if (p.kw <= 0 || p.leq <= 0 || p.minPct <= 0 || p.minPct > 100) return { error: 'Capacity and length must be above zero, and minimum load between 1 and 100 percent.' };
  if (p.tcond <= p.tev) return { error: 'Condensing temperature must be higher than evaporating temperature.' };
  const rho = RT.interp(tb.T, tb.rho, p.tev);
  const mu = RT.interp(tb.T, tb.mu, p.tev);
  const dTdP = RT.interp(tb.T, tb.dTdP, p.tev);
  const hv = RT.interp(tb.T, tb.hv, p.tev);
  const hl = RT.interp(tb.T, tb.hl, p.tcond - p.sub);
  if (![rho, mu, dTdP, hv, hl].every(isFinite)) {
    return { error: 'Temperatures are outside the data range for ' + p.ref + ' (' + tb.T[0] + ' to ' + tb.T[tb.T.length - 1] + ' °C).' };
  }
  const effect = hv - hl;
  if (!(effect > 0)) return { error: 'Those temperatures give no refrigerating effect. Check the inputs.' };
  const mdot = p.kw * 1000 / effect;
  const list = (p.std === 'metric' ? METRIC : IMPERIAL).map(function (t) {
    const id = (t[1] - 2 * t[2]) / 1000;
    const A = Math.PI * id * id / 4;
    const vfull = mdot / (rho * A);
    const vmin = vfull * p.minPct / 100;
    const Re = rho * vfull * id / mu;
    const rel = 0.0000015 / id;
    const f = Re < 2300 ? 64 / Re : 0.25 / Math.pow(Math.log10(rel / 3.7 + 5.74 / Math.pow(Re, 0.9)), 2);
    const dP = f * (p.leq / id) * rho * vfull * vfull / 2;
    const dT = dP * dTdP;
    const slow = vmin < p.vmin, fast = vfull > p.vmax, high = dT > p.maxdT;
    return { label: t[0], od: t[1], id: id * 1000, idm: id, vfull: vfull, vmin: vmin, dT: dT, dP: dP, slow: slow, fast: fast, high: high, ok: !slow && !fast && !high };
  }).sort(function (a, b) { return a.id - b.id; });

  const single = list.filter(function (r) { return r.ok; })[0] || null;
  let dbl = null, dblNote = '';
  if (!single) {
    const a = list.filter(function (r) { return !r.slow; }).slice(-1)[0] || null;
    // A = the largest size that still gives the minimum velocity at minimum load
    const req = list.filter(function (r) { return !r.fast && !r.high; })[0] || null;
    if (!a) dblNote = 'Even the smallest size is too slow at minimum load. Reduce the turndown or accept a lower minimum velocity.';
    else if (!req) dblNote = 'No single size meets the pressure drop and velocity limits. Shorten the line, allow more drop or split the load.';
    else if (a.id >= req.id) dblNote = '';
    else {
      const target = Math.pow(req.id, 2.5);
      const b = list.filter(function (r) { return Math.pow(a.id, 2.5) + Math.pow(r.id, 2.5) >= target; })[0] || null;
      if (b) {
        const area = Math.PI / 4 * (a.idm * a.idm + b.idm * b.idm);
        dbl = { a: a, b: b, vfull: mdot / (rho * area) };
      } else dblNote = 'Could not find a second pipe size. Check the inputs.';
    }
  }
  return { mdot: mdot, effect: effect, rho: rho, rows: list, single: single, dbl: dbl, dblNote: dblNote };
}
RT.sizeCalc = calc;

const DEF = { ref: 'R134a', kw: '10', tev: '0', tcond: '40', sub: '3', minPct: '50', leq: '15', maxdT: '1', line: 'riser', vmin: '5', vmax: '20', std: 'imperial' };

function view() {
  const s = RT.data.settings.size = Object.assign({}, DEF, RT.data.settings.size || {});
  const node = h('div');
  const out = h('div');
  let vminInput;
  function P() {
    return { ref: s.ref, kw: RT.num(s.kw), tev: RT.num(s.tev), tcond: RT.num(s.tcond), sub: RT.num(s.sub), minPct: RT.num(s.minPct), leq: RT.num(s.leq), maxdT: RT.num(s.maxdT), vmin: RT.num(s.vmin), vmax: RT.num(s.vmax), std: s.std };
  }
  function ni(key, label, hint) {
    return RT.field(label, RT.numInput(s[key], function (v) { s[key] = v; RT.save(); draw(); }), hint);
  }
  function draw() {
    const r = calc(P());
    if (r.error) { out.replaceChildren(h('div', { class: 'notice' }, r.error)); return; }
    const kids = [];
    kids.push(h('div', { class: 'card' },
      RT.kv('Mass flow at full load', RT.fmt(r.mdot * 3600, 1) + ' kg/h'),
      RT.kv('Refrigerating effect', RT.fmt(r.effect / 1000, 1) + ' kJ/kg'),
      RT.kv('Suction vapour density', RT.fmt(r.rho, 2) + ' kg/m³')));
    if (r.single) {
      kids.push(h('div', { class: 'card', style: 'border-color:var(--ok)' },
        h('div', { class: 'muted' }, 'Single ' + (s.line === 'riser' ? 'riser' : 'line') + ' that meets all limits'),
        h('div', { class: 'big st-ok' }, r.single.label + ' (ID ' + RT.fmt(r.single.id, 1) + ' mm)'),
        h('div', { class: 'small' }, 'Full load ' + RT.fmt(r.single.vfull, 1) + ' m/s, minimum load ' + RT.fmt(r.single.vmin, 1) + ' m/s, drop ' + RT.fmt(r.single.dT, 2) + ' K.')));
    } else if (r.dbl) {
      kids.push(h('div', { class: 'card', style: 'border-color:var(--warn)' },
        h('div', { class: 'muted' }, 'No single size meets every limit. A double riser is suggested'),
        h('div', { class: 'big st-warn' }, 'A ' + r.dbl.a.label + ' + B ' + r.dbl.b.label),
        h('div', { class: 'small' }, 'A alone carries minimum load at ' + RT.fmt(r.dbl.a.vmin, 1) + ' m/s. With B open, combined full load velocity is about ' + RT.fmt(r.dbl.vfull, 1) + ' m/s. Fit an oil trap at the foot of B. This is an approximation, so check with the compressor or tube maker data.')));
    } else {
      kids.push(h('div', { class: 'notice' }, r.dblNote || 'No size meets all the limits. Look at the table and adjust the inputs.'));
    }
    const tbl = h('table', null,
      h('tr', null, h('th', null, 'Size'), h('th', null, 'ID mm'), h('th', null, 'Full m/s'), h('th', null, 'Min m/s'), h('th', null, 'Drop K'), h('th', null, 'Result')));
    r.rows.forEach(function (x) {
      const res = x.ok ? h('span', { class: 'st-ok' }, 'OK') : h('span', { class: 'st-bad' }, [x.slow ? 'slow' : '', x.fast ? 'fast' : '', x.high ? 'drop' : ''].filter(Boolean).join(' '));
      tbl.append(h('tr', { class: x === r.single ? 'hl' : '' }, h('td', null, x.label), h('td', null, RT.fmt(x.id, 1)), h('td', null, RT.fmt(x.vfull, 1)), h('td', null, RT.fmt(x.vmin, 1)), h('td', null, RT.fmt(x.dT, 2)), h('td', null, res)));
    });
    kids.push(h('div', { class: 'card', style: 'overflow-x:auto' }, tbl,
      h('p', { class: 'small muted', style: 'margin:8px 0 0' }, 'slow: below the minimum velocity at minimum load (oil may not return). fast: above the maximum velocity. drop: saturation temperature drop above your limit over the equivalent length.')));
    out.replaceChildren.apply(out, kids);
  }
  node.append(
    h('p', { class: 'muted' }, 'Suction line sizing for oil return. Full load capacity, how far it turns down, and the line length decide whether one riser works or you need two.'),
    RT.field('Refrigerant', RT.select(RT.refOptions(RT.SIZING), s.ref, function (e) { s.ref = e.target.value; RT.save(); draw(); })),
    h('div', { class: 'row' }, ni('kw', 'Cooling capacity (kW)'), ni('minPct', 'Minimum load (% of full)')),
    h('div', { class: 'row' }, ni('tev', 'Evaporating (°C)'), ni('tcond', 'Condensing (°C)')),
    h('div', { class: 'row' }, ni('sub', 'Liquid subcooling (K)'), ni('leq', 'Equivalent length (m)', 'Straight length plus fittings')),
    RT.field('Line type', RT.select([{ v: 'riser', l: 'Vertical suction riser' }, { v: 'horiz', l: 'Horizontal suction line' }], s.line, function (e) {
      s.line = e.target.value;
      s.vmin = s.line === 'riser' ? '5' : '2.5';
      vminInput.value = s.vmin;
      RT.save(); draw();
    })),
    h('div', { class: 'row' },
      RT.field('Min velocity (m/s)', (vminInput = RT.numInput(s.vmin, function (v) { s.vmin = v; RT.save(); draw(); })), 'At minimum load'),
      ni('vmax', 'Max velocity (m/s)', 'At full load')),
    h('div', { class: 'row' }, ni('maxdT', 'Allowed drop (K)', 'Saturation temperature'),
      RT.field('Tube sizes', RT.select([{ v: 'imperial', l: 'Imperial ACR' }, { v: 'metric', l: 'Metric' }], s.std, function (e) { s.std = e.target.value; RT.save(); draw(); }))),
    out,
    h('div', { class: 'card small muted' },
      'Method: mass flow from capacity and refrigerating effect (saturated vapour out of the evaporator, saturated liquid at the subcooled liquid temperature). Velocity on the bore of typical ACR copper. Friction from Darcy-Weisbach with the Swamee-Jain friction factor, converted to a saturation temperature drop. Fittings are covered by the equivalent length you enter. Minimum riser velocity guidance varies by source and tube size, so treat the default as a starting point and check ASHRAE or the compressor maker.'));
  draw();
  return { title: 'Riser and pipe sizing', node: node };
}
RT.views.size = view;
})();
