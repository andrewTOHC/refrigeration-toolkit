(function () {
'use strict';
const RT = window.RT, h = RT.h;

const TYPES = [
  { v: 'leak_check', l: 'Leak check' },
  { v: 'added', l: 'Refrigerant added' },
  { v: 'recovered', l: 'Refrigerant recovered' },
  { v: 'repair', l: 'Leak repair' },
  { v: 'recheck', l: 'Recheck after repair' },
  { v: 'service', l: 'Service or other' }
];
const TLABEL = {};
TYPES.forEach(function (t) { TLABEL[t.v] = t.l; });
RT.entryTypes = TYPES;

RT.co2e = function (refId, kg) {
  const r = RT.REF[refId];
  if (!r || !isFinite(kg)) return NaN;
  return kg * r.gwp / 1000;
};

RT.leakRule = function (eq) {
  const r = RT.REF[eq.ref];
  const co2 = RT.co2e(eq.ref, eq.kg);
  if (!r || !isFinite(co2)) return { applies: false, months: 0, note: 'Choose a refrigerant and enter the charge.' };
  if (r.fgas === 'no') {
    return { applies: false, months: 0, note: r.id + ' is not an F-gas, so the F-gas leak check intervals do not apply. Other rules (ozone, flammable or toxic gas safety) may.' };
  }
  const hermetic = !!eq.hermetic;
  const threshold = hermetic ? 10 : 5;
  const extra = r.fgas === 'check' ? ' ' + r.id + ' is an unsaturated HFC, so check whether leak check duties apply to it.' : '';
  if (co2 < threshold) {
    return {
      applies: false, months: 0,
      note: (hermetic ? 'Hermetically sealed and under 10 t CO2e: routine leak checks not required.' : 'Under 5 t CO2e: routine leak checks not required.') + extra
    };
  }
  let months = co2 >= 500 ? 3 : co2 >= 50 ? 6 : 12;
  if (eq.detector) months *= 2;
  let note = 'Leak check every ' + months + ' months' + (eq.detector ? ' (leak detection system fitted).' : '.');
  if (co2 >= 500 && !eq.detector) note += ' Systems of 500 t CO2e and over must have a leak detection system.';
  return { applies: true, months: months, note: note + extra };
};

RT.entriesOf = function (eq) {
  return (eq.entries || []).slice().sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1);
  });
};

RT.equipStatus = function (eq) {
  const rule = RT.leakRule(eq);
  const co2 = RT.co2e(eq.ref, eq.kg);
  const today = RT.todayISO();
  const entries = RT.entriesOf(eq);
  const checks = entries.filter(function (e) { return e.type === 'leak_check' || e.type === 'recheck'; });
  const lastCheck = checks.length ? checks[0].date : null;
  let nextDue = null, state = 'na', text = 'No routine leak checks required';
  if (rule.applies) {
    const base = lastCheck || eq.installed || null;
    if (!base) { state = 'none'; text = 'No leak check recorded'; }
    else {
      nextDue = RT.addMonths(base, rule.months);
      const d = RT.daysBetween(today, nextDue);
      if (d < 0) { state = 'over'; text = 'Overdue by ' + (-d) + ' days'; }
      else if (d <= 30) { state = 'soon'; text = 'Due in ' + d + ' days'; }
      else { state = 'ok'; text = 'Next due ' + RT.fmtDate(nextDue); }
    }
  }
  // repairs awaiting a recheck within one month
  let recheck = null;
  const asc = entries.slice().reverse();
  asc.forEach(function (e) {
    if (e.type !== 'repair') return;
    const done = asc.some(function (x) { return x.type === 'recheck' && x.date >= e.date; });
    if (!done && !recheck) {
      const due = RT.addMonths(e.date, 1);
      recheck = { repairDate: e.date, due: due, overdue: RT.daysBetween(today, due) < 0 };
    }
  });
  if (recheck) {
    if (recheck.overdue) state = 'over';
    else if (state === 'ok' || state === 'na' || state === 'none') state = 'soon';
  }
  return { rule: rule, co2e: co2, lastCheck: lastCheck, nextDue: nextDue, state: state, text: text, recheck: recheck };
};

RT.attention = function () {
  return RT.data.equip.filter(function (e) { return RT.equipStatus(e).state === 'over'; }).length;
};

function stateBadge(s) {
  const map = { na: ['na', 'No checks needed'], ok: ['ok', 'In date'], soon: ['warn', 'Due soon'], over: ['bad', 'Overdue'], none: ['warn', 'No check recorded'] };
  const m = map[s.state];
  return RT.badge(m[0], m[1]);
}

