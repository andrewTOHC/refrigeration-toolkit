(function () {
'use strict';
const RT = window.RT, h = RT.h;

const N = function (key, label) { return { key: key, label: label }; };
const TPL = {
  repair: {
    name: 'Repair or component change',
    desc: 'Open the system: recover, braze, test, evacuate, charge',
    steps: [
      { t: 'Isolate and lock off the electrical supply, prove dead' },
      { t: 'Confirm refrigerant and nameplate charge. Flammable or toxic gas precautions if A2L, A3 or B class', f: { key: 'refrigerant', label: 'Refrigerant' } },
      { t: 'Check the recovery cylinder is the right type, in test date and has room (80% rule)' },
      { t: 'Recover the refrigerant', f: { key: 'recovered', label: 'Recovered (kg)', num: true } },
      { t: 'Confirm the system is down to atmospheric pressure or below', f: { key: 'rpress', label: 'Pressure reading' } },
      { t: 'Remove the failed part and cap the open ends' },
      { t: 'Fit the new part and a new filter drier' },
      { t: 'Purge with OFN while brazing. Fire precautions and heat shields in place' },
      { t: 'Allow the joints to cool and clean off flux residue' },
      { t: 'Strength test with OFN through a regulator. Never above the lowest component rating', f: { key: 'testp', label: 'Test pressure (bar g)' } },
      { t: 'Tightness check: hold the pressure and test every joint', f: { key: 'hold', label: 'Hold time and pressure drop' } },
      { t: 'Release the nitrogen safely' },
      { t: 'Evacuate the system', f: { key: 'vac', label: 'Vacuum reached (microns)' } },
      { t: 'Isolate and hold. A rise that stalls means moisture, a rise that keeps climbing means a leak', f: { key: 'vhold', label: 'Rise over hold time' } },
      { t: 'Charge by weight. Blends as liquid', f: { key: 'added', label: 'Charged (kg)', num: true } },
      { t: 'Run the system and record superheat and subcooling', f: { key: 'shsc', label: 'Superheat and subcooling (K)' } },
      { t: 'Final leak check at working pressure' },
      { t: 'Update the machine log, label the unit, tidy up' }
    ]
  },
  install: {
    name: 'New installation',
    desc: 'Pipework, test, evacuate, charge and commission',
    steps: [
      { t: 'Check design pressures, refrigerant and line sizes. Risers sized for oil return at minimum load' },
      { t: 'Route and clip the pipework. Oil traps and double risers where needed' },
      { t: 'Cut, clean and deburr the pipe ends. Keep pipes capped until used' },
      { t: 'Braze joints with OFN flowing through the pipe' },
      { t: 'Fit service valves, filter drier, sight glass and solenoid in the correct positions' },
      { t: 'Strength test with OFN. Never above the lowest component rating', f: { key: 'testp', label: 'Test pressure (bar g)' } },
      { t: 'Tightness check and leak test all joints', f: { key: 'hold', label: 'Hold time and pressure drop' } },
      { t: 'Evacuate the system', f: { key: 'vac', label: 'Vacuum reached (microns)' } },
      { t: 'Isolate and hold the vacuum', f: { key: 'vhold', label: 'Rise over hold time' } },
      { t: 'Weigh in the charge. Blends as liquid', f: { key: 'added', label: 'Charged (kg)', num: true } },
      { t: 'Commission: check controls, safety cutouts and rotation' },
      { t: 'Record pressures, temperatures, superheat and subcooling', f: { key: 'shsc', label: 'Superheat and subcooling (K)' } },
      { t: 'Final leak check and label the unit with refrigerant type and charge' },
      { t: 'Add the machine to the service log and hand over' }
    ]
  },
  service: {
    name: 'Routine service and leak check',
    desc: 'Inspection, leak check and readings',
    steps: [
      { t: 'Check previous records and the nameplate charge' },
      { t: 'Visual check for oil stains, damage, corrosion and vibration' },
      { t: 'Direct leak check of joints, valves, fittings and the compressor with a suitable detector', f: { key: 'leak', label: 'Result' } },
      { t: 'Check the sight glass for bubbles and the moisture indicator colour' },
      { t: 'Check the compressor oil level and condition' },
      { t: 'Check and clean the condenser and evaporator' },
      { t: 'Check fans, belts, pumps and water flow' },
      { t: 'Check safety cutouts and controls operate' },
      { t: 'Record pressures, superheat and subcooling', f: { key: 'shsc', label: 'Superheat and subcooling (K)' } },
      { t: 'Check electrical connections and compressor current' },
      { t: 'Top up only after finding and fixing any leak', f: { key: 'added', label: 'Added (kg)', num: true } },
      { t: 'Update the machine log' }
    ]
  },
  pump: {
    name: 'Pump down and store charge',
    desc: 'Pull the charge into the receiver or condenser',
    steps: [
      { t: 'Check there is a receiver or condenser with room for the whole charge' },
      { t: 'Fit gauges on the suction side' },
      { t: 'Close the liquid line valve with the compressor running' },
      { t: 'Watch suction pressure fall. Stop just above atmospheric to avoid drawing in air', f: { key: 'cut', label: 'Cut-out pressure (bar g)' } },
      { t: 'Stop the compressor and close the discharge service valve' },
      { t: 'Watch for pressure creeping back up on the low side (leaking valves)', f: { key: 'creep', label: 'Pressure after 5 minutes' } },
      { t: 'Isolate electrical supply and lock off before opening anything' },
      { t: 'After the work: evacuate the opened section, open the valves and restart in the correct order' }
    ]
  }
};

function emptyDraft(tpl) {
  return { id: RT.uid(), tpl: tpl, name: '', equipId: '', date: RT.todayISO(), vals: {}, done: {}, addToLog: true, created: Date.now() };
}
function saveDraft(d) { RT.data.draft = d; RT.save(); }

function jobText(j) {
  const lines = ['JOB RECORD: ' + j.name, 'Type: ' + j.tplName, 'Date: ' + RT.fmtDate(j.date)];
  if (j.equipName) lines.push('Machine: ' + j.equipName);
  lines.push('Steps ticked: ' + j.doneCount + ' of ' + j.total, '');
  j.steps.forEach(function (s, i) {
    lines.push((s.done ? '[x] ' : '[ ] ') + (i + 1) + '. ' + s.t + (s.val ? '  =>  ' + (s.label ? s.label + ': ' : '') + s.val : ''));
  });
  return lines.join('\n');
}

function listView() {
  const node = h('div');
  const d = RT.data.draft;
  if (d && TPL[d.tpl]) {
    node.append(h('button', { class: 'item', onclick: function () { location.hash = '#jobs/run'; } },
      h('div', { class: 't' }, 'Resume: ' + (d.name || TPL[d.tpl].name), RT.badge('warn', 'In progress')),
      h('div', { class: 'muted' }, Object.keys(d.done).filter(function (k) { return d.done[k]; }).length + ' of ' + TPL[d.tpl].steps.length + ' steps ticked')));
  }
  node.append(h('h2', null, 'Start a checklist'));
  Object.keys(TPL).forEach(function (k) {
    node.append(h('button', { class: 'item', onclick: function () {
      if (RT.data.draft && !confirm('Replace the job in progress with a new one?')) return;
      saveDraft(emptyDraft(k));
      location.hash = '#jobs/run';
    } }, h('div', { class: 't' }, TPL[k].name), h('div', { class: 'muted' }, TPL[k].desc + ' · ' + TPL[k].steps.length + ' steps')));
  });
  node.append(h('h2', null, 'Saved jobs'));
  if (!RT.data.jobs.length) node.append(h('p', { class: 'muted' }, 'None yet.'));
  RT.data.jobs.slice().sort(function (a, b) { return a.saved < b.saved ? 1 : -1; }).forEach(function (j) {
    node.append(h('button', { class: 'item', onclick: function () { location.hash = '#jobs/h/' + j.id; } },
      h('div', { class: 't' }, j.name), h('div', { class: 'muted' }, RT.fmtDate(j.date) + ' · ' + j.tplName + ' · ' + j.doneCount + '/' + j.total)));
  });
  return { title: 'Job checklists', node: node };
}

function runView() {
  const d = RT.data.draft;
  if (!d || !TPL[d.tpl]) { location.hash = '#jobs'; return { title: 'Job checklists', node: h('div') }; }
  const tpl = TPL[d.tpl];
  const node = h('div');
  const prog = h('div', { class: 'card' });
  function drawProg() {
    const n = tpl.steps.filter(function (s, i) { return d.done[i]; }).length;
    prog.replaceChildren(h('div', { style: 'display:flex;justify-content:space-between' }, h('b', null, tpl.name), h('span', null, n + ' / ' + tpl.steps.length)),
      h('div', { class: 'bar', style: 'margin-top:8px' }, h('i', { style: 'width:' + (100 * n / tpl.steps.length) + '%' })));
  }
  node.append(prog);
  const eqOpts = [{ v: '', l: 'None' }].concat(RT.data.equip.map(function (e) { return { v: e.id, l: e.name }; }));
  node.append(
    RT.field('Job name or reference', h('input', { type: 'text', value: d.name, placeholder: tpl.name, oninput: function (e) { d.name = e.target.value; saveDraft(d); } })),
    h('div', { class: 'row' },
      RT.field('Date', h('input', { type: 'date', value: d.date, onchange: function (e) { d.date = e.target.value; saveDraft(d); } })),
      RT.field('Machine in log', RT.select(eqOpts, d.equipId, function (e) { d.equipId = e.target.value; saveDraft(d); }))));
  const steps = h('div', { class: 'card' });
  tpl.steps.forEach(function (s, i) {
    const row = h('div', { class: 'step' + (d.done[i] ? ' done' : '') });
    const cb = h('input', { type: 'checkbox', checked: !!d.done[i], onchange: function (e) {
      d.done[i] = e.target.checked; row.classList.toggle('done', e.target.checked); saveDraft(d); drawProg();
    } });
    row.append(cb, h('div', { class: 'body' },
      h('div', { class: 'lbl' }, (i + 1) + '. ' + s.t),
      s.f ? h('input', { type: 'text', inputmode: s.f.num ? 'decimal' : 'text', placeholder: s.f.label, value: d.vals[i] || '', oninput: function (e) { d.vals[i] = e.target.value; saveDraft(d); } }) : null));
    steps.append(row);
  });
  node.append(steps);
  const hasLog = tpl.steps.some(function (s) { return s.f && (s.f.key === 'added' || s.f.key === 'recovered'); });
  if (hasLog) node.append(RT.checkbox('Add recovered and charged amounts to the machine log', d.addToLog, function (c) { d.addToLog = c; saveDraft(d); }));
  node.append(h('div', { class: 'btns' },
    h('button', { class: 'btn', onclick: function () {
      const done = tpl.steps.filter(function (s, i) { return d.done[i]; }).length;
      if (done < tpl.steps.length && !confirm('Only ' + done + ' of ' + tpl.steps.length + ' steps are ticked. Save anyway?')) return;
      const eq = d.equipId ? RT.data.equip.filter(function (e) { return e.id === d.equipId; })[0] : null;
      const rec = {
        id: d.id, tpl: d.tpl, tplName: tpl.name, name: d.name.trim() || tpl.name, date: d.date, equipId: eq ? eq.id : '', equipName: eq ? eq.name : '',
        saved: Date.now(), doneCount: done, total: tpl.steps.length,
        steps: tpl.steps.map(function (s, i) { return { t: s.t, done: !!d.done[i], val: (d.vals[i] || '').trim(), label: s.f ? s.f.label : '' }; })
      };
      let added = 0;
      if (eq && d.addToLog) {
        tpl.steps.forEach(function (s, i) {
          if (!s.f || (s.f.key !== 'added' && s.f.key !== 'recovered')) return;
          const kg = RT.num(d.vals[i]);
          if (!(kg > 0)) return;
          eq.entries = eq.entries || [];
          eq.entries.push({ id: RT.uid(), date: d.date, type: s.f.key, kg: kg, note: 'From job: ' + rec.name, by: RT.data.settings.engineer || '' });
          added++;
        });
      }
      RT.data.jobs.push(rec);
      RT.data.draft = null;
      RT.save();
      RT.toast(added ? 'Saved, ' + added + ' log entr' + (added === 1 ? 'y' : 'ies') + ' added' : 'Job saved');
      location.hash = '#jobs/h/' + rec.id;
    } }, 'Save job'),
    h('button', { class: 'btn dng', onclick: function () {
      if (!confirm('Discard this job?')) return;
      RT.data.draft = null; RT.save(); location.hash = '#jobs';
    } }, 'Discard')));
  drawProg();
  return { title: tpl.name, node: node, back: '#jobs' };
}

function savedView(id) {
  const j = RT.data.jobs.filter(function (x) { return x.id === id; })[0];
  if (!j) { location.hash = '#jobs'; return { title: 'Job', node: h('div') }; }
  const node = h('div');
  node.append(h('div', { class: 'card' },
    h('div', { style: 'font-size:18px;font-weight:600' }, j.name),
    RT.kv('Type', j.tplName), RT.kv('Date', RT.fmtDate(j.date)), j.equipName ? RT.kv('Machine', j.equipName) : null, RT.kv('Steps ticked', j.doneCount + ' of ' + j.total)));
  const c = h('div', { class: 'card' });
  j.steps.forEach(function (s, i) {
    c.append(h('div', { class: 'step' + (s.done ? ' done' : '') },
      h('div', { style: 'width:26px;flex:none', class: s.done ? 'st-ok' : 'muted' }, s.done ? '✓' : '–'),
      h('div', { class: 'body' }, h('div', { class: 'lbl' }, (i + 1) + '. ' + s.t), s.val ? h('div', { class: 'small' }, (s.label ? s.label + ': ' : '') + s.val) : null)));
  });
  node.append(c, h('div', { class: 'btns' },
    h('button', { class: 'btn sec', onclick: function () { RT.copy(jobText(j)); } }, 'Copy'),
    h('button', { class: 'btn sec', onclick: function () { RT.share(j.name, jobText(j)); } }, 'Share'),
    h('button', { class: 'btn sec', onclick: function () { window.print(); } }, 'Print'),
    h('button', { class: 'btn dng', onclick: function () {
      if (!confirm('Delete this saved job?')) return;
      RT.data.jobs = RT.data.jobs.filter(function (x) { return x.id !== j.id; }); RT.save(); location.hash = '#jobs';
    } }, 'Delete')));
  return { title: 'Saved job', node: node, back: '#jobs' };
}

RT.views.jobs = function (args) {
  if (args[0] === 'run') return runView();
  if (args[0] === 'h') return savedView(args[1]);
  return listView();
};
})();
