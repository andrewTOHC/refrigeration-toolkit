(function () {
'use strict';
const RT = window.RT, h = RT.h;
const DB = 'rt_photos', ST = 'p';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise(function (res, rej) {
    if (!window.indexedDB) return rej(new Error('No IndexedDB'));
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = function () { rq.result.createObjectStore(ST); };
    rq.onsuccess = function () { res(rq.result); };
    rq.onerror = function () { rej(rq.error); };
  });
  return dbp;
}
function tx(mode, fn) {
  return open().then(function (db) {
    return new Promise(function (res, rej) {
      const t = db.transaction(ST, mode);
      const rq = fn(t.objectStore(ST));
      t.oncomplete = function () { res(rq ? rq.result : undefined); };
      t.onerror = function () { rej(t.error); };
      t.onabort = function () { rej(t.error); };
    });
  });
}
RT.photos = {
  put: function (blob) { const id = RT.uid(); return tx('readwrite', function (s) { return s.put(blob, id); }).then(function () { return id; }); },
  get: function (id) { return tx('readonly', function (s) { return s.get(id); }); },
  del: function (id) { return tx('readwrite', function (s) { return s.delete(id); }).catch(function () {}); },
  delMany: function (ids) { (ids || []).forEach(function (i) { RT.photos.del(i); }); }
};

RT.resizeImage = function (file, max, q) {
  max = max || 1280; q = q || 0.78;
  return new Promise(function (res, rej) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function () {
      let w = img.naturalWidth, hh = img.naturalHeight;
      const k = Math.min(1, max / Math.max(w, hh));
      w = Math.round(w * k); hh = Math.round(hh * k);
      const c = document.createElement('canvas');
      c.width = w; c.height = hh;
      c.getContext('2d').drawImage(img, 0, 0, w, hh);
      URL.revokeObjectURL(url);
      c.toBlob(function (b) { b ? res(b) : rej(new Error('Could not encode')); }, 'image/jpeg', q);
    };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Could not read image')); };
    img.src = url;
  });
};

function viewer(id, onDelete) {
  RT.photos.get(id).then(function (blob) {
    if (!blob) return RT.toast('Photo not found');
    const url = URL.createObjectURL(blob);
    const ov = h('div', { class: 'pv noprint', style: 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:12px' });
    function close() { URL.revokeObjectURL(url); ov.remove(); }
    ov.append(
      h('img', { src: url, style: 'max-width:100%;max-height:75vh;object-fit:contain;border-radius:6px' }),
      h('div', { class: 'btns' },
        h('button', { class: 'btn sec', onclick: close }, 'Close'),
        navigator.canShare ? h('button', { class: 'btn sec', onclick: function () {
          const f = new File([blob], 'photo.jpg', { type: 'image/jpeg' });
          if (navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () {});
          else RT.toast('Sharing files is not supported here');
        } }, 'Share') : null,
        onDelete ? h('button', { class: 'btn dng', onclick: function () {
          if (!confirm('Delete this photo?')) return;
          close(); onDelete(id);
        } }, 'Delete') : null));
    document.body.append(ov);
  });
}

// ids: array of photo ids (mutated). opts.onchange called after add/delete. opts.readonly hides the add button.
RT.photoStrip = function (ids, opts) {
  opts = opts || {};
  const wrap = h('div', { class: 'pstrip' });
  const urls = [];
  function draw() {
    urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls.length = 0;
    wrap.replaceChildren();
    const row = h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center' });
    ids.forEach(function (id) {
      const im = h('img', { alt: 'photo', style: 'width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--line,#8884);cursor:pointer;background:#8882' });
      im.onclick = function () {
        viewer(id, opts.noDelete ? null : function (pid) {
          const ix = ids.indexOf(pid); if (ix >= 0) ids.splice(ix, 1);
          RT.photos.del(pid);
          if (opts.onchange) opts.onchange();
          draw();
        });
      };
      RT.photos.get(id).then(function (b) { if (b) { const u = URL.createObjectURL(b); urls.push(u); im.src = u; } });
      row.append(im);
    });
    if (!opts.readonly) {
      const inp = h('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none' });
      inp.onchange = function () {
        const files = Array.prototype.slice.call(inp.files || []);
        if (!files.length) return;
        let chain = Promise.resolve();
        files.forEach(function (f) {
          chain = chain.then(function () { return RT.resizeImage(f); }).then(function (b) { return RT.photos.put(b); }).then(function (id) { ids.push(id); });
        });
        chain.then(function () { if (opts.onchange) opts.onchange(); draw(); })
          .catch(function () { RT.toast('Could not save the photo'); draw(); });
      };
      row.append(inp, h('button', { class: 'btn sec', style: 'height:72px', onclick: function () { inp.click(); } }, ids.length ? '+ Photo' : 'Add photo'));
    } else if (!ids.length) {
      return;
    }
    wrap.append(row);
  }
  draw();
  return wrap;
};
})();
