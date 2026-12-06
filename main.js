(function () {
'use strict';
const RT = window.RT, h = RT.h;

function home() {
  const node = h('div');
  const bad = RT.attention();
  if (bad) node.append(h('button', { class: 'item', style: 'border-color:var(--bad)', onclick: function () { location.hash = '#log'; } },
    h('div', { class: 't st-bad' }, bad + (bad === 1 ? ' machine needs' : ' machines need') + ' attention'), h('div', { class: 'muted' }, 'Leak check or recheck overdue. Tap to see.')));
  if (RT.saveError) node.append(h('div', { class: 'notice' }, 'This browser is not letting the app save data. Your entries will be lost when you close it. Add the app to your home screen or check the privacy settings.'));
  const standalone = window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (!standalone && !RT.data.hideInstall) {
    node.append(h('div', { class: 'card' },
      h('b', null, 'Install it'),
      h('p', { class: 'small', style: 'margin:4px 0 8px' }, 'On iPhone tap Share, then Add to Home Screen. It then opens full screen, works with no signal, and keeps your data safer than a browser tab.'),
      h('button', { class: 'btn sec sm', onclick: function () { RT.data.hideInstall = true; RT.save(); RT.rerender(); } }, 'Hide this')));
  }
  const tiles = [
    ['log', 'LOG', 'Service log', 'Machines, CO2e, leak check dates, records'],
    ['jobs', 'JOB', 'Job checklists', 'Repair, install, service, pump down'],
    ['size', 'PIPE', 'Riser sizing', 'Oil return velocity and double risers'],
    ['recover', 'CYL', 'Recovery cylinder', 'Safe fill weight and room left'],
    ['fault', 'FIND', 'Fault finder', 'Gauge readings to likely faults'],
    ['gas', 'GAS', 'Gas and oil', 'GWP, safety class, oil, P-T lookup'],
    ['sh', 'S/H', 'Superheat and subcooling', 'Work them out from gauge and probe readings'],
    ['sums', 'SUMS', 'Evaporator and condenser', 'Coil, chiller and condenser duty and heat balance'],
    ['elec', 'ELEC', 'Electrical checks', 'Motor loading, imbalance, windings, megger, capacitor'],
    ['units', 'UNIT', 'Unit converter', 'Pressure, temperature, power, flow, pipe sizes']
  ];
  const grid = h('div', { class: 'grid' });
  tiles.forEach(function (t) {
    grid.append(h('button', { class: 'tile', onclick: function () { location.hash = '#' + t[0]; } },
      h('span', { class: 'ic' }, t[1]), h('b', null, t[2], t[0] === 'log' && bad ? RT.badge('bad', String(bad)) : null), h('span', { class: 'd' }, t[3])));
  });
  node.append(grid,
    h('p', { class: 'small muted', style: 'margin-top:16px' }, 'Made by Andrew Allan to sit alongside digital gauges and scales, for the jobs they do not cover.'));
  return {
    title: 'Refrigeration Toolkit', node: node,
    action: h('button', { 'aria-label': 'Settings', onclick: function () { location.hash = '#settings'; } }, 'Settings')
  };
}

function settings() {
  const node = h('div');
  node.append(
    h('div', { class: 'card' },
      RT.field('Your name (added to log entries)', h('input', { type: 'text', value: RT.data.settings.engineer || '', placeholder: 'e.g. A. Allan', oninput: function (e) { RT.data.settings.engineer = e.target.value; RT.save(); } })),
      h('p', { class: 'small muted', style: 'margin:0' }, 'You can add your certificate number here too if you want it on every entry.')));
  const box = h('textarea', { placeholder: 'Backup text appears here, or paste a backup to restore it', style: 'min-height:120px;font-family:ui-monospace,Menlo,monospace;font-size:13px' });
  const back = h('div', { class: 'card' },
    h('h3', { style: 'margin-top:0' }, 'Backup and restore'),
    h('p', { class: 'small' }, 'All data lives only on this device. Photos are stored separately on this device and are not included in the backup text, so keep the originals if they matter. Make a backup now and then, and before you clear browser data or change phone. Copy the text and save it in Notes or email it to yourself.'),
    box,
    h('div', { class: 'btns' },
      h('button', { class: 'btn', onclick: function () { box.value = JSON.stringify(RT.data); RT.copy(box.value); } }, 'Make and copy backup'),
      h('button', { class: 'btn sec', onclick: function () {
        const text = JSON.stringify(RT.data);
        const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'refrigeration-toolkit-backup-' + RT.todayISO() + '.json' });
        document.body.append(a); a.click(); a.remove();
      } }, 'Download file'),
      h('button', { class: 'btn sec', onclick: function () {
        let obj;
        try { obj = JSON.parse(box.value); } catch (e) { return RT.toast('That is not a valid backup'); }
        if (!obj || !Array.isArray(obj.equip)) return RT.toast('That is not a valid backup');
        if (!confirm('Replace everything on this device with the backup?')) return;
        RT.data = RT.normalise(obj); RT.save(); RT.toast('Restored'); location.hash = '#home';
      } }, 'Restore from text')));
  node.append(back,
    h('div', { class: 'card' },
      h('h3', { style: 'margin-top:0' }, 'About the numbers'),
      h('p', { class: 'small' }, 'Pressures, densities and viscosities come from the CoolProp property library. The newer blends (R407A, R407F, R448A, R449A, R452A, R454B, R513A) are calculated from their component gases and may differ slightly from maker tables. GWP values follow the F-gas Regulation tables. Leak check intervals follow the 5, 50 and 500 tonne CO2e bands, doubled with a leak detection system, with 10 tonnes for labelled hermetic equipment. Rules change, so check the current regulations and your certificate body for anything that matters.'),
      h('p', { class: 'small', style: 'margin:0' }, 'Version 1.2')),
    h('div', { class: 'btns' }, h('button', { class: 'btn dng', onclick: function () {
      if (!confirm('Delete ALL machines, jobs and settings on this device?')) return;
      if (!confirm('This cannot be undone. Delete everything?')) return;
      RT.data = RT.normalise(null); RT.save(); RT.toast('Cleared'); location.hash = '#home';
    } }, 'Delete all data')));
  return { title: 'Settings', node: node };
}

RT.views.home = home;
RT.views.settings = settings;

window.addEventListener('hashchange', RT.render);
RT.render();
if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist(); } catch (e) {} }
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
})();