function findEq(id) { return RT.data.equip.filter(function (e) { return e.id === id; })[0]; }

function recordText(eq) {
  const st = RT.equipStatus(eq);
  const lines = [];
  lines.push('REFRIGERANT RECORD: ' + eq.name);
  if (eq.site) lines.push('Site: ' + eq.site);
  lines.push('Refrigerant: ' + eq.ref + '  Charge: ' + RT.fmt(eq.kg, 2) + ' kg  CO2e: ' + RT.fmt(st.co2e, 2) + ' t');
  lines.push('Hermetically sealed: ' + (eq.hermetic ? 'yes' : 'no') + '  Leak detection system: ' + (eq.detector ? 'yes' : 'no'));
  if (eq.installed) lines.push('Installed: ' + RT.fmtDate(eq.installed));
  lines.push('Leak check rule: ' + st.rule.note);
  if (st.lastCheck) lines.push('Last leak check: ' + RT.fmtDate(st.lastCheck));
  if (st.nextDue) lines.push('Next due: ' + RT.fmtDate(st.nextDue));
  if (eq.notes) lines.push('Notes: ' + eq.notes);
  lines.push('');
  lines.push('HISTORY (oldest first)');
  RT.entriesOf(eq).slice().reverse().forEach(function (e) {
    let l = RT.fmtDate(e.date) + '  ' + TLABEL[e.type];
    if (e.kg) l += '  ' + RT.fmt(e.kg, 2) + ' kg';
    if (e.result) l += '  (' + e.result + ')';
    if (e.by) l += '  by ' + e.by;
    if (e.note) l += '  - ' + e.note;
    lines.push(l);
  });
  const add = (eq.entries || []).filter(function (e) { return e.type === 'added'; }).reduce(function (a, e) { return a + (e.kg || 0); }, 0);
  const rec = (eq.entries || []).filter(function (e) { return e.type === 'recovered'; }).reduce(function (a, e) { return a + (e.kg || 0); }, 0);
  lines.push('');
  lines.push('Total added: ' + RT.fmt(add, 2) + ' kg   Total recovered: ' + RT.fmt(rec, 2) + ' kg');
  return lines.join('\n');
}

function checkbox(label, checked, onchange) {
  return h('label', { class: 'f', style: 'display:flex;gap:10px;align-items:center' },
    h('input', { type: 'checkbox', checked: checked, style: 'width:24px;height:24px;flex:none', onchange: function (e) { onchange(e.target.checked); } }),
    h('span', { style: 'margin:0;color:var(--ink);font-size:16px' }, label));
}
RT.checkbox = checkbox;

// ---------- list ----------
function listView() {
  const node = h('div');
  const bad = RT.attention();
  if (bad) node.append(h('div', { class: 'notice' }, bad + (bad === 1 ? ' machine is' : ' machines are') + ' overdue for a leak check or a recheck after repair.'));
  node.append(h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: function () { location.hash = '#log/new'; } }, 'Add machine')));
  if (!RT.data.equip.length) {
    node.append(h('div', { class: 'card' },
      h('p', null, 'No machines yet. Add each machine you service with its refrigerant and charge. The app works out the CO2e, whether leak checks are required, how often, and when the next one is due.'),
      h('p', { class: 'muted' }, 'Keep a backup (Settings) because this data lives only on this device.')));
  }
  RT.data.equip.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (eq) {
    const st = RT.equipStatus(eq);
    node.append(h('button', { class: 'item', onclick: function () { location.hash = '#log/e/' + eq.id; } },
      h('div', { class: 't' }, eq.name, stateBadge(st)),
      h('div', { class: 'muted' }, (eq.site ? eq.site + ' · ' : '') + eq.ref + ' · ' + RT.fmt(eq.kg, 2) + ' kg · ' + RT.fmt(st.co2e, 1) + ' t CO2e'),
      h('div', { class: 'small muted' }, st.recheck ? 'Recheck after repair due ' + RT.fmtDate(st.recheck.due) : st.text)));
  });
  return { title: 'Service log', node: node };
}

