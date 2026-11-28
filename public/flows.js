/* HR – OUTSIDE PUNCHES and WHO VERIFIES / APPROVES (21-11-2026, step 21; the pictures he approved: 13, 16, 17, 18). hr.js opens it:
 * HRFLOW.open(page, me). "Outside punches": every punch made outside a work place with its reason, voice and photos – what waits for
 * ME, what I approved, what I rejected (and, for the HR office, everything of the site). A step is decided by the person it waits for,
 * one after the other. "Who verifies / approves": set person by person (or for the site), in the order they decide.
 * Every text of a person is put in as TEXT, never as HTML. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  var api = function (action, body) { return window.HRAPI('api/hr', Object.assign({ action: action }, body || {})); };
  var V = { me: null, view: 'list', tab: 'waiting', all: false, data: null, who: null, steps: null };
  var can = function (k) { return window.HRCAN ? window.HRCAN(k) : true; };
  var dmy = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('-') : ''; };
  var hm = function (iso) { return iso ? new Date(Date.parse(iso) + 19800000).toISOString().slice(11, 16) : ''; };
  function toast(t, bad) { var e = $('toast'); e.textContent = t; e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, bad ? 8000 : 3500); }
  function fail(e) { toast(e && e.message ? e.message : 'HR did not answer – try again.', true); }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function head(sub) { if (window.HRHEAD) window.HRHEAD.set('Outside punches', sub, []); }
  function chip(c, text) { return el('span', 'dz-chip ' + c, text); }
  var ST = { pending: ['y', 'Waiting'], approved: ['g', 'Approved'], rejected: ['r', 'Rejected'], cancelled: ['s', 'Cancelled'] };

  function draw() {
    var root = $('p_flow'); root.textContent = '';
    head('A punch made outside a work place – with its reason, voice and photos. It counts only when the last step approved it.');
    var tabs = el('div', 'rb-tabs'); [['list', 'Outside punches'], ['steps', 'Who verifies / approves']].forEach(function (x) { tabs.appendChild(btn(V.view === x[0] ? 'on' : '', x[1], function () { V.view = x[0]; draw(); })); }); root.appendChild(tabs);
    var body = el('div'); body.id = 'fl_body'; root.appendChild(body);
    if (V.view === 'steps') steps(body); else list(body);
  }

  /* ───── the list: Waiting · Approved · Rejected ───── */
  function list(body) {
    var bar = el('div', 'fl-bar'), tabs = el('div', 'rb-tabs fl-sub');
    [['waiting', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected']].forEach(function (x) { var b = btn(V.tab === x[0] ? 'on' : '', x[1], function () { V.tab = x[0]; V.data = null; draw(); }); b.id = 'fl_tab_' + x[0]; tabs.appendChild(b); });
    bar.appendChild(tabs);
    if (V.data && V.data.may_all) { var lb = el('label', 'sw'), cb = el('input'); cb.type = 'checkbox'; cb.id = 'fl_all'; cb.checked = V.all; cb.onchange = function () { V.all = cb.checked; V.data = null; draw(); }; lb.appendChild(cb); lb.appendChild(el('span', '', 'Everything of this site (not only mine)')); bar.appendChild(lb); }
    body.appendChild(bar);
    var box = el('div'); box.id = 'fl_list'; body.appendChild(box);
    if (!V.data) { box.appendChild(el('p', 'muted', 'Reading…')); api('flowList', { tab: V.tab, all: V.all ? 1 : 0 }).then(function (r) { V.data = r; if (V.view === 'list') draw(); }, function (e) { box.textContent = ''; box.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer – try again.')); }); return; }
    var rows = (V.data.rows || []).filter(function (f) { return f.kind === 'outside_punch'; });      // (a new employee's steps are on their own page – New employees)
    if (!rows.length) { box.appendChild(el('p', 'none', V.tab === 'waiting' ? 'Nothing waits ' + (V.all ? 'on this site.' : 'for you.') : 'Nothing here yet.')); return; }
    var t = el('table', 'fl-tbl'), hr = el('tr'); ['Employee', 'Punch', 'Nearest work place', 'Reason', 'Proof', 'Stands at', ''].forEach(function (h) { hr.appendChild(el('th', '', h)); }); t.appendChild(hr);
    rows.forEach(function (f) {
      var tr = el('tr'), c;
      c = el('td'); c.appendChild(el('b', '', f.name || '–')); c.appendChild(el('div', 'muted', [f.code, f.site].filter(Boolean).join(' · '))); tr.appendChild(c);
      tr.appendChild(el('td', '', (f.punch === 'out' ? 'OUT' : 'IN') + ' · ' + dmy(f.day) + ' ' + hm(f.at)));
      c = el('td'); c.appendChild(el('div', '', f.place || '–')); c.appendChild(el('div', 'fl-far', f.distance ? f.distance + ' away' : '')); tr.appendChild(c);
      tr.appendChild(el('td', 'fl-why', f.reason));
      tr.appendChild(el('td', '', (f.voice ? 'Voice · ' : '') + f.photos + (f.photos === 1 ? ' photo' : ' photos')));
      c = el('td'); var st = ST[f.status] || ['s', f.status]; c.appendChild(chip(st[0], f.status === 'pending' ? 'Step ' + (f.step + 1) + ' of ' + f.of : st[1])); c.appendChild(el('div', 'muted', f.status === 'pending' ? f.waits : f.status === 'rejected' ? f.note : '')); tr.appendChild(c);
      c = el('td'); c.appendChild(btn('sm', 'Open', function () { open(f.id); })); tr.appendChild(c);
      t.appendChild(tr);
    });
    box.appendChild(t);
  }

  /* ───── one punch: where, how far, the reason, the voice, the photos – and the decision ───── */
  function open(id) {
    api('flowOpen', { id: id }).then(function (r) { sheet(r.flow); }, fail);
  }
  function sheet(f) {
    var d = el('div', 'dlg'), s = el('div', 'sheet fl-sheet'), close = function () { document.removeEventListener('keydown', key); d.remove(); }, key = function (e) { if (e.key === 'Escape') close(); };
    d.onclick = function (e) { if (e.target === d) close(); };
    s.appendChild(el('h2', '', (f.name || '') + ' – ' + (f.punch === 'out' ? 'PUNCH OUT' : 'PUNCH IN') + ' from outside'));
    s.appendChild(el('p', 'sub', dmy(f.day) + ' ' + hm(f.at) + ' · ' + [f.code, f.site].filter(Boolean).join(' · ')));
    var near = el('div', 'fl-box'); near.appendChild(el('b', '', 'Where he was'));
    (f.near || []).forEach(function (n, i) { near.appendChild(el('div', i ? 'muted' : 'fl-far', (i ? 'Next: ' : 'Nearest work place: ') + n.name + ' – ' + n.distance + ' away')); });
    if (!(f.near || []).length && f.place) near.appendChild(el('div', 'fl-far', 'Nearest work place: ' + f.place + ' – ' + f.distance + ' away'));
    if (typeof f.lat === 'number' && typeof f.lng === 'number') { var a = el('a', 'fl-map', 'Open the place on the map'); a.href = 'https://www.google.com/maps?q=' + f.lat + ',' + f.lng; a.target = '_blank'; a.rel = 'noopener'; near.appendChild(a); near.appendChild(el('div', 'muted', f.lat.toFixed(5) + ', ' + f.lng.toFixed(5) + (f.accuracy_m ? ' · exact to ' + Math.round(f.accuracy_m) + ' m' : ''))); }
    s.appendChild(near);
    var why = el('div', 'fl-box'); why.appendChild(el('b', '', 'Reason')); why.appendChild(el('p', 'fl-reason', f.reason));
    if (f.voice_url) { var au = el('audio'); au.controls = true; au.src = f.voice_url; au.preload = 'none'; why.appendChild(au); }
    s.appendChild(why);
    var ph = el('div', 'fl-box'); ph.appendChild(el('b', '', 'Proof photos (taken by the camera)')); var strip = el('div', 'fl-photos');
    (f.photo_list || []).forEach(function (p) { var fig = el('figure'), a = el('a'), im = el('img'); a.href = p.url; a.target = '_blank'; a.rel = 'noopener'; im.src = p.url; im.alt = 'Proof photo'; a.appendChild(im); fig.appendChild(a); fig.appendChild(el('figcaption', '', [p.at ? dmy(p.at) + ' ' + hm(p.at) : '', typeof p.lat === 'number' ? p.lat.toFixed(4) + ', ' + p.lng.toFixed(4) : ''].filter(Boolean).join(' · '))); strip.appendChild(fig); });
    if (f.selfie_url) { var fg = el('figure'), a2 = el('a'), i2 = el('img'); a2.href = f.selfie_url; a2.target = '_blank'; a2.rel = 'noopener'; i2.src = f.selfie_url; i2.alt = 'Punch photo'; a2.appendChild(i2); fg.appendChild(a2); fg.appendChild(el('figcaption', '', 'His punch photo')); strip.appendChild(fg); }
    ph.appendChild(strip); s.appendChild(ph);
    var st = el('div', 'fl-box'); st.appendChild(el('b', '', 'Step by step'));
    (f.chain || []).forEach(function (c, i) { var done = (f.steps || [])[i], row = el('div', 'fl-step'); row.appendChild(chip(done ? (done.ok ? 'g' : 'r') : c.here ? 'y' : 's', 'Step ' + (i + 1))); row.appendChild(el('span', '', (c.stage === 'verify' ? 'Verify' : 'Approve') + ' – ' + c.name + (done ? ' · ' + (done.ok ? 'done' : 'rejected') + ' ' + dmy(done.at) + ' ' + hm(done.at) + (done.note ? ' · ' + done.note : '') + (done.name && done.name !== c.name ? ' (by ' + done.name + ')' : '') : c.here ? ' · waiting' : ''))); st.appendChild(row); });
    s.appendChild(st);
    var er = el('p', 'err'); er.hidden = true; s.appendChild(er);
    var acts = el('div', 'acts'); acts.appendChild(btn('sec', 'Close', close));
    if (f.can) {
      var note = el('input'); note.type = 'text'; note.maxLength = 300; note.placeholder = 'Reason (compulsory for a reject)'; note.id = 'fl_note'; note.className = 'fl-note'; s.insertBefore(note, er);
      var go = function (ok) { return function () { api('flowDecide', { id: f.id, ok: ok, note: note.value }).then(function (r) { close(); toast(r.flow.status === 'approved' ? 'Approved – the punch counts.' : r.flow.status === 'rejected' ? 'Rejected – the punch does not count.' : 'Done – now it waits for: ' + r.flow.waits.replace(/^\w+: /, '')); V.data = null; draw(); }, function (e) { er.textContent = e.message || String(e); er.hidden = false; }); }; };
      var no = btn('danger', 'Reject', go(false)); no.id = 'fl_no'; acts.appendChild(no);
      var yes = btn('pri', f.stage === 'verify' ? 'Verify' : 'Approve', go(true)); yes.id = 'fl_yes'; acts.appendChild(yes);
    }
    s.appendChild(acts); d.appendChild(s); document.body.appendChild(d); document.addEventListener('keydown', key);
  }

  /* ───── who verifies / approves: the site's own steps, and a person's ───── */
  function steps(body) {
    body.appendChild(el('p', 'muted', 'Per person, not per role. The people of "Verifies" decide first, one after the other in this order; then the people of "Approves". A person with none of his own uses the site\'s steps; with none at all the HR office decides.'));
    var pick = el('div', 'fl-bar'), q = el('input'); q.type = 'search'; q.placeholder = 'Search an employee of this site…'; q.id = 'fl_who'; q.className = 'fl-note'; pick.appendChild(q);
    pick.appendChild(btn(V.who ? 'sec' : 'pri', 'The site\'s own steps', function () { V.who = null; V.steps = null; draw(); })); body.appendChild(pick);
    var found = el('div', 'fl-found'); body.appendChild(found); var timer = null;
    q.oninput = function () { clearTimeout(timer); timer = setTimeout(function () { var v = q.value.trim(); if (v.length < 2) { found.textContent = ''; return; } api('apprPick', { q: v, here: 1 }).then(function (r) { found.textContent = ''; (r.people || []).slice(0, 12).forEach(function (p) { found.appendChild(btn('sec fl-p', p.name + ' · ' + p.code, function () { V.who = p; V.steps = null; draw(); })); }); if (!(r.people || []).length) found.appendChild(el('span', 'muted', 'Nobody found on this site.')); }, fail); }, 250); };
    var box = el('div', 'fl-box'); box.id = 'fl_steps'; body.appendChild(box);
    if (!V.steps) { box.appendChild(el('p', 'muted', 'Reading…')); api('apprGet', V.who ? { id: V.who.id } : {}).then(function (r) { V.steps = { verify: (V.who ? r.own : r.site).verify.slice(), approve: (V.who ? r.own : r.site).approve.slice(), site: r.site, uses: r.uses, may: r.may, max: r.max, ids: {} }; if (V.view === 'steps') draw(); }, function (e) { box.textContent = ''; box.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer.')); }); return; }
    var S = V.steps; box.appendChild(el('h3', '', V.who ? V.who.name + ' · ' + V.who.code : 'The site\'s own steps'));
    if (V.who && S.uses !== 'own') box.appendChild(el('p', 'muted', S.uses === 'site' ? 'He has none of his own: the site\'s steps are used (' + S.site.verify.concat(S.site.approve).map(function (p) { return p.name; }).join(' → ') + ').' : 'Nobody is set for him or for the site: the HR office decides.'));
    [['verify', 'Verifies (first)'], ['approve', 'Approves (then)']].forEach(function (st) {
      var col = el('div', 'fl-col'); col.appendChild(el('b', '', st[1])); var listEl = el('div', 'fl-tags');
      S[st[0]].forEach(function (p, i) { var tag = el('span', 'fl-tag', (i + 1) + '. ' + p.name); if (S.may) { var x = btn('fl-x', '×', function () { S[st[0]].splice(i, 1); S.dirty = true; draw(); }); x.title = 'Take out'; tag.appendChild(x); if (i > 0) { var up = btn('fl-x', '↑', function () { var a = S[st[0]]; a.splice(i - 1, 0, a.splice(i, 1)[0]); S.dirty = true; draw(); }); up.title = 'Earlier'; tag.appendChild(up); } } listEl.appendChild(tag); });
      if (!S[st[0]].length) listEl.appendChild(el('span', 'muted', 'Nobody'));
      col.appendChild(listEl);
      if (S.may && S[st[0]].length < S.max) { var inp = el('input'); inp.type = 'search'; inp.placeholder = 'Add a person (any site)…'; inp.className = 'fl-note'; inp.id = 'fl_add_' + st[0]; var res = el('div', 'fl-found'), tm = null;
        inp.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { var v = inp.value.trim(); if (v.length < 2) { res.textContent = ''; return; } api('apprPick', { q: v }).then(function (r) { res.textContent = ''; (r.people || []).filter(function (p) { return !(V.who && p.id === V.who.id) && !S.verify.concat(S.approve).some(function (y) { return y.id === p.id || y.name === p.name; }); }).slice(0, 10).forEach(function (p) { res.appendChild(btn('sec fl-p', p.name + ' · ' + p.site, function () { S[st[0]].push({ id: p.id, name: p.name }); S.dirty = true; draw(); })); }); }, fail); }, 250); };
        col.appendChild(inp); col.appendChild(res); }
      box.appendChild(col);
    });
    if (S.may) { var save = btn('pri', 'Save', function () {
        if (S.verify.concat(S.approve).some(function (p) { return !p.id; })) return toast('A person of before has no sign-in e-mail any more – take him out and add him again.', true);
        api('apprSet', { id: V.who ? V.who.id : null, verify: S.verify.map(function (p) { return p.id; }), approve: S.approve.map(function (p) { return p.id; }) }).then(function () { toast('Saved.'); V.steps = null; draw(); }, fail);
      }); save.id = 'fl_save'; save.disabled = !S.dirty; box.appendChild(save); }
    else box.appendChild(el('p', 'muted', 'Only who may set the reporting manager can change this.'));
  }

  window.HRFLOW = {
    pages: [['outside', 'Outside punches']],
    has: function (page) { return page === 'outside'; },
    open: function (page, me) { V.me = me; V.data = null; V.steps = null; draw(); }
  };
})();
