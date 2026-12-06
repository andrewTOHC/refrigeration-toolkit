(function () {
'use strict';
const RT = window.RT, h = RT.h;

const CLS = {
  A1: 'A1: lower toxicity, no flame propagation',
  A2L: 'A2L: lower toxicity, mildly flammable',
  A3: 'A3: lower toxicity, highly flammable',
  B2L: 'B2L: higher toxicity, mildly flammable'
};
const FG = { yes: 'Yes, F-gas leak check and record rules apply', no: 'Not an F-gas', check: 'Unsaturated HFC, check the current rules' };

RT.tToP = function (ref, t, which) {
  const pt = RT.REF[ref].pt;
  if (!pt) return NaN;
  const arr = which === 'bub' ? pt.bub : pt.dew;
  const xs = arr.map(function (_, i) { return pt.t0 + i; });
  return RT.interp(xs, arr, t);
};
RT.pToT = function (ref, p, which) {
  const pt = RT.REF[ref].pt;
  if (!pt) return NaN;
  const arr = which === 'bub' ? pt.bub : pt.dew;
  if (p < arr[0] || p > arr[arr.length - 1]) return NaN;
  for (let i = 0; i < arr.length - 1; i++) {
    if (p >= arr[i] && p <= arr[i + 1]) return pt.t0 + i + (p - arr[i]) / (arr[i + 1] - arr[i]);
  }
  return NaN;
};

function view() {
  const s = RT.data.settings.gas = Object.assign({ ref: 'R134a', mode: 'tp', unit: 'g', val: '', kg: '' }, RT.data.settings.gas || {});
  const node = h('div');
  const body = h('div');
  function draw() {
    const r = RT.REF[s.ref];
    const kids = [];
    const g25 = r.p25 != null ? r.p25 - RT.ATM : null;
    kids.push(h('div', { class: 'card' },
      h('div', { style: 'font-size:20px;font-weight:600' }, r.id, RT.badge(r.cls === 'A1' ? 'ok' : r.cls === 'A2L' ? 'warn' : 'bad', r.cls)),
      h('div', { class: 'muted' }, r.kind),
      RT.kv('Safety class', CLS[r.cls]),
      RT.kv('GWP (F-gas Regulation values)', r.gwp),
      RT.kv('Ozone depletion (ODP)', r.odp),
      RT.kv('Temperature glide', r.glide > 0.3 ? 'about ' + RT.fmt(r.glide, 1) + ' K' : 'negligible'),
      RT.kv('Oil', r.oil),
      g25 != null ? RT.kv('Pressure at 25 °C', RT.fmt(g25, 1) + ' bar g (' + RT.fmt(r.p25, 1) + ' abs)') : null,
      RT.kv('F-gas rules', FG[r.fgas]),
      h('p', { class: 'small', style: 'margin:8px 0 0' }, 'Typical use: ' + r.use + '.'),
      h('p', { class: 'small', style: 'margin:4px 0 0' }, r.note)));

    if (r.pt) {
      const blend = r.glide > 0.3;
      const resHolder = h('div');
      const unitLabel = s.unit === 'g' ? 'bar g' : 'bar abs';
      function res() {
        const v = RT.num(s.val);
        if (!isFinite(v)) { resHolder.replaceChildren(h('p', { class: 'muted' }, 'Enter a value.')); return; }
        if (s.mode === 'tp') {
          const d = RT.tToP(s.ref, v, 'dew'), b = RT.tToP(s.ref, v, 'bub');
          if (!isFinite(d)) { resHolder.replaceChildren(h('p', { class: 'st-bad' }, 'Outside the table range for ' + r.id + '.')); return; }
          const conv = function (x) { return s.unit === 'g' ? x - RT.ATM : x; };
          resHolder.replaceChildren(
            RT.kv(blend ? 'Dew point pressure (vapour side)' : 'Saturation pressure', RT.fmt(conv(d), 2) + ' ' + unitLabel),
            blend ? RT.kv('Bubble point pressure (liquid side)', RT.fmt(conv(b), 2) + ' ' + unitLabel) : h('span'));
        } else {
          const pabs = s.unit === 'g' ? v + RT.ATM : v;
          const d = RT.pToT(s.ref, pabs, 'dew'), b = RT.pToT(s.ref, pabs, 'bub');
          if (!isFinite(d)) { resHolder.replaceChildren(h('p', { class: 'st-bad' }, 'Outside the table range for ' + r.id + '.')); return; }
          resHolder.replaceChildren(
            RT.kv(blend ? 'Dew point (use for superheat)' : 'Saturation temperature', RT.fmt(d, 1) + ' °C'),
            blend ? RT.kv('Bubble point (use for subcooling)', RT.fmt(b, 1) + ' °C') : h('span'));
        }
      }
      kids.push(h('div', { class: 'card' },
        h('h3', { style: 'margin-top:0' }, 'Pressure and temperature'),
        RT.seg([{ v: 'tp', l: 'Temp to pressure' }, { v: 'pt', l: 'Pressure to temp' }], s.mode, function (v) { s.mode = v; s.val = ''; RT.save(); draw(); }),
        h('div', { style: 'height:10px' }),
        RT.seg([{ v: 'g', l: 'bar g' }, { v: 'a', l: 'bar abs' }], s.unit, function (v) { s.unit = v; RT.save(); draw(); }),
        h('div', { style: 'height:10px' }),
        RT.field(s.mode === 'tp' ? 'Temperature (°C)' : 'Pressure (' + unitLabel + ')', RT.numInput(s.val, function (v) { s.val = v; RT.save(); res(); })),
        resHolder,
        h('p', { class: 'small muted', style: 'margin:8px 0 0' }, 'A backup for when the Testo is not to hand. Readings from tables, not a live instrument.' + (r.calc ? ' For ' + r.id + ' the table is calculated from the component gases, so it may differ slightly from the maker data.' : ''))));
      res();
    } else {
      kids.push(h('div', { class: 'card muted' }, 'No pressure and temperature data for ' + r.id + ' in this app.'));
    }

    const co = h('div');
    function coRes() {
      const kg = RT.num(s.kg);
      if (!(kg > 0)) { co.replaceChildren(h('p', { class: 'muted' }, 'Enter a charge.')); return; }
      const t = RT.co2e(s.ref, kg);
      const rule = RT.leakRule({ ref: s.ref, kg: kg, hermetic: false, detector: false });
      co.replaceChildren(RT.kv('CO2e', RT.fmt(t, 2) + ' tonnes'), h('p', { class: 'small', style: 'margin:8px 0 0' }, rule.note));
    }
    kids.push(h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, 'CO2e of a charge'),
      RT.field('Charge (kg)', RT.numInput(s.kg, function (v) { s.kg = v; RT.save(); coRes(); })), co));
    coRes();
    body.replaceChildren.apply(body, kids);
  }
  node.append(RT.field('Refrigerant', RT.select(RT.refOptions(RT.ORDER), s.ref, function (e) { s.ref = e.target.value; s.val = ''; RT.save(); draw(); })), body);
  draw();
  return { title: 'Gas and oil reference', node: node };
}
RT.views.gas = view;
})();
