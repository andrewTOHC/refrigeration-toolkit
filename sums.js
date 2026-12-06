(function () {
'use strict';
const RT = window.RT, h = RT.h;

const AIR_FLOW = [{ v: 'm3s', l: 'm³/s', f: 1 }, { v: 'm3h', l: 'm³/h', f: 1 / 3600 }, { v: 'ls', l: 'L/s', f: 0.001 }, { v: 'cfm', l: 'cfm', f: 0.000471947 }];
const WATER_FLOW = [{ v: 'ls', l: 'L/s', f: 1 }, { v: 'm3h', l: 'm³/h', f: 1000 / 3600 }, { v: 'lmin', l: 'L/min', f: 1 / 60 }, { v: 'usgpm', l: 'US gpm', f: 0.0630902 }, { v: 'ukgpm', l: 'UK gpm', f: 0.0757682 }];
const FLUIDS = {
  water: { l: 'Water', cp: 4.19, rho: 1.0 },
  eg20: { l: 'Ethylene glycol 20% (approx)', cp: 3.85, rho: 1.025 },
  eg30: { l: 'Ethylene glycol 30% (approx)', cp: 3.7, rho: 1.035 },
  custom: { l: 'Custom', cp: NaN, rho: NaN }
};
function factor(list, v) { return list.filter(function (x) { return x.v === v; })[0].f; }

// pure calculations, exported for testing
RT.airCoil = function (p) {
  const q = p.flow * factor(AIR_FLOW, p.fu);
  const dT = p.ret - p.sup;
  const kw = 1.207 * q * dT;
  return { dT: dT, kw: kw, btu: kw * 3412.14, td: isFinite(p.tev) ? p.ret - p.tev : NaN };
};
RT.waterDuty = function (p) {
  const lps = p.flow * factor(WATER_FLOW, p.fu);
  const f = p.fluid === 'custom' ? { cp: p.cp, rho: p.rho } : FLUIDS[p.fluid];
  const dT = p.tin - p.tout;
  const kw = lps * f.rho * f.cp * dT;
  return { dT: dT, kw: kw, lps: lps };
};

const DEF = { mode: 'air', ret: '', sup: '', flow: '', fu: 'm3s', tev: '', ewt: '', lwt: '', wflow: '', wfu: 'ls', fluid: 'water', cp: '', rho: '', cooltype: 'air', tcond: '', airon: '', airoff: '', win: '', wout: '', cflow: '', cfluid: 'water', qe: '', pin: '' };

function view() {
  const s = RT.data.settings.sums = Object.assign({}, DEF, RT.data.settings.sums || {});
  const node = h('div');
  const body = h('div');
  function ni(key, label, hint, after) { return RT.field(label, RT.numInput(s[key], function (v) { s[key] = v; RT.save(); after(); }), hint); }
  function note(t) { return h('p', { class: 'small muted', style: 'margin:8px 0 0' }, t); }

  function air() {
    const out = h('div', { class: 'card' });
    function res() {
      const r = RT.airCoil({ ret: RT.num(s.ret), sup: RT.num(s.sup), flow: RT.num(s.flow), fu: s.fu, tev: RT.num(s.tev) });
      if (!isFinite(r.kw)) { out.replaceChildren(h('p', { class: 'muted', style: 'margin:0' }, 'Enter the air temperatures and the airflow.')); return; }
      const kids = [RT.kv('Air temperature drop', RT.fmt(r.dT, 1) + ' K'), RT.kv('Sensible cooling', RT.fmt(r.kw, 2) + ' kW (' + RT.fmt(r.btu, 0) + ' BTU/h)')];
      if (isFinite(r.td)) {
        kids.push(RT.kv('Coil TD (return air minus evaporating)', RT.fmt(r.td, 1) + ' K'));
        kids.push(note(r.td > 16 ? 'Large TD. Usually low airflow, a dirty coil or filter, or too little refrigerant flow.' : r.td < 6 ? 'Small TD. Usually too much airflow or very little load.' : 'TD is in the normal range for a DX air cooling coil.'));
      }
      kids.push(note('Sensible heat only, at about 20 °C and sea level air density. Latent heat from condensation is not counted.'));
      out.replaceChildren.apply(out, kids);
    }
    const f = h('div', null,
      h('div', { class: 'row' }, ni('ret', 'Return air (°C)', '', res), ni('sup', 'Supply air (°C)', '', res)),
      h('div', { class: 'row' }, ni('flow', 'Airflow', '', res), RT.field('Unit', RT.select(AIR_FLOW.map(function (x) { return { v: x.v, l: x.l }; }), s.fu, function (e) { s.fu = e.target.value; RT.save(); res(); }))),
      ni('tev', 'Evaporating temperature (°C, optional)', 'From the superheat tool or gauge', res), out);
    res();
    return f;
  }

  function chiller() {
    const out = h('div', { class: 'card' });
    const custom = h('div');
    function drawCustom() {
      custom.replaceChildren();
      if (s.fluid === 'custom') custom.append(h('div', { class: 'row' }, ni('cp', 'Specific heat (kJ/kg K)', '', res), ni('rho', 'Density (kg/L)', '', res)));
    }
    function res() {
      const r = RT.waterDuty({ tin: RT.num(s.ewt), tout: RT.num(s.lwt), flow: RT.num(s.wflow), fu: s.wfu, fluid: s.fluid, cp: RT.num(s.cp), rho: RT.num(s.rho) });
      if (!isFinite(r.kw)) { out.replaceChildren(h('p', { class: 'muted', style: 'margin:0' }, 'Enter the water temperatures and flow.')); return; }
      const tev = RT.num(s.tev);
      const kids = [RT.kv('Water temperature drop', RT.fmt(r.dT, 1) + ' K'), RT.kv('Chiller duty', RT.fmt(r.kw, 1) + ' kW (' + RT.fmt(r.kw / 3.51685, 1) + ' tons)')];
      if (isFinite(tev)) {
        const ap = RT.num(s.lwt) - tev;
        kids.push(RT.kv('Approach (leaving water minus evaporating)', RT.fmt(ap, 1) + ' K'));
        kids.push(note(ap > 10 ? 'Large approach. Look for fouling or scale, poor water flow, oil logging or low refrigerant charge.' : ap < 2 ? 'Very small approach. Check the readings, or the load may be very light.' : 'Approach is in the normal range. Compare with the maker’s design figure.'));
      }
      out.replaceChildren.apply(out, kids);
    }
    const f = h('div', null,
      RT.field('Fluid', RT.select(Object.keys(FLUIDS).map(function (k) { return { v: k, l: FLUIDS[k].l }; }), s.fluid, function (e) { s.fluid = e.target.value; RT.save(); drawCustom(); res(); })), custom,
      h('div', { class: 'row' }, ni('ewt', 'Entering water (°C)', '', res), ni('lwt', 'Leaving water (°C)', '', res)),
      h('div', { class: 'row' }, ni('wflow', 'Flow', '', res), RT.field('Unit', RT.select(WATER_FLOW.map(function (x) { return { v: x.v, l: x.l }; }), s.wfu, function (e) { s.wfu = e.target.value; RT.save(); res(); }))),
      ni('tev', 'Evaporating temperature (°C, optional)', 'From the superheat tool or gauge', res), out);
    drawCustom(); res();
    return f;
  }

  function cond() {
    const out = h('div', { class: 'card' });
    const inner = h('div');
    function res() {
      const tc = RT.num(s.tcond), kids = [];
      if (s.cooltype === 'air') {
        const on = RT.num(s.airon);
        if (!isFinite(tc) || !isFinite(on)) { out.replaceChildren(h('p', { class: 'muted', style: 'margin:0' }, 'Enter the condensing and air-on temperatures.')); return; }
        const td = tc - on;
        kids.push(RT.kv('Condenser TD (condensing minus air on)', RT.fmt(td, 1) + ' K'));
        const off = RT.num(s.airoff);
        if (isFinite(off)) kids.push(RT.kv('Air temperature rise', RT.fmt(off - on, 1) + ' K'));
        kids.push(note(td > 22 ? 'High TD. Check for a dirty coil, a failed fan, recirculating hot air, air in the system or an overcharge.' : td < 8 ? 'Low TD. Check head pressure control in cold weather, or a very light load.' : 'TD is in a normal range for an air-cooled condenser, but compare with the maker’s design figure.'));
      } else {
        const win = RT.num(s.win), wout = RT.num(s.wout);
        if (!isFinite(tc) || !isFinite(win) || !isFinite(wout)) { out.replaceChildren(h('p', { class: 'muted', style: 'margin:0' }, 'Enter the condensing temperature and the water temperatures in and out.')); return; }
        kids.push(RT.kv('Water temperature rise', RT.fmt(wout - win, 1) + ' K'));
        kids.push(RT.kv('Approach (condensing minus water out)', RT.fmt(tc - wout, 1) + ' K'));
        const flow = RT.num(s.cflow);
        if (isFinite(flow)) {
          const w = RT.waterDuty({ tin: wout, tout: win, flow: flow, fu: s.wfu, fluid: s.cfluid, cp: NaN, rho: NaN });
          kids.push(RT.kv('Heat rejected to water', RT.fmt(w.kw, 1) + ' kW'));
          const qe = RT.num(s.qe), pin = RT.num(s.pin);
          if (isFinite(qe) && isFinite(pin)) {
            const exp = qe + pin;
            const dev = (w.kw - exp) / exp * 100;
            kids.push(RT.kv('Expected (evaporator duty plus compressor input)', RT.fmt(exp, 1) + ' kW'));
            kids.push(RT.kv('Difference', RT.fmt(dev, 0) + '%'));
            kids.push(note(Math.abs(dev) < 15 ? 'The heat balance agrees within normal measuring error.' : 'The heat balance is out. Recheck the flow and temperature readings, as one of them is probably wrong.'));
          }
        }
        kids.push(note((tc - wout) > 8 ? 'Large approach. Look for scale or fouling in the condenser tubes, air in the system or an overcharge.' : 'Approach is reasonable. Compare with the maker’s design figure.'));
        if ((wout - win) > 8) kids.push(note('Large water temperature rise. The water flow is probably low. Check pumps, valves and strainers.'));
      }
      if (isFinite(RT.num(s.qe)) && isFinite(RT.num(s.pin)) && RT.num(s.pin) > 0) kids.push(RT.kv('COP (evaporator duty over compressor input)', RT.fmt(RT.num(s.qe) / RT.num(s.pin), 2)));
      out.replaceChildren.apply(out, kids);
    }
    function drawInner() {
      inner.replaceChildren();
      inner.append(ni('tcond', 'Condensing temperature (°C)', 'From discharge pressure', res));
      if (s.cooltype === 'air') inner.append(h('div', { class: 'row' }, ni('airon', 'Air on (°C)', '', res), ni('airoff', 'Air off (°C, optional)', '', res)));
      else inner.append(
        h('div', { class: 'row' }, ni('win', 'Water in (°C)', '', res), ni('wout', 'Water out (°C)', '', res)),
        h('div', { class: 'row' }, ni('cflow', 'Water flow (optional)', 'Uses the unit set below', res),
          RT.field('Unit', RT.select(WATER_FLOW.map(function (x) { return { v: x.v, l: x.l }; }), s.wfu, function (e) { s.wfu = e.target.value; RT.save(); res(); }))),
        RT.field('Fluid', RT.select([{ v: 'water', l: 'Water' }, { v: 'eg20', l: 'Ethylene glycol 20% (approx)' }, { v: 'eg30', l: 'Ethylene glycol 30% (approx)' }], s.cfluid, function (e) { s.cfluid = e.target.value; RT.save(); res(); })));
      inner.append(h('div', { class: 'row' }, ni('qe', 'Evaporator duty (kW, optional)', '', res), ni('pin', 'Compressor input (kW, optional)', '', res)));
    }
    drawInner(); res();
    return h('div', null,
      RT.field('Condenser type', RT.select([{ v: 'air', l: 'Air cooled' }, { v: 'water', l: 'Water cooled' }], s.cooltype, function (e) { s.cooltype = e.target.value; RT.save(); drawInner(); res(); })), inner, out);
  }

  function draw() {
    body.replaceChildren(s.mode === 'air' ? air() : s.mode === 'chiller' ? chiller() : cond());
  }
  node.append(
    h('p', { class: 'muted' }, 'Capacity, approach and heat balance sums for the evaporator and condenser side.'),
    RT.seg([{ v: 'air', l: 'Air coil' }, { v: 'chiller', l: 'Chiller' }, { v: 'cond', l: 'Condenser' }], s.mode, function (v) { s.mode = v; RT.save(); draw(); }),
    h('div', { style: 'height:12px' }), body,
    h('div', { class: 'card small muted' }, 'The bands in the notes are rules of thumb for judging a reading. Machines are designed for different conditions, so the maker’s design data wins.'));
  draw();
  return { title: 'Evaporator and condenser', node: node };
}
RT.views.sums = view;
})();