// ---------- edit ----------
function editView(id) {
  const existing = id ? findEq(id) : null;
  const eq = existing ? JSON.parse(JSON.stringify(existing)) : { id: RT.uid(), name: '', site: '', ref: 'R410A', kg: '', hermetic: false, detector: false, installed: '', notes: '', entries: [] };
  const node = h('div');
  const preview = h('div', { class: 'card' });
  function drawPreview() {
    const kg = RT.num(eq.kg);
    const tmp = Object.assign({}, eq, { kg: kg });
    const co2 = RT.co2e(eq.ref, kg);
    const rule = RT.leakRule(tmp);
    preview.replaceChildren(
      RT.kv('CO2e', isFinite(co2) ? RT.fmt(co2, 2) + ' tonnes' : '-'),
      RT.kv('GWP used', RT.REF[eq.ref].gwp),
      h('p', { class: 'small', style: 'margin:8px 0 0' }, rule.note));
  }
  node.append(
    RT.field('Machine name', h('input', { type: 'text', value: eq.name, placeholder: 'e.g. Chiller 2', oninput: function (e) { eq.name = e.target.value; } })),
    RT.field('Site or location (optional)', h('input', { type: 'text', value: eq.site, oninput: function (e) { eq.site = e.target.value; } })),
    RT.field('Refrigerant', RT.select(RT.refOptions(RT.ORDER), eq.ref, function (e) { eq.ref = e.target.value; drawPreview(); })),
    RT.field('Charge (kg)', RT.numInput(eq.kg, function (v) { eq.kg = v; drawPreview(); }, 'from the nameplate')),
    checkbox('Hermetically sealed and labelled as such', eq.hermetic, function (c) { eq.hermetic = c; drawPreview(); }),
    checkbox('Leak detection system fitted', eq.detector, function (c) { eq.detector = c; drawPreview(); }),
    RT.field('Installed or commissioned (optional)', h('input', { type: 'date', value: eq.installed, onchange: function (e) { eq.installed = e.target.value; } }), 'Used as the start date if no leak check has been logged yet.'),
    RT.field('Notes (optional)', h('textarea', { oninput: function (e) { eq.notes = e.target.value; } }, eq.notes)),
    preview,
    h('div', { class: 'btns' },
      h('button', { class: 'btn', onclick: function () {
        const kg = RT.num(eq.kg);
        if (!eq.name.trim()) return RT.toast('Enter a name');
        if (!(kg > 0)) return RT.toast('Enter the charge in kg');
        eq.name = eq.name.trim();
        eq.kg = kg;
        if (existing) { Object.assign(existing, eq); }
        else RT.data.equip.push(eq);
        RT.save();
        location.hash = '#log/e/' + eq.id;
      } }, 'Save'),
      h('button', { class: 'btn sec', onclick: function () { history.back(); } }, 'Cancel')));
  drawPreview();
  return { title: existing ? 'Edit machine' : 'Add machine', node: node, back: existing ? '#log/e/' + id : '#log' };
}

