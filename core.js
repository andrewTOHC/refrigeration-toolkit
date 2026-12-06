(function () {
'use strict';
const RT = window.RT = {};
RT.REF = window.REFDATA.refs;
RT.ORDER = window.REFDATA.order;
RT.SIZING = window.REFDATA.sizing;
RT.ATM = 1.01325;

RT.h = function (tag, attrs) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  const kids = Array.prototype.slice.call(arguments, 2);
  (function add(list) {
    list.forEach(function (c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) return add(c);
      el.append(c.nodeType ? c : document.createTextNode(String(c)));
    });
  })(kids);
  return el;
};
const h = RT.h;

const KEY = 'rt_v1';
let mem = null;
function load() {
  try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return mem; }
}
function blank() { return { equip: [], jobs: [], settings: { engineer: '' }, draft: null, hideInstall: false }; }
RT.normalise = function (d) {
  const b = blank();
  d = d && typeof d === 'object' ? d : {};
  return {
    equip: Array.isArray(d.equip) ? d.equip : b.equip,
    jobs: Array.isArray(d.jobs) ? d.jobs : b.jobs,
    settings: Object.assign(b.settings, d.settings || {}),
    draft: d.draft || null,
    hideInstall: !!d.hideInstall
  };
};
RT.data = RT.normalise(load());
RT.save = function () {
  try { localStorage.setItem(KEY, JSON.stringify(RT.data)); RT.saveError = false; }
  catch (e) { RT.saveError = true; mem = JSON.parse(JSON.stringify(RT.data)); }
};

RT.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
RT.pad = function (n) { return (n < 10 ? '0' : '') + n; };
RT.todayISO = function () {
  const d = new Date();
  return d.getFullYear() + '-' + RT.pad(d.getMonth() + 1) + '-' + RT.pad(d.getDate());
};
RT.parseISO = function (s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3]);
};
RT.toISO = function (d) { return d.getFullYear() + '-' + RT.pad(d.getMonth() + 1) + '-' + RT.pad(d.getDate()); };
RT.addMonths = function (iso, n) {
  const d = RT.parseISO(iso);
  if (!d) return null;
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return RT.toISO(d);
};
RT.daysBetween = function (a, b) {
  const da = RT.parseISO(a), db = RT.parseISO(b);
  if (!da || !db) return null;
  return Math.round((db - da) / 86400000);
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
RT.fmtDate = function (iso) {
  const d = RT.parseISO(iso);
  return d ? d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() : '';
};
RT.num = function (v) {
  if (v == null) return NaN;
  const s = String(v).trim().replace(',', '.');
  if (s === '') return NaN;
  return Number(s);
};
RT.fmt = function (n, dp) {
  if (n == null || !isFinite(n)) return '-';
  return Number(n).toFixed(dp == null ? 1 : dp);
};

RT.toast = function (msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(RT._tt);
  RT._tt = setTimeout(function () { t.classList.remove('show'); }, 2200);
};
RT.copy = function (text) {
  const done = function () { RT.toast('Copied'); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { fallback(); });
  } else fallback();
  function fallback() {
    const ta = h('textarea', { style: 'position:fixed;left:-999px;top:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { RT.toast('Could not copy'); }
    ta.remove();
  }
};
RT.share = function (title, text) {
  if (navigator.share) navigator.share({ title: title, text: text }).catch(function () {});
  else RT.copy(text);
};

RT.field = function (label, input, hint) {
  return h('label', { class: 'f' }, h('span', null, label), input, hint ? h('span', { class: 'small muted' }, hint) : null);
};
RT.select = function (opts, value, onchange) {
  const s = h('select', { onchange: onchange });
  opts.forEach(function (o) {
    const v = typeof o === 'string' ? o : o.v;
    const l = typeof o === 'string' ? o : o.l;
    s.append(h('option', { value: v, selected: v === value }, l));
  });
  return s;
};
RT.numInput = function (value, oninput, ph) {
  return h('input', { type: 'text', inputmode: 'decimal', value: value == null ? '' : value, placeholder: ph || '', oninput: function (e) { oninput(e.target.value); } });
};
RT.seg = function (opts, value, onpick) {
  const wrap = h('div', { class: 'seg' });
  opts.forEach(function (o) {
    const b = h('button', { type: 'button', class: o.v === value ? 'on' : '' }, o.l);
    b.addEventListener('click', function () {
      Array.prototype.forEach.call(wrap.children, function (c) { c.classList.remove('on'); });
      b.classList.add('on');
      onpick(o.v);
    });
    wrap.append(b);
  });
  return wrap;
};
RT.badge = function (kind, text) { return h('span', { class: 'badge b-' + kind }, text); };
RT.kv = function (k, v) { return h('div', { class: 'kv' }, h('span', null, k), h('span', null, v)); };

RT.refOptions = function (ids) {
  return ids.map(function (id) { return { v: id, l: id }; });
};

RT.views = {};
RT.currentTitle = '';
RT.render = function () {
  const hash = (location.hash || '#home').slice(1);
  const parts = hash.split('/');
  const name = RT.views[parts[0]] ? parts[0] : 'home';
  const view = RT.views[name](parts.slice(1));
  const back = name === 'home' ? null : (view.back || '#home');
  const app = document.getElementById('app');
  app.replaceChildren(
    h('header', { class: 'top' },
      back ? h('button', { 'aria-label': 'Back', onclick: function () { location.hash = back; } }, '‹ Back') : null,
      h('h1', null, view.title || 'Refrigeration Toolkit'),
      view.action || null),
    h('main', null, view.node),
    h('footer', null,
      'An aid for trained engineers, not a substitute for the F-Gas regulations, BS EN 378, manufacturer data or your own training. Check anything important against current sources. Data is stored on this device only.')
  );
  window.scrollTo(0, 0);
};
RT.rerender = function () {
  const y = window.scrollY;
  RT.render();
  window.scrollTo(0, y);
};
RT.interp = function (xs, ys, x) {
  if (!xs.length) return NaN;
  if (x < xs[0]) return NaN;
  if (x > xs[xs.length - 1]) return NaN;
  for (let i = 0; i < xs.length - 1; i++) {
    if (x >= xs[i] && x <= xs[i + 1]) {
      const f = (x - xs[i]) / (xs[i + 1] - xs[i]);
      return ys[i] + f * (ys[i + 1] - ys[i]);
    }
  }
  return NaN;
};
})();
