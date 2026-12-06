(function () {
'use strict';
const RT = window.RT, h = RT.h;

// ---------- pressure helpers shared by other tools ----------
RT.P_UNITS = [
  { v: 'barg', l: 'bar g' }, { v: 'bara', l: 'bar abs' }, { v: 'psig', l: 'psi g' }, { v: 'psia', l: 'psi abs' }, { v: 'kpag', l: 'kPa g' }
];
const PSI = 14.5038;
RT.toBarAbs = function (v, u) {
  switch (u) {
    case 'barg': return v + RT.ATM;
    case 'bara': return v;
    case 'psig': return v / PSI + RT.ATM;
    case 'psia': return v / PSI;
    case 'kpag': return v / 100 + RT.ATM;
  }
  return NaN;
};
RT.fromBarAbs = function (b, u) {
  switch (u) {
    case 'barg': return b - RT.ATM;
    case 'bara': return b;
    case 'psig': return (b - RT.ATM) * PSI;
    case 'psia': return b * PSI;
    case 'kpag': return (b - RT.ATM) * 100;
  }
  return NaN;
};

// ---------- converter ----------
function lin(f) { return { to: function (v) { return v * f; }, from: function (b) { return b / f; } }; }
function U(name, spec) { return Object.assign({ u: name }, spec); }
const CATS = {
  'Power and capacity': [U('kW', lin(1000)), U('W', lin(1)), U('BTU/h', lin(0.29307107)), U('MBH (1000 BTU/h)', lin(293.07107)), U('tons of refrigeration', lin(3516.853)), U('hp', lin(745.7)), U('kcal/h', lin(1.163))],
  'Pressure': [
    U('bar g', { to: function (v) { return v + RT.ATM; }, from: function (b) { return b - RT.ATM; } }),
    U('bar abs', lin(1)),
    U('psi g', { to: function (v) { return v / PSI + RT.ATM; }, from: function (b) { return (b - RT.ATM) * PSI; } }),
    U('psi abs', lin(1 / PSI)),
    U('kPa g', { to: function (v) { return v / 100 + RT.ATM; }, from: function (b) { return (b - RT.ATM) * 100; } }),
    U('kPa abs', lin(0.01)), U('MPa abs', lin(10)), U('inHg abs', lin(0.0338639))
  ],
  'Vacuum (absolute)': [U('microns', lin(0.133322)), U('Pa', lin(1)), U('mbar abs', lin(100)), U('torr or mmHg', lin(133.322)), U('inHg abs', lin(3386.39)), U('kPa abs', lin(1000))],
  'Temperature': [
    U('°C', { to: function (v) { return v + 273.15; }, from: function (b) { return b - 273.15; } }),
    U('°F', { to: function (v) { return (v - 32) * 5 / 9 + 273.15; }, from: function (b) { return (b - 273.15) * 9 / 5 + 32; } }),
    U('K', lin(1))
  ],
  'Temperature difference': [U('K or °C difference', lin(1)), U('°F difference', lin(5 / 9))],
  'Mass': [U('kg', lin(1)), U('g', lin(0.001)), U('lb', lin(0.45359237)), U('oz', lin(0.0283495))],
  'Length': [U('mm', lin(1)), U('cm', lin(10)), U('m', lin(1000)), U('inch', lin(25.4)), U('foot', lin(304.8))],
  'Volume': [U('litre', lin(1)), U('mL', lin(0.001)), U('m³', lin(1000)), U('UK gallon', lin(4.54609)), U('US gallon', lin(3.78541)), U('ft³', lin(28.3168))],
  'Flow': [U('L/s', lin(1)), U('L/min', lin(1 / 60)), U('m³/h', lin(1000 / 3600)), U('m³/s', lin(1000)), U('cfm', lin(0.471947)), U('UK gpm', lin(0.0757682)), U('US gpm', lin(0.0630902))],
  'Energy': [U('kWh', lin(3.6e6)), U('MJ', lin(1e6)), U('kJ', lin(1000)), U('BTU', lin(1055.056)), U('kcal', lin(4186.8))],
  'Velocity': [U('m/s', lin(1)), U('ft/min', lin(0.00508)), U('km/h', lin(1 / 3.6))]
};
RT.convert = function (cat, fromU, value) {
  const list = CATS[cat];
  const f = list.filter(function (x) { return x.u === fromU; })[0];
  const base = f.to(value);
  return list.map(function (x) { return { u: x.u, v: x.from(base) }; });
};
RT.CATS = CATS;
function sig(n) {
  if (!isFinite(n)) return '-';
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e7 || a < 1e-3) return n.toExponential(3);
  return String(parseFloat(n.toPrecision(6)));
}

const PIPES = [
  ['1/4"', '6'], ['3/8"', '10'], ['1/2"', '12'], ['5/8"', '16'], ['3/4"', '19'], ['7/8"', '22'], ['1-1/8"', '28'], ['1-3/8"', '35'], ['1-5/8"', '42'], ['2-1/8"', '54'], ['2-5/8"', '67']
];

function view() {
  const s = RT.data.settings.conv = Object.assign({ cat: 'Power and capacity', unit: 'kW', val: '' }, RT.data.settings.conv || {});
  const node = h('div');
  const body = h('div');
  function draw() {
    if (!CATS[s.cat]) s.cat = 'Power and capacity';
    const units = CATS[s.cat].map(function (x) { return x.u; });
    if (units.indexOf(s.unit) < 0) s.unit = units[0];
    const kids = [];
    kids.push(RT.field('From unit', RT.select(units, s.unit, function (e) { s.unit = e.target.value; RT.save(); draw(); })));
    kids.push(RT.field('Value', RT.numInput(s.val, function (v) { s.val = v; RT.save(); res(); })));
    const out = h('div', { class: 'card' });
    function res() {
      const v = RT.num(s.val);
      if (!isFinite(v)) { out.replaceChildren(h('p', { class: 'muted', style: 'margin:0' }, 'Enter a value.')); return; }
      const rows = RT.convert(s.cat, s.unit, v).map(function (r) { return RT.kv(r.u, sig(r.v)); });
      out.replaceChildren.apply(out, rows);
    }
    kids.push(out);
    body.replaceChildren.apply(body, kids);
    res();
  }
  node.append(
    RT.field('What are you converting', RT.select(Object.keys(CATS), s.cat, function (e) { s.cat = e.target.value; RT.save(); draw(); })),
    body,
    h('div', { class: 'card' },
      h('h3', { style: 'margin-top:0' }, 'Copper pipe, imperial and metric'),
      h('p', { class: 'small muted' }, 'Nearest common metric size. They are close but not identical, so fittings do not interchange.'),
      h('table', null, h('tr', null, h('th', null, 'Imperial'), h('th', null, 'Metric mm')),
        PIPES.map(function (p) { return h('tr', null, h('td', null, p[0]), h('td', null, p[1])); }))));
  draw();
  return { title: 'Unit converter', node: node };
}
RT.views.units = view;
})();
