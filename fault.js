(function () {
'use strict';
const RT = window.RT, h = RT.h;

// Expected gauge pattern per fault: L low, N normal, H high. A string means any of those letters is acceptable.
const FAULTS = [
  { id: 'low', name: 'Low refrigerant charge', sp: 'L', dp: 'LN', sh: 'H', sc: 'L', obs: { bubbles: 3, lowamps: 2 },
    why: 'Less refrigerant gives low suction pressure, high superheat and low subcooling. Bubbles in the liquid line are the giveaway.',
    next: 'Leak check the whole system first. Do not just top up. Repair, then charge by weight.' },
  { id: 'over', name: 'Overcharge', sp: 'NH', dp: 'H', sh: 'LN', sc: 'H', obs: { frostback: 1, highamps: 2 },
    why: 'Surplus liquid backs up in the condenser, so head pressure and subcooling rise and superheat falls.',
    next: 'Check how much was charged against the nameplate. Recover the excess by weight.' },
  { id: 'air', name: 'Air or non-condensables', sp: 'N', dp: 'H', sh: 'N', sc: '', obs: { airshut: 5, hotdisch: 1, dirty: -1, highamps: 1 },
    why: 'Air raises head pressure and discharge temperature. A shutdown test shows pressure above saturation for ambient.',
    next: 'Do the shutdown pressure test. If confirmed, recover, evacuate and recharge by weight. Never vent.' },
  { id: 'fouled', name: 'Fouled condenser or condenser fan fault', sp: 'NH', dp: 'H', sh: 'N', sc: 'NH', obs: { dirty: 4, airshut: -3, hotdisch: 1, highamps: 1 },
    why: 'Poor heat rejection raises condensing pressure. The shutdown test is normal, so it is not air.',
    next: 'Clean the coil, check fans, belts, fan controls and airflow.' },
  { id: 'cwater', name: 'Low condenser water flow (water cooled)', sp: 'NH', dp: 'H', sh: 'N', sc: '', obs: { waterrise: 5, airshut: -2, highamps: 1 },
    why: 'Less water carries the same heat, so the water temperature rise is large and condensing pressure climbs.',
    next: 'Check pumps, valves, strainers, flow switch and scale in the condenser.' },
  { id: 'restrict', name: 'Restriction (drier, liquid line or expansion valve inlet)', sp: 'L', dp: 'LN', sh: 'H', sc: '', obs: { drierdrop: 5, frost: 3, bubbles: 1, lowamps: 2 },
    why: 'A blockage starves the evaporator. A temperature drop across the drier or frost at the blockage points to it.',
    next: 'Measure the temperature either side of the drier. Replace the drier if there is a drop. Check the valve inlet strainer.' },
  { id: 'airflow', name: 'Low evaporator airflow or water flow', sp: 'L', dp: 'LN', sh: 'L', sc: 'N', obs: { iced: 4, dirty: -1, lowamps: 1 },
    why: 'The evaporator gets too little heat. Suction falls but superheat is low, unlike a low charge.',
    next: 'Check evaporator fan, filters, coil icing, defrost, pumps and water flow before touching the charge.' },
  { id: 'txv', name: 'Expansion valve overfeeding (bulb or setting)', sp: 'NH', dp: 'N', sh: 'L', sc: 'N', obs: { frostback: 4 },
    why: 'A loose, uninsulated or badly placed bulb makes the valve open too far, so liquid returns to the compressor.',
    next: 'Check the bulb is tight and lagged on the suction line, position, equaliser line and superheat setting.' },
  { id: 'comp', name: 'Weak compressor (leaking valves)', sp: 'H', dp: 'L', sh: 'LN', sc: '', obs: { equalise: 5, lowamps: 3 },
    why: 'Gas bypasses the valves, so the compressor cannot build a pressure difference.',
    next: 'Check pressures equalise quickly on stopping, compare current to rating, then pump down test. Replace the compressor if confirmed.' },
  { id: 'moist', name: 'Moisture in the system', sp: 'NL', dp: 'N', sh: '', sc: '', obs: { wetind: 5, frost: 1 },
    why: 'Water freezes at the expansion device then melts, so cooling cuts out and returns. The moisture indicator shows wet.',
    next: 'Replace the drier, check oil acidity, evacuate properly. Leave the system running for the drier to work.' },
  { id: 'lowamb', name: 'Low ambient or no head pressure control', sp: 'L', dp: 'L', sh: 'N', sc: 'N', obs: { lowamps: 1 },
    why: 'Condensing pressure is too low for the valve to feed properly in cold weather.',
    next: 'Check fan cycling or speed control, or flooded condenser head pressure control.' },
  { id: 'burn', name: 'Motor burnout or acid contamination', sp: '', dp: '', sh: '', sc: '', obs: { acid: 6 },
    why: 'Dark, acrid oil and a positive acid test mean the system is contaminated.',
    next: 'Recover, replace the compressor, flush, fit a suction line drier and new liquid drier, and change the oil again later.' },
  { id: 'migr', name: 'Refrigerant migration to the crankcase', sp: '', dp: '', sh: '', sc: '', obs: { froth: 6 },
    why: 'Refrigerant dissolved in the oil boils off at start-up and froths it, which starves the bearings.',
    next: 'Check the crankcase heater and its on-time, pump-down control and suction accumulator.' }
];

const OBS = [
  ['bubbles', 'Bubbles in the liquid line sight glass'],
  ['drierdrop', 'Temperature drop across the filter drier'],
  ['frost', 'Frost or ice at the drier or expansion valve'],
  ['iced', 'Evaporator coil iced up, or fan or water flow low'],
  ['airshut', 'Shutdown pressure above saturation for ambient'],
  ['dirty', 'Condenser dirty or condenser fan not working'],
  ['waterrise', 'Large water temperature rise over the condenser'],
  ['hotdisch', 'High discharge temperature'],
  ['frostback', 'Liquid returning, compressor frosting back'],
  ['wetind', 'Moisture indicator shows wet'],
  ['equalise', 'Pressures equalise within seconds of stopping'],
  ['froth', 'Oil froths and level drops at start-up'],
  ['highamps', 'Compressor current at or above 110% of RLA'],
  ['lowamps', 'Compressor current at or below 60% of RLA'],
  ['acid', 'Dark acrid oil or positive acid test']
];

function score(f, st) {
  let sc = 0, detail = 0;
  ['sp', 'dp', 'sh', 'sc'].forEach(function (k) {
    const v = st[k];
    if (!v || !f[k]) return;
    detail++;
    sc += f[k].indexOf(v) >= 0 ? 2 : -2;
  });
  Object.keys(st.obs).forEach(function (k) {
    if (!st.obs[k]) return;
    if (f.obs[k] != null) sc += f.obs[k];
  });
  return sc;
}
RT.faultScore = score;

// Work out Te, Tc, superheat, subcooling, TDs and bands from measured readings (temperatures in C).
RT.classify = function (m) {
  const o = { obs: {} };
  const ss = RT.superSub({ ref: m.ref, unit: m.unit, ps: m.ps, ts: m.ts, pd: m.pd, tl: m.tl });
  o.te = ss.tsatS; o.tc = ss.tsatD; o.sh = ss.sh; o.sc = ss.sc;
  if (isFinite(o.sh)) o.shB = RT.bandSH(o.sh);
  if (isFinite(o.sc)) o.scB = RT.bandSC(o.sc);
  if (isFinite(o.te) && isFinite(m.ta)) {
    o.etd = m.ta - o.te;
    const lim = m.etype === 'ac' ? [14, 22] : m.etype === 'chiller' ? [5, 12] : m.etype === 'low' ? [4, 10] : [6, 14];
    o.spB = o.etd > lim[1] ? 'L' : o.etd < lim[0] ? 'H' : 'N';
  }
  if (isFinite(o.tc) && isFinite(m.tcn)) {
    o.ctd = o.tc - m.tcn;
    const lim = m.ctype === 'water' ? [7, 18] : [8, 22];
    o.dpB = o.ctd > lim[1] ? 'H' : o.ctd < lim[0] ? 'L' : 'N';
  }
  if (isFinite(m.td) && m.td > 105) o.obs.hotdisch = true;
  if (isFinite(m.amps) && isFinite(m.rla) && m.rla > 0) {
    o.pct = m.amps / m.rla * 100;
    if (o.pct >= 110) o.obs.highamps = true;
    if (o.pct <= 60) o.obs.lowamps = true;
  }
  return o;
};
RT.faults = FAULTS;

function view() {
  const st = RT._fault = RT._fault || { sp: '', dp: '', sh: '', sc: '', obs: {} };
  const node = h('div');
  const out = h('div');
  function draw() {
    const known = ['sp', 'dp', 'sh', 'sc'].filter(function (k) { return st[k]; }).length + Object.keys(st.obs).filter(function (k) { return st.obs[k]; }).length;
    if (known < 2) { out.replaceChildren(h('div', { class: 'card muted' }, 'Pick at least two readings or tick two observations to get a ranking.')); return; }
    const bands = ['sp', 'dp', 'sh', 'sc'].filter(function (k) { return st[k]; });
    const anyObs = Object.keys(st.obs).some(function (k) { return st.obs[k]; });
    if (!anyObs && bands.length >= 3 && bands.every(function (k) { return st[k] === 'N'; })) {
      out.replaceChildren(h('div', { class: 'card' }, h('b', null, 'Readings look normal'), h('p', { class: 'small', style: 'margin:6px 0 0' }, 'Every reading is in its normal band. If the complaint continues, look at airflow, controls, defrost and load before touching the refrigerant side.')));
      return;
    }
    const ranked = FAULTS.map(function (f) { return { f: f, s: score(f, st) }; }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 4);
    if (!ranked.length) { out.replaceChildren(h('div', { class: 'notice' }, 'Nothing matches well. Recheck the readings, or the fault may be a combination. Measure superheat and subcooling again with the system steady.')); return; }
    const top = ranked[0].s;
    const kids = ranked.map(function (x, i) {
      return h('div', { class: 'card', style: i === 0 ? 'border-color:var(--acc)' : '' },
        h('div', { style: 'font-weight:600' }, (i + 1) + '. ' + x.f.name),
        h('div', { class: 'bar', style: 'margin:6px 0' }, h('i', { style: 'width:' + Math.round(100 * x.s / top) + '%' })),
        h('p', { class: 'small' }, x.f.why),
        h('p', { class: 'small', style: 'margin:0' }, h('b', null, 'Check next: '), x.f.next));
    });
    kids.push(h('p', { class: 'small muted' }, 'This ranks the usual causes from the pattern. More than one fault can exist at once, so confirm with a direct check before changing anything.'));
    out.replaceChildren.apply(out, kids);
  }
  function seg(key, label, hint) {
    return h('div', { style: 'margin-bottom:12px' }, h('div', { class: 'muted', style: 'margin-bottom:4px' }, label),
      RT.seg([{ v: '', l: 'Unknown' }, { v: 'L', l: 'Low' }, { v: 'N', l: 'Normal' }, { v: 'H', l: 'High' }], st[key], function (v) { st[key] = v; draw(); }));
  }
  const mm = st.m = Object.assign({ ref: 'R410A', unit: 'barg', ps: '', ts: '', pd: '', tl: '', ta: '', tcn: '', td: '', amps: '', rla: '', etype: 'ac', ctype: 'air' }, st.m || {});
  const mout = h('div');
  function drawM() {
    const c = RT.classify({ ref: mm.ref, unit: mm.unit, ps: RT.num(mm.ps), ts: RT.num(mm.ts), pd: RT.num(mm.pd), tl: RT.num(mm.tl), ta: RT.num(mm.ta), tcn: RT.num(mm.tcn), td: RT.num(mm.td), amps: RT.num(mm.amps), rla: RT.num(mm.rla), etype: mm.etype, ctype: mm.ctype });
    const names = { L: 'Low', N: 'Normal', H: 'High' };
    const k = [];
    function add(label, v, unit, band) { if (isFinite(v)) k.push(RT.kv(label, RT.fmt(v, 1) + unit + (band ? ' (' + names[band] + ')' : ''))); }
    add('Evaporating temp', c.te, ' °C'); add('Condensing temp', c.tc, ' °C');
    add('Superheat', c.sh, ' K', c.shB); add('Subcooling', c.sc, ' K', c.scB);
    add('Evaporator TD', c.etd, ' K', c.spB); add('Condenser TD', c.ctd, ' K', c.dpB);
    if (isFinite(c.pct)) k.push(RT.kv('Current against RLA', RT.fmt(c.pct, 0) + '%'));
    if (!k.length) k.push(h('p', { class: 'muted small', style: 'margin:0' }, 'Enter pressures and temperatures to work out the pattern.'));
    k.push(h('button', { class: 'btn', style: 'margin-top:10px', onclick: function () {
      if (c.spB) st.sp = c.spB; if (c.dpB) st.dp = c.dpB; if (c.shB) st.sh = c.shB; if (c.scB) st.sc = c.scB;
      Object.keys(c.obs).forEach(function (key) { st.obs[key] = true; });
      RT.toast('Filled in from your readings');
      RT.rerender();
    } }, 'Fill from readings'));
    k.push(h('p', { class: 'small muted' }, 'Bands are rules of thumb: superheat under 4 K low and over 12 K high, subcooling under 2 K low and over 10 K high. Suction and discharge are judged from the evaporator and condenser temperature differences, so use the maker\u2019s figures where you have them.'));
    mout.replaceChildren.apply(mout, k);
  }
  function mi(key, label, hint) { return RT.field(label, RT.numInput(mm[key], function (v) { mm[key] = v; drawM(); }), hint); }
  const mcard = h('div', { class: 'card' },
    h('h3', { style: 'margin-top:0' }, 'Measured readings (optional)'),
    h('p', { class: 'small muted' }, 'Enter what you measured and the app works out the pattern for you. Everything is in °C.'),
    h('div', { class: 'row' }, RT.field('Refrigerant', RT.select(RT.refOptions(RT.ORDER), mm.ref, function (e) { mm.ref = e.target.value; drawM(); })), RT.field('Gauge units', RT.select(RT.P_UNITS, mm.unit, function (e) { mm.unit = e.target.value; drawM(); }))),
    h('div', { class: 'row' }, mi('ps', 'Suction pressure'), mi('ts', 'Suction line temp')),
    h('div', { class: 'row' }, mi('pd', 'Discharge pressure'), mi('tl', 'Liquid line temp')),
    h('div', { class: 'row' }, RT.field('Evaporator', RT.select([{ v: 'ac', l: 'Air conditioning' }, { v: 'dx', l: 'Cold room, medium temp' }, { v: 'low', l: 'Cold room, low temp' }, { v: 'chiller', l: 'Chiller' }], mm.etype, function (e) { mm.etype = e.target.value; drawM(); })), mi('ta', 'Air or water on evap')),
    h('div', { class: 'row' }, RT.field('Condenser', RT.select([{ v: 'air', l: 'Air cooled' }, { v: 'water', l: 'Water cooled' }], mm.ctype, function (e) { mm.ctype = e.target.value; drawM(); })), mi('tcn', 'Air or water on cond')),
    h('div', { class: 'row' }, mi('td', 'Discharge line temp'), mi('amps', 'Amps')), mi('rla', 'Rated current RLA (A)'), mout);
  drawM();
  node.append(mcard,
    h('p', { class: 'muted' }, 'Judge each reading against what you would expect for the machine, refrigerant and conditions. Use the Testo figures for superheat and subcooling.'),
    seg('sp', 'Suction pressure'), seg('dp', 'Discharge pressure'), seg('sh', 'Superheat'), seg('sc', 'Subcooling'),
    h('h3', null, 'What else can you see?'));
  OBS.forEach(function (o) { node.append(RT.checkbox(o[1], !!st.obs[o[0]], function (c) { st.obs[o[0]] = c; draw(); })); });
  node.append(h('div', { class: 'btns' }, h('button', { class: 'btn sec', onclick: function () { RT._fault = null; RT.rerender(); } }, 'Clear all')), h('h2', null, 'Likely faults'), out);
  draw();
  return { title: 'Fault finder', node: node };
}
RT.views.fault = view;
})();