// ---------- detail ----------
function detailView(id) {
  const eq = findEq(id);
  if (!eq) { location.hash = '#log'; return { title: 'Service log', node: h('div') }; }
  const st = RT.equipStatus(eq);
  const node = h('div');

  const summary = h('div', { class: 'card' },
    h('div', { class: 't', style: 'font-size:18px;font-weight:600' }, eq.name, stateBadge(st)),
    eq.site ? h('div', { class: 'muted' }, eq.site) : null,
    RT.kv('Refrigerant', eq.ref + ' (GWP ' + RT.REF[eq.ref].gwp + ')'),
    RT.kv('Charge', RT.fmt(eq.kg, 2) + ' kg'),
    RT.kv('CO2e', RT.fmt(st.co2e, 2) + ' t'),
    RT.kv('Last leak check', st.lastCheck ? RT.fmtDate(st.lastCheck) : 'none recorded'),
    RT.kv('Next due', st.nextDue ? RT.fmtDate(st.nextDue) : '-'),
    h('p', { class: 'small', style: 'margin:8px 0 0' }, st.rule.note),
    st.recheck ? h('div', { class: 'notice', style: 'margin-top:10px' }, 'Leak repaired on ' + RT.fmtDate(st.recheck.repairDate) + '. Recheck needed by ' + RT.fmtDate(st.recheck.due) + (st.recheck.overdue ? ' (overdue).' : '.')) : null,
    eq.notes ? h('p', { class: 'small muted', style: 'margin:8px 0 0' }, eq.notes) : null);
  eq.photos = eq.photos || [];
  summary.append(h('div', { class: 'small muted', style: 'margin:10px 0 6px' }, 'Machine photos (nameplate, installation)'), RT.photoStrip(eq.photos, { onchange: function () { RT.save(); } }));
  node.append(summary);

  // add entry
  const f = { date: RT.todayISO(), type: 'leak_check', kg: '', result: 'No leak found', note: '', photos: [], by: RT.data.settings.engineer || '' };
  const form = h('div', { class: 'card' });
  function drawForm() {
    const kids = [h('h3', { style: 'margin-top:0' }, 'Add entry')];
    kids.push(h('div', { class: 'row' },
      RT.field('Date', h('input', { type: 'date', value: f.date, onchange: function (e) { f.date = e.target.value; } })),
      RT.field('Type', RT.select(TYPES, f.type, function (e) { f.type = e.target.value; drawForm(); }))));
    if (f.type === 'added' || f.type === 'recovered') kids.push(RT.field('Quantity (kg)', RT.numInput(f.kg, function (v) { f.kg = v; })));
    if (f.type === 'leak_check') kids.push(RT.field('Result', RT.select(['No leak found', 'Leak found'], f.result, function (e) { f.result = e.target.value; })));
    kids.push(RT.field('Note (optional)', h('input', { type: 'text', value: f.note, oninput: function (e) { f.note = e.target.value; } })));
    kids.push(h('div', { class: 'small muted', style: 'margin:4px 0 6px' }, 'Photos (optional)'), RT.photoStrip(f.photos, {}));
    kids.push(RT.field('Engineer (optional)', h('input', { type: 'text', value: f.by, oninput: function (e) { f.by = e.target.value; } })));
    kids.push(h('button', { class: 'btn', onclick: function () {
      if (!RT.parseISO(f.date)) return RT.toast('Pick a date');
      const entry = { id: RT.uid(), date: f.date, type: f.type, note: f.note.trim(), by: f.by.trim() };
      if (f.type === 'added' || f.type === 'recovered') {
        const kg = RT.num(f.kg);
        if (!(kg > 0)) return RT.toast('Enter the quantity in kg');
        entry.kg = kg;
      }
      if (f.type === 'leak_check') entry.result = f.result;
      if (f.photos.length) entry.photos = f.photos.slice();
      eq.entries = eq.entries || [];
      eq.entries.push(entry);
      if (f.by.trim() && !RT.data.settings.engineer) RT.data.settings.engineer = f.by.trim();
      RT.save();
      RT.toast(f.type === 'leak_check' && f.result === 'Leak found' ? 'Saved. Repair without delay, then recheck within one month.' : 'Saved');
      RT.rerender();
    } }, 'Save entry'));
    form.replaceChildren.apply(form, kids);
  }
  drawForm();
  node.append(form);

  // history
  node.append(h('h2', null, 'History'));
  const list = RT.entriesOf(eq);
  if (!list.length) node.append(h('p', { class: 'muted' }, 'No entries yet.'));
  list.forEach(function (e) {
    node.append(h('div', { class: 'card' },
      h('div', { style: 'display:flex;justify-content:space-between;gap:8px' },
        h('b', null, TLABEL[e.type] + (e.kg ? ' · ' + RT.fmt(e.kg, 2) + ' kg' : '')),
        h('span', { class: 'muted' }, RT.fmtDate(e.date))),
      e.result ? h('div', { class: e.result === 'Leak found' ? 'st-bad' : 'st-ok' }, e.result) : null,
      e.note ? h('div', { class: 'small' }, e.note) : null,
      e.by ? h('div', { class: 'small muted' }, 'By ' + e.by) : null,
      e.photos && e.photos.length ? RT.photoStrip(e.photos, { onchange: function () { RT.save(); } }) : null,
      h('button', { class: 'btn dng sm noprint', style: 'margin-top:8px', onclick: function () {
        if (!confirm('Delete this entry?')) return;
        RT.photos.delMany(e.photos);
        eq.entries = eq.entries.filter(function (x) { return x.id !== e.id; });
        RT.save(); RT.rerender();
      } }, 'Delete')));
  });

  node.append(h('div', { class: 'btns' },
    h('button', { class: 'btn sec', onclick: function () { RT.copy(recordText(eq)); } }, 'Copy record'),
    h('button', { class: 'btn sec', onclick: function () { RT.share('Refrigerant record: ' + eq.name, recordText(eq)); } }, 'Share'),
    h('button', { class: 'btn sec', onclick: function () { window.print(); } }, 'Print'),
    h('button', { class: 'btn sec', onclick: function () { location.hash = '#log/edit/' + eq.id; } }, 'Edit machine'),
    h('button', { class: 'btn dng', onclick: function () {
      if (!confirm('Delete this machine and its whole history?')) return;
      RT.photos.delMany(eq.photos);
      (eq.entries || []).forEach(function (x) { RT.photos.delMany(x.photos); });
      RT.data.equip = RT.data.equip.filter(function (x) { return x.id !== eq.id; });
      RT.save(); location.hash = '#log';
    } }, 'Delete machine')));
  return { title: eq.name, node: node, back: '#log' };
}

RT.views.log = function (args) {
  if (args[0] === 'new') return editView(null);
  if (args[0] === 'edit') return editView(args[1]);
  if (args[0] === 'e') return detailView(args[1]);
  return listView();
};
})();
