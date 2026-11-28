/* HR – OUR TEAM and TRANSFERS (21-11-2026, step 21; the pictures he approved: 2, 10, 11). hr.js opens it: HRTEAM.open(page, me).
 * "Our team": every employee of every site – name, photo, designation, site, mobile, e-mail; the birthdays of today and the coming week
 * (the age, never the year). "Transfers": send a person to another site (some days / permanent); the new site sees who is coming, opens
 * his record and papers, and accepts (from which day, where he may punch, whom he reports to) or rejects with the reason.
 * Every text of a person is put in as TEXT, never as HTML. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  var api = function (action, body) { return window.HRAPI('api/hr', Object.assign({ action: action }, body || {})); };
  var V = { page: 'team', q: '', site: '', team: null, tab: 'in', setup: null, rows: null };
  var dmy = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('-') : ''; };
  var hm = function (iso) { return iso ? new Date(Date.parse(iso) + 19800000).toISOString().slice(11, 16) : ''; };
  var today = function () { return new Date(Date.now() + 19800000).toISOString().slice(0, 10); };
  var CAT = { staff: 'Staff', operator: 'Operator', driver: 'Driver', labour: 'Labour' };
  function toast(t, bad) { var e = $('toast'); e.textContent = t; e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, bad ? 8000 : 3500); }
  function fail(e) { toast(e && e.message ? e.message : 'HR did not answer – try again.', true); }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function chip(c, text) { return el('span', 'dz-chip ' + c, text); }
  function head(t, sub) { if (window.HRHEAD) window.HRHEAD.set(t, sub, []); }
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '').slice(0, 1) + (p.length > 1 ? p[p.length - 1].slice(0, 1) : '')).toUpperCase(); }
  function face(p, cls) { var a = el('span', 'tm-av ' + (cls || '')); if (p.photo) { var im = el('img'); im.src = p.photo; im.alt = ''; a.appendChild(im); } else a.textContent = initials(p.name); return a; }
  function field(label, node) { var d = el('div', 'tm-f'); d.appendChild(el('label', '', label)); d.appendChild(node); return d; }
  function input(type, id, val) { var i = el('input'); i.type = type; i.id = id; if (val !== undefined) i.value = val; i.className = 'fl-note'; return i; }
  var ST = { sent: ['y', 'Waiting'], accepted: ['g', 'Accepted'], rejected: ['r', 'Rejected'], cancelled: ['s', 'Taken back'], returned: ['b', 'Back'] };

  /* ───── OUR TEAM ───── */
  function team() {
    var root = $('p_team'); root.textContent = ''; head('Our team', 'Everybody of the company, at every site.');
    var bar = el('div', 'fl-bar'), q = input('search', 'tm_q', V.q); q.placeholder = 'Search name, mobile, site…'; bar.appendChild(q); root.appendChild(bar);
    var timer = null; q.oninput = function () { clearTimeout(timer); timer = setTimeout(function () { V.q = q.value.trim(); V.team = null; load(); }, 300); };
    var body = el('div'); body.id = 'tm_body'; root.appendChild(body);
    var load = function () { api('teamAll', { q: V.q, site: V.site }).then(function (r) { V.team = r; paint(); }, function (e) { body.textContent = ''; body.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer.')); }); };
    var paint = function () {
      var r = V.team; body.textContent = '';
      var chips = el('div', 'tm-sites'); chips.appendChild(btn('tm-s' + (V.site ? '' : ' on'), 'All sites · ' + r.total, function () { V.site = ''; V.team = null; load(); }));
      r.sites.forEach(function (s) { chips.appendChild(btn('tm-s' + (V.site === s.code ? ' on' : ''), s.code + ' · ' + s.count, function () { V.site = s.code; V.team = null; load(); })); }); body.appendChild(chips);
      if (r.birthdays.length && !V.q) { body.appendChild(el('h3', 'tm-h', 'Birthdays')); var bl = el('div', 'tm-bd'); bl.id = 'tm_bdays';
        r.birthdays.forEach(function (b) { var c = el('div', 'tm-b' + (b.today ? ' on' : '')); c.appendChild(face(b, 's')); var t = el('div'); t.appendChild(el('b', '', b.name)); t.appendChild(el('div', 'muted', [b.designation, b.site].filter(Boolean).join(' · '))); c.appendChild(t); c.appendChild(chip(b.today ? 'y' : 's', b.today ? 'Today' : b.day)); bl.appendChild(c); }); body.appendChild(bl); }
      body.appendChild(el('h3', 'tm-h', 'People'));
      var grid = el('div', 'tm-grid'); grid.id = 'tm_people';
      r.people.forEach(function (p) { var c = el('div', 'tm-card'); c.appendChild(face(p)); var t = el('div', 'tm-t'); t.appendChild(el('b', '', p.name)); t.appendChild(el('div', 'muted', [p.designation, CAT[p.category] || ''].filter(Boolean).join(' · '))); t.appendChild(el('div', 'tm-where', [p.site, p.department].filter(Boolean).join(' · ')));
        if (p.mobile) { var a = el('a', 'tm-l', p.mobile); a.href = 'tel:' + p.mobile; t.appendChild(a); } if (p.email) { var m = el('a', 'tm-l', p.email); m.href = 'mailto:' + p.email; t.appendChild(m); }
        if (p.birthday) t.appendChild(el('div', 'muted', 'Birthday ' + p.birthday + (p.age ? ' · ' + p.age + ' years' : ''))); c.appendChild(t); grid.appendChild(c); });
      if (!r.people.length) grid.appendChild(el('p', 'none', 'Nobody found.'));
      body.appendChild(grid);
      if (r.more) body.appendChild(el('p', 'muted', 'More people: search by name or choose a site.'));
    };
    if (V.team) paint(); else { body.appendChild(el('p', 'muted', 'Reading…')); load(); }
  }

  /* ───── TRANSFERS ───── */
  function transfers() {
    var root = $('p_team'); root.textContent = ''; head('Transfers', 'Send a person to another site – some days or permanent. The new site accepts; until then he may punch at a work place of any site.');
    if (!V.setup) { root.appendChild(el('p', 'muted', 'Reading…')); api('transferSetup', {}).then(function (r) { V.setup = r; transfers(); }, function (e) { root.textContent = ''; root.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer.')); }); return; }
    var tabs = el('div', 'rb-tabs'); [['in', 'Coming here' + (V.setup.coming ? ' · ' + V.setup.coming : '')], ['out', 'Sent from here']].concat(window.HRME && window.HRME.role === 'super' ? [['all', 'Every site']] : []).forEach(function (x) { var b = btn(V.tab === x[0] ? 'on' : '', x[1], function () { V.tab = x[0]; V.rows = null; transfers(); }); b.id = 'tr_tab_' + x[0]; tabs.appendChild(b); }); root.appendChild(tabs);
    if (V.setup.may) { var nb = btn('pri', 'Transfer an employee', sendSheet); nb.id = 'tr_new'; var bar = el('div', 'fl-bar'); bar.appendChild(nb); root.appendChild(bar); }
    var box = el('div'); box.id = 'tr_list'; root.appendChild(box);
    if (!V.rows) { box.appendChild(el('p', 'muted', 'Reading…')); api('transferList', { dir: V.tab }).then(function (r) { V.rows = r.rows; transfers(); }, function (e) { box.textContent = ''; box.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer.')); }); return; }
    if (!V.rows.length) { box.appendChild(el('p', 'none', V.tab === 'in' ? 'Nobody is coming to this site.' : 'Nothing here yet.')); return; }
    var t = el('table', 'fl-tbl'), hr = el('tr'); ['Employee', 'From → to', 'How long', 'Leaves', 'Reason', 'Stands at', ''].forEach(function (h) { hr.appendChild(el('th', '', h)); }); t.appendChild(hr);
    V.rows.forEach(function (x) { var tr = el('tr'), c, e = x.employee || {};
      c = el('td'); c.appendChild(el('b', '', e.name || '–')); c.appendChild(el('div', 'muted', [e.code, e.designation].filter(Boolean).join(' · '))); tr.appendChild(c);
      tr.appendChild(el('td', '', x.from_site + ' → ' + x.to_site));
      tr.appendChild(el('td', '', x.mode === 'days' ? 'Up to ' + dmy(x.to_day) : 'Permanent'));
      tr.appendChild(el('td', '', dmy(x.leaves_at.slice(0, 10) === x.from_day ? x.from_day : x.from_day) + ' ' + hm(x.leaves_at)));
      tr.appendChild(el('td', 'fl-why', x.reason));
      c = el('td'); var st = ST[x.status] || ['s', x.status]; c.appendChild(chip(st[0], st[1])); c.appendChild(el('div', 'muted', x.status === 'sent' ? (x.travel ? 'On his way – may punch at any site' : 'Leaves later') : x.status === 'accepted' ? 'From ' + dmy(x.start_day) + ' · by ' + x.decided_by : x.reject_reason || '')); tr.appendChild(c);
      c = el('td'); c.appendChild(btn('sm', 'Open', function () { openSheet(x.id); })); tr.appendChild(c); t.appendChild(tr); });
    box.appendChild(t);
  }
  function sheetOf(title, sub) {
    var d = el('div', 'dlg'), s = el('div', 'sheet fl-sheet'), close = function () { document.removeEventListener('keydown', key); d.remove(); }, key = function (e) { if (e.key === 'Escape') close(); };
    d.onclick = function (e) { if (e.target === d) close(); }; s.appendChild(el('h2', '', title)); if (sub) s.appendChild(el('p', 'sub', sub));
    var er = el('p', 'err'); er.hidden = true; var acts = el('div', 'acts'); acts.appendChild(btn('sec', 'Close', close));
    d.appendChild(s); document.body.appendChild(d); document.addEventListener('keydown', key);
    return { s: s, close: close, acts: acts, err: function (e) { er.textContent = e && e.message ? e.message : String(e); er.hidden = false; }, end: function () { s.appendChild(er); s.appendChild(acts); } };
  }
  // a small people search: picks into a list of tags. one: only one person
  function picker(box, id, body, one, list, redraw) {
    var inp = input('search', id); inp.placeholder = 'Search a person…'; var res = el('div', 'fl-found'), tm = null;
    inp.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { var v = inp.value.trim(); if (v.length < 2) { res.textContent = ''; return; } api('apprPick', Object.assign({ q: v }, body)).then(function (r) { res.textContent = ''; (r.people || []).filter(function (p) { return !list.some(function (y) { return y.id === p.id; }); }).slice(0, 10).forEach(function (p) { res.appendChild(btn('sec fl-p', p.name + ' · ' + p.code + ' · ' + p.site, function () { if (one) list.length = 0; list.push(p); redraw(); })); }); if (!(r.people || []).length) res.appendChild(el('span', 'muted', 'Nobody found.')); }, fail); }, 250); };
    box.appendChild(inp); box.appendChild(res);
  }
  function sendSheet() {
    var sh = sheetOf('Transfer an employee', 'From ' + V.setup.site + ' to another site.'), who = [], body = el('div'); sh.s.appendChild(body);
    var draw = function () { body.textContent = '';
      var wb = el('div', 'fl-box'); wb.appendChild(el('b', '', 'Employee')); var tags = el('div', 'fl-tags'); who.forEach(function (p) { var t = el('span', 'fl-tag', p.name + ' · ' + p.code); t.appendChild(btn('fl-x', '×', function () { who.length = 0; draw(); })); tags.appendChild(t); }); wb.appendChild(tags); if (!who.length) picker(wb, 'tr_who', { here: 1 }, true, who, draw); body.appendChild(wb);
      var f = el('div', 'fl-box tm-form'), to = el('select'); to.id = 'tr_to'; to.className = 'fl-note'; to.appendChild(el('option', '', 'Choose the site…')).value = ''; V.setup.sites.forEach(function (x) { var o = el('option', '', x.name && x.name !== x.code ? x.code + ' – ' + x.name : x.code); o.value = x.code; to.appendChild(o); }); to.value = draw.to || ''; to.onchange = function () { draw.to = to.value; };
      f.appendChild(field('To site (every site)', to));
      var mode = el('select'); mode.id = 'tr_mode'; mode.className = 'fl-note'; [['permanent', 'Permanent'], ['days', 'Some days']].forEach(function (x) { var o = el('option', '', x[1]); o.value = x[0]; mode.appendChild(o); }); mode.value = draw.mode || 'permanent'; mode.onchange = function () { draw.mode = mode.value; draw(); }; f.appendChild(field('How long', mode));
      var lv = input('datetime-local', 'tr_leaves', draw.leaves || (today() + 'T' + hm(new Date().toISOString()))); lv.onchange = function () { draw.leaves = lv.value; }; f.appendChild(field('Leaves ' + V.setup.site + ' on', lv));
      if ((draw.mode || 'permanent') === 'days') { var td = input('date', 'tr_today', draw.to_day || ''); td.onchange = function () { draw.to_day = td.value; }; f.appendChild(field('Last day at the new site', td)); }
      var why = input('text', 'tr_reason', draw.reason || ''); why.maxLength = 300; why.oninput = function () { draw.reason = why.value; }; f.appendChild(field('Reason', why)); body.appendChild(f);
      body.appendChild(el('p', 'muted', 'Until the new site\'s HR accepts, he may punch IN / OUT at a work place of any site – the travel day is not lost. "Some days": the day after the last day he is back here by itself.'));
    }; draw();
    var go = btn('pri', 'Send transfer', function () { if (!who.length) return sh.err({ message: 'Choose the employee.' }); go.disabled = true;
      api('transferSend', { id: who[0].id, to_site: draw.to || '', mode: draw.mode || 'permanent', to_day: draw.to_day || '', leaves_at: new Date((draw.leaves || ($('tr_leaves') || {}).value) + ':00+05:30').toISOString(), reason: draw.reason || '' }).then(function () { sh.close(); toast('Transfer sent – it waits for the new site.'); V.tab = 'out'; V.rows = null; V.setup = null; transfers(); }, function (e) { go.disabled = false; sh.err(e); }); }); go.id = 'tr_send';
    sh.acts.appendChild(go); sh.end();
  }
  function openSheet(id) {
    api('transferOpen', { id: id }).then(function (r) {
      var t = r.transfer, p = r.person, sh = sheetOf(p.name + ' – ' + t.from_site + ' → ' + t.to_site, (t.mode === 'days' ? 'Up to ' + dmy(t.to_day) : 'Permanent') + ' · left ' + dmy(t.from_day) + ' ' + hm(t.leaves_at) + ' · sent by ' + t.sent_by);
      var pb = el('div', 'fl-box tm-person'); pb.appendChild(face(p)); var pt = el('div'); pt.appendChild(el('b', '', p.name + ' · ' + p.code)); pt.appendChild(el('div', 'muted', [p.designation, p.department, CAT[p.category]].filter(Boolean).join(' · '))); pt.appendChild(el('div', 'muted', [p.mobile, p.email].filter(Boolean).join(' · '))); if (p.joined_on) pt.appendChild(el('div', 'muted', 'Joined ' + dmy(p.joined_on))); pb.appendChild(pt); sh.s.appendChild(pb);
      var why = el('div', 'fl-box'); why.appendChild(el('b', '', 'Reason')); why.appendChild(el('p', 'fl-reason', t.reason)); if (t.status !== 'sent') why.appendChild(el('p', 'muted', (ST[t.status] || ['', t.status])[1] + (t.decided_by ? ' by ' + t.decided_by + ' · ' + dmy(t.decided_at) : '') + (t.reject_reason ? ' – ' + t.reject_reason : '') + (t.start_day ? ' · at ' + t.to_site + ' from ' + dmy(t.start_day) : ''))); sh.s.appendChild(why);
      var docs = el('div', 'fl-box'); docs.appendChild(el('b', '', 'Papers (' + r.papers.length + ')')); var dl = el('div', 'fl-tags'); r.papers.forEach(function (d) { var a = el('a', 'fl-tag', d.name + (d.expires_on ? ' · till ' + dmy(d.expires_on) : '')); if (d.url) { a.href = d.url; a.target = '_blank'; a.rel = 'noopener'; } dl.appendChild(a); }); if (!r.papers.length) dl.appendChild(el('span', 'muted', 'No paper is attached.')); docs.appendChild(dl); sh.s.appendChild(docs);
      if (r.may_accept) {
        var rep = [], sel = {}, f = el('div', 'fl-box tm-form'); f.id = 'tr_accept';
        var sd = input('date', 'tr_start', t.from_day > today() ? t.from_day : today()); f.appendChild(field('At ' + t.to_site + ' from', sd));
        var pm = el('select'); pm.id = 'tr_places'; pm.className = 'fl-note'; [['all', 'All places of ' + t.to_site], ['selected', 'Selected places']].forEach(function (x) { var o = el('option', '', x[1]); o.value = x[0]; pm.appendChild(o); }); f.appendChild(field('Where may he punch?', pm));
        var pl = el('div', 'tm-places'); pl.hidden = true; r.places.forEach(function (x) { var lb = el('label', 'sw'), cb = el('input'); cb.type = 'checkbox'; cb.value = x.id; cb.onchange = function () { sel[x.id] = cb.checked; }; lb.appendChild(cb); lb.appendChild(el('span', '', x.name)); pl.appendChild(lb); }); pm.onchange = function () { pl.hidden = pm.value !== 'selected'; }; f.appendChild(pl);
        var rb = el('div', 'tm-f'); rb.appendChild(el('label', '', 'Reporting persons (the first is the main one)')); var rt = el('div', 'fl-tags'); rb.appendChild(rt); var redraw = function () { rt.textContent = ''; rep.forEach(function (y, i) { var g = el('span', 'fl-tag', (i + 1) + '. ' + y.name); g.appendChild(btn('fl-x', '×', function () { rep.splice(i, 1); redraw(); })); rt.appendChild(g); }); }; picker(rb, 'tr_rep', { any: 1 }, false, rep, redraw); f.appendChild(rb);
        sh.s.appendChild(f); sh.s.appendChild(el('p', 'muted', 'On "Accept" he is ' + t.to_site + '\'s employee from that day, punches only at ' + t.to_site + '\'s places, and the HO HR is told.'));
        var note = input('text', 'tr_note'); note.placeholder = 'Reason (compulsory for a reject)'; sh.s.appendChild(note);
        var no = btn('danger', 'Reject', function () { api('transferReject', { id: t.id, reason: note.value }).then(function () { sh.close(); toast('Rejected – he stays at ' + t.from_site + '.'); V.rows = null; V.setup = null; transfers(); }, sh.err); }); no.id = 'tr_no'; sh.acts.appendChild(no);
        var yes = btn('pri', 'Accept', function () { yes.disabled = true; api('transferAccept', { id: t.id, start_day: sd.value, places_mode: pm.value, place_ids: Object.keys(sel).filter(function (k) { return sel[k]; }), reporting: rep.map(function (y) { return y.id; }) }).then(function () { sh.close(); toast('Accepted – he is ' + t.to_site + '\'s employee from ' + dmy(sd.value) + '. The HO HR is told.'); V.rows = null; V.setup = null; transfers(); }, function (e) { yes.disabled = false; sh.err(e); }); }); yes.id = 'tr_yes'; sh.acts.appendChild(yes);
      } else if (r.may_cancel) {
        var n2 = input('text', 'tr_note'); n2.placeholder = 'Why it is taken back'; sh.s.appendChild(n2);
        var cb2 = btn('danger', 'Take back', function () { api('transferReject', { id: t.id, reason: n2.value, cancel: 1 }).then(function () { sh.close(); toast('Taken back – he stays here.'); V.rows = null; V.setup = null; transfers(); }, sh.err); }); cb2.id = 'tr_cancel'; sh.acts.appendChild(cb2);
      }
      sh.end();
    }, fail);
  }

  window.HRTEAM = {
    pages: [['team', 'Our team'], ['transfers', 'Transfers']],
    has: function (page) { return page === 'team' || page === 'transfers'; },
    open: function (page, me) { V.page = page; window.HRME = me || window.HRME; if (page === 'team') { V.team = null; team(); } else { V.setup = null; V.rows = null; transfers(); } }
  };
})();
