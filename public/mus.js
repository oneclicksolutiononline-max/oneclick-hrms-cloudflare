/* HR – THE MUSTER, REQUESTS, SHIFTS & RULES, the HR office's pages (step 5, 12-11-2026). hr.js opens them: HRMUS.open(page, me, init).
 *   Muster          – the month of everybody: a letter a day (P, HD, A, WO, H …); a day opens with its punches, what was entered
 *                     for it and by whom; a day is entered by hand or corrected there – always a new row, the punches stay.
 *                     (20-11-2026) Many days at once – "Bulk correction (Excel)" – here too: one place to set attendance right.
 *   Requests        – people's requests to set an old day right: approve / refuse.
 *   Shifts & rules  – shifts, holidays, the rules with their date, and (Super Admin) the HR Admin's powers. (18-11-2026) Parts of the
 *                     Rule Book now: "Shifts & holidays" (rules), "Face & requests" (rface), "HR Admin's powers" (rpowers).
 * Every text of a person is put in as TEXT, never as HTML. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  var api = function (action, body) { return window.HRAPI('api/hr', Object.assign({ action: action }, body || {})); };
  var M = { me: null, init: null, month: '', cat: '', data: null, cfg: null, reg: 'pending', sel: null, wrap: null, side: null };
  // (18-11-2026, his answer: "sagle Rule Book madhe") shifts & holidays, the face & requests and the HR Admin's powers are parts of the
  // Rule Book now: their pages are opened from its row of parts (hr.js BOOK), not from the menu
  var PAGES = [['muster', 'Muster'], ['requests', 'Requests'], ['rules', 'Shifts & holidays'], ['rface', 'Face & requests'], ['rpowers', 'Site HR access']], RULES = { rules: 1, rface: 1, rpowers: 1 };
  var CAT = { staff: 'Staff', operator: 'Operator', driver: 'Driver', labour: 'Labour' };
  var CODE = { P: 'Present', HD: 'Half day', A: 'Absent', WO: 'Weekly off', H: 'Holiday', WOP: 'Worked on a weekly off', HP: 'Worked on a holiday', IN: 'At work now', MIS: 'IN without OUT – to be set right', L: 'Leave' };
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var role = function () { return M.me ? M.me.user.role : ''; };
  var isAdmin = function () { return role() === 'admin' || role() === 'super'; };
  // (20-11-2026) "Site HR access": what the HO HR / Super Admin gave this site's HR Admin / HR User (hr.js HRCAN, from init)
  var may = function (p) { return window.HRCAN ? window.HRCAN(p) : role() === 'super' || (role() === 'admin' && (!M.cfg || M.cfg.powers[p] !== false)); };
  var dmy = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('-') : ''; };
  var stamp = function (iso) { var t = Date.parse(iso); return isNaN(t) ? '' : dmy(new Date(t + 19800000).toISOString()) + ' ' + new Date(t + 19800000).toISOString().slice(11, 16); };
  function face(td, key) { if (window.HRDASH && window.HRDASH.face) td.insertBefore(window.HRDASH.face(td.textContent, key), td.firstChild); return td; }      // the letters of his name before it
  function toast(t, bad) { var e = $('toast'); e.textContent = t; e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, bad ? 8000 : 3500); }
  function fail(e) { toast(e && e.message ? e.message : 'HR did not answer – try again.', true); }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function opt(sel, value, text, on) { var o = el('option', '', text); o.value = value; if (on) o.selected = true; sel.appendChild(o); return o; }
  function field(parent, label, input, full) { var d = el('div', full ? 'full' : ''), l = el('label', '', label); d.appendChild(l); d.appendChild(input); parent.appendChild(d); return input; }
  function inp(type, value, attrs) { var i = el(type === 'select' ? 'select' : 'input'); if (type !== 'select') i.type = type; if (value !== undefined && value !== null) i.value = value; Object.keys(attrs || {}).forEach(function (k) { i.setAttribute(k, attrs[k]); }); return i; }
  function table(heads) { var box = el('div', 'box'), t = el('table'), h = el('thead'), r = el('tr'); heads.forEach(function (x) { r.appendChild(typeof x === 'string' ? el('th', '', x) : x); }); h.appendChild(r); t.appendChild(h); var b = el('tbody'); t.appendChild(b); box.appendChild(t); return { box: box, body: b, table: t }; }
  // a dialog made here: { body, err(e), acts, close() }
  function sheet(title, sub, wide) {
    var d = el('div', 'dlg'), s = el('div', 'sheet' + (wide ? ' wide' : '')); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.appendChild(el('h2', '', title)); if (sub) s.appendChild(el('p', 'sub', sub));
    var body = el('div'), er = el('p', 'err'), acts = el('div', 'acts'); er.hidden = true; er.setAttribute('role', 'alert'); s.appendChild(body); s.appendChild(er); s.appendChild(acts); d.appendChild(s); document.body.appendChild(d);
    var key = function (ev) { if (ev.key === 'Escape') o.close(); };
    var o = { body: body, acts: acts, err: function (e) { er.textContent = e ? (e.message || String(e)) : ''; er.hidden = !e; }, close: function () { document.removeEventListener('keydown', key); if (d.parentNode) d.parentNode.removeChild(d); } };
    document.addEventListener('keydown', key); acts.appendChild(btn('sec', 'Close', o.close)); return o;
  }
  function whomFields(grid, cur) {
    var sc = field(grid, 'For whom', inp('select'), true), box = el('div', 'vals full'), st = { values: (cur && cur.scope_values || []).slice(), people: [] }; grid.appendChild(box);
    [['all', 'Everybody of the site'], ['category', 'Some categories'], ['department', 'Some departments'], ['people', 'Chosen people']].forEach(function (o) { opt(sc, o[0], o[1], cur ? cur.scope === o[0] : o[0] === 'all'); });
    var find = inp('text', '', { placeholder: 'Type a name or code to add a person', autocomplete: 'off' }), pick = el('div', 'pick full'), list = el('div'); list.hidden = true; pick.appendChild(find); pick.appendChild(list); grid.appendChild(pick);
    function draw() {
      box.textContent = ''; box.hidden = sc.value === 'all'; pick.hidden = sc.value !== 'people';
      var checks = function (items) { items.forEach(function (x) { var l = el('label', 'ck'), c = inp('checkbox'); c.checked = st.values.indexOf(x.id) > -1; c.onchange = function () { st.values = st.values.filter(function (v) { return v !== x.id; }); if (c.checked) st.values.push(x.id); }; l.appendChild(c); l.appendChild(document.createTextNode(' ' + x.name)); box.appendChild(l); }); };
      if (sc.value === 'category') checks(Object.keys(CAT).map(function (k) { return { id: k, name: CAT[k] }; }));
      if (sc.value === 'department') checks(M.init.departments.filter(function (d) { return d.active; }));
      if (sc.value === 'people') { st.people.forEach(function (x) { var t = el('span', 'tag', x.name + ' (' + x.code + ') '); t.appendChild(btn('x', '×', function () { st.people = st.people.filter(function (y) { return y.id !== x.id; }); draw(); })); box.appendChild(t); }); if (!st.people.length) box.appendChild(el('span', 'muted', 'Nobody chosen yet – type a name below.')); }
    }
    sc.onchange = function () { st.values = []; draw(); }; var tm;
    find.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { api('empPick', { q: find.value }).then(function (r) { list.textContent = ''; r.rows.filter(function (x) { return !st.people.some(function (y) { return y.id === x.id; }); }).forEach(function (x) { list.appendChild(btn('', x.name + ' (' + x.code + ')', function () { st.people.push(x); find.value = ''; list.hidden = true; draw(); })); }); list.hidden = !list.childNodes.length; }, function () { list.hidden = true; }); }, 250); };
    if (cur && cur.scope === 'people' && cur.people.length) api('empList', { q: '' }).then(function (r) { st.people = r.rows.filter(function (e) { return cur.people.indexOf(e.id) > -1; }).map(function (e) { return { id: e.id, code: e.code, name: e.name }; }); draw(); }, draw); else draw();
    return { get: function () { return { scope: sc.value, scope_values: st.values, people: st.people.map(function (x) { return x.id; }) }; } };
  }

  /* ───────────── Muster ───────────── (the look he approved, 12-11-2026: colour cells; a day opens in a panel on the right) */
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function muster() {
    var root = $('p_mus'); root.textContent = '';
    var top = el('div', 'dz-top'), tt = el('div'), sub = el('small', '', MON[+M.month.slice(5) - 1] + ' ' + M.month.slice(0, 4) + (M.me ? ' · ' + (M.me.siteName || M.me.site) : '')); tt.appendChild(el('h2', '', 'Muster')); tt.appendChild(sub); top.appendChild(tt);
    var pills = el('div', 'dz-pills'), mo = inp('month', M.month, { 'aria-label': 'Month' }), cat = inp('select', null, { 'aria-label': 'Category' }); mo.className = 'dz-pill'; cat.className = 'dz-pill';
    opt(cat, '', 'All categories', !M.cat); Object.keys(CAT).forEach(function (k) { opt(cat, k, CAT[k], M.cat === k); });
    mo.onchange = function () { if (mo.value) { M.month = mo.value; M.sel = null; muster(); } }; cat.onchange = function () { M.cat = cat.value; M.sel = null; muster(); };
    var dlb = btn('dz-pill dark', 'Download (CSV)', function () { csv(); }), nodes = [cat, mo, dlb];
    if (bulkOk()) nodes.push(btn('dz-pill', 'Bulk correction (Excel)', function () { M.sel = null; bulk(); }));      // (20-11-2026) many days at once – here, beside the days
    if (window.HRHEAD) window.HRHEAD.set('Muster', sub.textContent, nodes); else { nodes.forEach(function (n) { pills.appendChild(n); }); top.appendChild(pills); root.appendChild(top); }
    var wrap = el('div', 'mz-wrap mz'), card = el('div', 'dz-card'), side = el('div', 'mz-side'); side.hidden = true; wrap.appendChild(card); wrap.appendChild(side); root.appendChild(wrap); M.wrap = wrap; M.side = side;
    api('muster', { month: M.month, category: M.cat }).then(function (r) {
      M.data = r; var free = function (d) { return r.week_off.indexOf(new Date(d + 'T00:00:00Z').getUTCDay()) > -1 || r.holidays.some(function (h) { return h.day === d; }); };
      var work = r.days.filter(function (d) { return d <= r.today && !free(d); }).length, h = el('h3', '', r.rows.length + (r.rows.length === 1 ? ' employee' : ' employees') + ' · ' + work + (work === 1 ? ' working day' : ' working days') + ' so far');
      var lg = el('span', 'dz-leg'); lg.style.marginTop = '0'; [['p', 'Present'], ['l', 'Late'], ['h', 'Half day'], ['a', 'Absent'], ['v', 'Leave'], ['o', 'Weekly off / holiday']].forEach(function (k) { var s = el('span'); s.appendChild(el('i', k[0])); s.appendChild(document.createTextNode(k[1])); lg.appendChild(s); }); h.appendChild(lg); card.appendChild(h);
      var heads = [el('th', '', 'Employee')];
      r.days.forEach(function (d) { var wd = new Date(d + 'T00:00:00Z').getUTCDay(), th = el('th', (d === r.today ? 'today' : '') + (free(d) ? ' free' : '')); th.appendChild(el('div', '', WD[wd].slice(0, 1))); th.appendChild(el('div', '', +d.slice(8))); heads.push(th); });
      ['P', 'HD', 'A', 'Late', 'Days'].forEach(function (x) { heads.push(el('th', 'mt', x)); });
      var t = table(heads); t.table.className = 'mz'; t.box.style.border = '0'; t.box.style.borderRadius = '0';
      r.rows.forEach(function (w) {
        var tr = el('tr'), nm = el('td'); nm.appendChild(el('b', '', w.name)); nm.appendChild(el('small', '', w.code + ' · ' + (CAT[w.category] || ''))); tr.appendChild(nm);
        w.codes.forEach(function (c, i) {
          var d = r.days[i], late = !!w.late[i], blue = late && c === 'P', td = el('td'), b = el('button', 'mz-c ' + (blue ? 'L' : c === 'L' ? 'LV' : c || 'none'), blue ? 'L' : c === 'L' ? 'LV' : c || ''), why = c === 'A' && w.absent ? w.absent[i] : '', marks = (late && !blue ? '•' : '') + (w.fix[i] ? '✎' : '') + (w.wait[i] ? '?' : '') + (why === 'refused' ? '✗' : '');      // (step 13) ✗ = absent although his leave was refused
          b.type = 'button'; if (marks) b.appendChild(el('sup', '', marks)); b.dataset.k = w.id + '|' + d;
          b.title = w.name + ' – ' + dmy(d) + (c ? ': ' + CODE[c] : '') + (late ? ', late' : '') + (w.fix[i] ? ', entered or corrected by hand' : '') + (w.wait[i] ? ', a punch waits to be looked at' : '') + (why === 'refused' ? ', his leave for this day was refused' : why === 'nobalance' ? ', no leave balance was left' : why === 'none' ? ', no leave was asked' : ''); b.setAttribute('aria-label', b.title);
          b.onclick = function () { M.sel = { id: w.id, d: d }; day(w, d); }; td.appendChild(b); tr.appendChild(td);
        });
        [w.total.P, w.total.HD, w.total.A + w.total.MIS, w.total.late, w.total.paid].forEach(function (v) { tr.appendChild(el('td', 'mt', v)); }); t.body.appendChild(tr);
      });
      if (!r.rows.length) t.box.appendChild(el('p', 'none', 'No employee in this month.'));
      card.appendChild(t.box);
      card.appendChild(el('p', 'muted', 'L = present, came late   LV = leave   IN = at work now   MIS = IN without OUT, to be set right   • late   ✎ entered or corrected by hand   ? a punch waits to be looked at. Press a day to open it.'));
      card.appendChild(el('p', 'muted', '"Days" = present + half days × ½ + weekly offs + holidays − the half days for late coming (when the rule is set). A day with IN but no OUT is counted as absent until it is set right.'));
      if (M.sel) { var w = r.rows.filter(function (x) { return x.id === M.sel.id; })[0]; if (w && r.days.indexOf(M.sel.d) > -1) day(w, M.sel.d); else M.sel = null; }
    }, fail);
  }
  /* (20-11-2026, asked: "ekach correction aso ki bulk madhun aso ekach thikana hun krta yaw 2 thikani as nako theus" – his answer:
   * the Muster) ONE PLACE TO SET ATTENDANCE RIGHT: a day – pressed in the Muster (above); many days – "Bulk correction (Excel)" here.
   * The bulk part is book.js's (the same actions, checks, approval by the Rule Book and the list of corrections made); Approvals no
   * longer shows it (a file waiting for approval is still decided or taken back in Approvals → Requests). Shown to whom the server
   * lets make one: the HR Admin, the HO HR, the Super Admin. */
  function bulkOk() { return !!(window.HRBOOK && window.HRBOOK.bulk) && (window.HRCAN ? window.HRCAN('att_bulk') : (isAdmin() || !!(M.init && M.init.ho))); }
  function bulk() {
    var root = $('p_mus'); root.textContent = '';
    var back = btn('dz-pill dark', '← Back to the Muster', function () { muster(); }), sub = 'Bulk correction – many people and days at once from Excel. A single day: press it in the Muster.';
    if (window.HRHEAD) window.HRHEAD.set('Muster', sub, [back]); else { var tp = el('div', 'tools'); tp.appendChild(back); root.appendChild(tp); }
    var body = el('div'); root.appendChild(body);
    window.HRBOOK.bulk(body, { month: M.month, redraw: bulk, onMonth: function (m) { M.month = m; } });
  }
  function csv() {
    var r = M.data; if (!r) return; var q = function (v) { v = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [['Code', 'Name', 'Category'].concat(r.days.map(function (d) { return d.slice(8); }), ['P', 'HD', 'A', 'WO', 'H', 'IN without OUT', 'Late days', 'Days']).map(q).join(',')];
    r.rows.forEach(function (w) { lines.push([w.code, w.name, CAT[w.category] || ''].concat(w.codes, [w.total.P, w.total.HD, w.total.A, w.total.WO, w.total.H, w.total.MIS, w.total.late, w.total.paid]).map(q).join(',')); });
    var a = el('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' })); a.download = 'Muster_' + r.month + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  // one day of one person – the panel on the right
  function day(w, d) {
    var side = M.side, sky = el('div', 'mz-sky none'), bd = el('div', 'mz-bd'), er = el('p', 'err'), wd = new Date(d + 'T00:00:00Z').getUTCDay(); side.textContent = ''; side.hidden = false; M.wrap.classList.add('open');
    var unsel = function () { Array.prototype.forEach.call(M.wrap.querySelectorAll('.mz-c.sel'), function (b) { b.classList.remove('sel'); }); };
    unsel(); Array.prototype.forEach.call(M.wrap.querySelectorAll('.mz-c'), function (b) { if (b.dataset.k === w.id + '|' + d) b.classList.add('sel'); });
    var x = btn('mz-x', '×', function () { M.sel = null; side.hidden = true; M.wrap.classList.remove('open'); unsel(); }); x.setAttribute('aria-label', 'Close this day'); sky.appendChild(x);
    sky.appendChild(el('small', '', WD[wd] + ', ' + dmy(d))); sky.appendChild(el('h3', '', w.name)); sky.appendChild(el('small', '', w.code + ' · ' + (CAT[w.category] || ''))); var chip = el('em', '', '…'); sky.appendChild(chip);
    er.hidden = true; er.setAttribute('role', 'alert'); side.appendChild(sky); side.appendChild(bd); bd.appendChild(el('p', 'muted', 'Opening…'));
    var s = { sky: sky, chip: chip, body: bd, err: function (e) { er.textContent = e ? (e.message || String(e)) : ''; er.hidden = !e; if (e) bd.appendChild(er); } };
    api('dayGet', { id: w.id, day: d }).then(function (r) { if (M.sel && (M.sel.id !== w.id || M.sel.d !== d)) return; fillDay(s, w, d, r); }, function (e) { bd.textContent = ''; s.err(e); });
  }
  function fillDay(s, w, d, r) {
    var b = s.body, x = r.day; b.textContent = ''; s.err(null);
    s.sky.className = 'mz-sky ' + (x.code || 'none'); s.chip.textContent = (x.code ? CODE[x.code] : 'Nothing yet') + (x.in && x.out ? ' · ' + x.hours + ' h' : '') + (x.late_min ? ' · late ' + x.late_min + ' m' : '') + (x.auto ? ' · closed by itself' : '');
    r.punches.forEach(function (p) {
      var c = el('div', 'mz-pun'), t = el('div'), kind = p.kind === 'in' ? 'IN' : 'OUT', line = el('div');
      if (window.HRDASH) { var th = window.HRDASH.thumb(p.id, w.name + ' – ' + kind + ' ' + p.time, true); th.className += ' big'; c.appendChild(th); }
      line.appendChild(el('span', 'dz-chip ' + (p.kind === 'in' ? 'g' : 'y'), kind)); line.appendChild(document.createTextNode(' ')); line.appendChild(el('b', '', p.time)); t.appendChild(line);
      t.appendChild(el('small', '', [p.place, p.offline ? 'sent later' : '', p.status === 'review' ? 'to be looked at' : ''].filter(Boolean).join(' · ') || '–')); c.appendChild(t); b.appendChild(c);
    });
    if (!r.punches.length) b.appendChild(el('p', 'muted', 'No punch on this day.'));
    r.requests.filter(function (q) { return q.status === 'pending'; }).forEach(function (q) {
      var c = el('div', 'mz-req'); c.appendChild(el('b', '', 'Request waiting')); c.appendChild(el('p', '', 'IN ' + (q.in_time || '–') + ' · OUT ' + (q.out_time || '–') + ' – "' + q.reason + '"'));
      if (q.level === 1 && role() !== 'super') c.appendChild(el('small', '', 'It still waits for the reporting person.'));
      else if (may('regularize')) {
        var note = inp('text', '', { maxlength: 200, placeholder: 'Why it is refused', 'aria-label': 'Why it is refused' }); note.hidden = true; c.appendChild(note);
        var send = function (dec) { api('regDecide', { id: q.id, decision: dec, note: note.value }).then(function () { toast(dec === 'approved' ? 'Approved.' : 'Refused.'); muster(); }, function (e) { s.err(e); }); };
        c.appendChild(btn('mz-ok', 'Approve', function () { send('approved'); })); c.appendChild(btn('mz-no', 'Refuse', function () { if (note.hidden) { note.hidden = false; note.focus(); } else send('refused'); }));
      }
      b.appendChild(c);
    });
    b.appendChild(el('label', '', 'How this day was counted')); var dl = el('dl'), row = function (k, v) { dl.appendChild(el('dt', '', k)); dl.appendChild(el('dd', '', v || '–')); };
    row('Counts as', x.code ? x.code + ' – ' + CODE[x.code] : 'Nothing yet'); row('IN', x.in); row('OUT', x.out + (x.next_day ? ' (next day)' : '')); row('Hours', x.in && x.out ? x.hours : ''); if (x.late_min) row('Late', x.late_min + ' min' + (x.late_half ? ' – counted as a half day (the late rule)' : '')); if (x.early_min) row('Left early', x.early_min + ' min'); if (x.auto) row('Closed by itself', 'OUT was not marked – the day counts as absent');
    row('Shift', x.shift); if (x.holiday) row('Holiday', x.holiday); row('From', x.src === 'punch' ? 'His punches' : x.src === 'manual' ? 'Entered by hand' : x.src === 'correction' ? 'Corrected' : x.src === 'regularized' ? 'His request, approved' : ''); b.appendChild(dl);
    if (r.entries.length) { b.appendChild(el('label', '', 'Entered for this day (the newest counts)')); var u2 = el('ul', 'hist'); r.entries.forEach(function (e, i) { u2.appendChild(el('li', i ? 'off' : '', (e.in || e.out ? 'IN ' + (e.in || '–') + ' · OUT ' + (e.out || '–') : 'No attendance') + ' — was IN ' + (e.old_in || '–') + ' · OUT ' + (e.old_out || '–') + ' — ' + e.reason + ' — ' + e.by + ', ' + stamp(e.at))); }); b.appendChild(u2); }
    var old = r.requests.filter(function (q) { return q.status !== 'pending'; });
    if (old.length) { b.appendChild(el('label', '', 'His requests')); var u3 = el('ul', 'hist'); old.forEach(function (q) { u3.appendChild(el('li', '', 'IN ' + (q.in_time || '–') + ' · OUT ' + (q.out_time || '–') + ' — ' + q.reason + ' — ' + q.status)); }); b.appendChild(u3); }
    var has = x.punches > 0 || (x.src && x.src !== 'punch'), can = d <= r.today && may(has ? 'correct' : 'manual');
    var form = el('div'), top = el('div', 'acts'), ti = inp('time', x.in), to = inp('time', x.out); form.hidden = true;
    if (can) top.appendChild(btn('pri', has ? 'Correct this day' : 'Enter this day by hand', function () { form.hidden = !form.hidden; if (!form.hidden) ti.focus(); }));
    top.appendChild(btn('sec', 'Open employee', function () { if (window.HR && window.HR.emp) window.HR.emp(w.id); })); b.appendChild(top); b.appendChild(form);
    if (!can) return;
    var g = el('div', 'grid'); g.style.marginTop = '12px'; field(g, 'IN', ti); field(g, 'OUT', to);
    var nx = inp('checkbox'), l = el('label', 'ck'); nx.checked = !!x.next_day; l.appendChild(nx); l.appendChild(document.createTextNode(' OUT is on the next day (night)')); var d1 = el('div', 'full'); d1.appendChild(l); g.appendChild(d1);
    var why = field(g, 'Reason *', inp('text', '', { maxlength: 200 }), true); form.appendChild(g);
    var save = function (body) { api('daySet', Object.assign({ id: w.id, day: d, reason: why.value }, body)).then(function () { toast('Saved.'); muster(); }, function (e) { s.err(e); }); };
    var acts = el('div', 'acts'); acts.appendChild(btn('pri', 'Save', function () { save({ in_time: ti.value, out_time: to.value, out_next_day: nx.checked }); })); if (has) acts.appendChild(btn('danger', 'No attendance on this day', function () { save({ none: true }); })); form.appendChild(acts);
  }

  /* ───────────── Requests ───────────── */
  function requests() {
    var root = $('p_mus'); root.textContent = ''; var tools = el('div', 'tools');
    [['pending', 'Waiting'], ['approved', 'Approved'], ['refused', 'Refused']].forEach(function (k) { tools.appendChild(btn(M.reg === k[0] ? 'pri' : 'sec', k[1], function () { M.reg = k[0]; requests(); })); }); root.appendChild(tools);
    var note = el('p', 'muted', 'A person asks to set an old day right (he forgot IN or OUT, the phone was dead). It counts only when approved – as a new entry of that day, with his reason and who approved.'); note.style.margin = '0 0 10px'; root.appendChild(note);
    api('regList', { status: M.reg }).then(function (r) {
      var t = table(['Code', 'Name', 'Day', 'IN', 'OUT', 'Reason', 'Asked', 'Where it stands', '']);
      r.rows.forEach(function (q) {
        var tr = el('tr'); tr.style.cursor = 'default'; [q.code, q.name, dmy(q.day), q.in_time || '–', (q.out_time || '–') + (q.out_next_day ? ' (next day)' : '')].forEach(function (v, i) { var td = el('td', i === 1 ? 'nm' : '', v); if (i === 1) face(td, q.code); tr.appendChild(td); });
        var why = el('td', '', q.reason); why.style.whiteSpace = 'normal'; tr.appendChild(why); tr.appendChild(el('td', '', stamp(q.asked_at)));
        var st = el('td'); st.style.whiteSpace = 'normal'; st.appendChild(el('span', 'st ' + (q.status === 'pending' ? 's-incomplete' : q.status === 'approved' ? 's-active' : 's-left'), q.status === 'pending' ? (q.level === 1 ? 'With the reporting person' : 'With the HR office') : q.status === 'approved' ? 'Approved' : 'Refused'));
        q.steps.forEach(function (p) { st.appendChild(el('div', 'muted', (p.level === 1 ? 'Reporting person' : 'HR office') + ': ' + p.decision + ' – ' + p.by + (p.note ? ' – ' + p.note : ''))); }); tr.appendChild(st);
        var a = el('td'); if (q.status === 'pending' && r.can && (q.level === 2 || role() === 'super')) { a.appendChild(btn('sm', 'Approve', function () { decide(q, 'approved'); })); var no = btn('sm ghost', 'Refuse', function () { decide(q, 'refused'); }); no.style.marginLeft = '6px'; a.appendChild(no); } tr.appendChild(a); t.body.appendChild(tr);
      });
      if (!r.rows.length) t.box.appendChild(el('p', 'none', M.reg === 'pending' ? 'Nothing is waiting.' : 'None.')); root.appendChild(t.box);
    }, fail);
  }
  function decide(q, what) {
    var s = sheet((what === 'approved' ? 'Approve' : 'Refuse') + ': ' + q.name + ' – ' + dmy(q.day), 'IN ' + (q.in_time || '–') + ' · OUT ' + (q.out_time || '–') + ' — ' + q.reason), note = field(s.body, what === 'approved' ? 'Note (if any)' : 'Reason *', inp('text', '', { maxlength: 200 }));
    s.acts.appendChild(btn(what === 'approved' ? 'pri' : 'danger', what === 'approved' ? 'Approve' : 'Refuse', function () { api('regDecide', { id: q.id, decision: what, note: note.value }).then(function () { s.close(); toast(what === 'approved' ? 'Approved – the day is set.' : 'Refused.'); requests(); }, function (e) { s.err(e); }); })); note.focus();
  }

  /* ───────────── Shifts & rules ───────────── */
  function rules(part) { M.part = part || M.part || 'rules'; api('attSetup').then(function (c) { M.cfg = c; drawRules(); }, fail); }
  function head(root, text, action) { var h = el('div', 'tools'); h.style.margin = '18px 0 8px'; var t = el('h3', '', text); t.style.margin = '0'; t.style.fontSize = '17px'; t.style.flex = '1'; h.appendChild(t); (action || []).forEach(function (b) { h.appendChild(b); }); root.appendChild(h); }
  function whomText(p) { return p.scope === 'all' ? 'Everybody of the site' : p.scope === 'category' ? p.scope_values.map(function (c) { return CAT[c] || c; }).join(', ') : p.scope === 'department' ? p.scope_values.map(function (d) { var r = M.init.departments.filter(function (x) { return x.id === d; })[0]; return r ? r.name : '?'; }).join(', ') : p.people.length + ' chosen people'; }
  function drawRules() {
    var root = $('p_mus'), c = M.cfg, can = may('shifts'); root.textContent = '';
    if (M.part === 'rface') return faceRules(root, c, can);
    if (M.part === 'rpowers') return powersBox(root, c);
    // shifts
    head(root, 'Shifts', can ? [btn('pri', '+ Add shift', function () { shiftForm(null); })] : []);
    var t = table(['Shift', 'From – to', 'Break', 'Forgot OUT: closed at', 'For whom', 'From', 'Status']);
    c.shifts.forEach(function (sh) { var tr = el('tr'); tr.tabIndex = 0; [sh.name, sh.start_time + ' – ' + sh.end_time + (sh.end_time < sh.start_time ? ' (next day)' : ''), sh.break_min ? sh.break_min + ' min' : '–', sh.auto_out ? sh.auto_out + (sh.auto_out <= sh.start_time ? ' (next day)' : '') + ' – absent' : '–', whomText(sh), dmy(sh.valid_from)].forEach(function (v, i) { tr.appendChild(el('td', i ? '' : 'nm', v)); }); var st = el('td'); st.appendChild(el('span', 'st ' + (sh.active ? 's-active' : 's-left'), sh.active ? 'On' : 'Off')); tr.appendChild(st); tr.onclick = function () { shiftForm(sh); }; t.body.appendChild(tr); });
    if (!c.shifts.length) t.box.appendChild(el('p', 'none', 'No shift yet. Without a shift nobody is "late" – only the hours are counted.')); root.appendChild(t.box);
    // holidays
    head(root, 'Holidays', can ? [btn('sec', 'Add many (a list)', holidayMany), btn('pri', '+ Add holiday', holidayForm)] : []);
    var th = table(['Day', '', 'Holiday', '']);
    c.holidays.slice().reverse().forEach(function (h) { var tr = el('tr'); tr.style.cursor = 'default'; tr.appendChild(el('td', 'nm', dmy(h.day))); tr.appendChild(el('td', '', WD[new Date(h.day + 'T00:00:00Z').getUTCDay()])); tr.appendChild(el('td', '', h.name)); var a = el('td'); if (can) a.appendChild(btn('sm ghost', 'Remove', function () { api('holidayRemove', { id: h.id }).then(function (n) { M.cfg = n; toast('Removed.'); drawRules(); }, fail); })); tr.appendChild(a); th.body.appendChild(tr); });
    if (!c.holidays.length) th.box.appendChild(el('p', 'none', 'No holiday yet.')); root.appendChild(th.box);
  }
  /* (20-11-2026, asked: "ho hr or super admin site hr la konte access deyche he detail madhe deu shaktil … pratek gostich access deycha ki
   * nahi he tharwta ala pahije"; his answers: per site and role, the Portal keeps the HR User's pages) SITE HR ACCESS – the Rule Book's
   * part (was "HR Admin's powers"): every thing, a switch for the HR Admin and one for the HR User of THIS site. The HO HR and the Super
   * Admin change them (powerSet – each switch counts at once, written with who); everybody else sees them. Not set = as before. */
  function powersBox(root, c) {
    var a = c.access; if (!a) { head(root, 'What the HR Admin may do on this site', []); root.appendChild(el('p', 'muted', 'Open the page again.')); return; }
    /* (21-11-2026, his decision: every access is given in the Portal, as Mechanical's) nothing is decided here any more */
    if (a.portal) {
      var pt = el('div', 'rb-site'), pd = el('div'); pd.appendChild(el('small', '', (M.me && (M.me.siteName || M.me.site)) || 'This site'));
      pd.appendChild(el('b', '', 'Access is given in the Portal.'));
      pd.appendChild(el('span', '', 'What each person may do in HR – his pages and every single thing in the list below – is given to HIM by the Super Admin: Portal → Users & Access → the person → Pages → HR. Who is HO HR is given there too. Nothing is set here.'));
      pt.appendChild(pd); root.appendChild(pt);
      var pb = el('div', 'box acc'), pl = '';
      a.things.forEach(function (th) { if (th.group !== pl) { pl = th.group; pb.appendChild(el('div', 'acc-g', th.group)); } var pr = el('div', 'acc-r'); pr.appendChild(el('span', '', th.name)); pb.appendChild(pr); });
      root.appendChild(pb);
      var ph = el('div', 'box acc-ho'); ph.appendChild(el('b', '', 'Only the HO HR and the Super Admin (never the HR of a site)')); ph.appendChild(el('p', 'muted', a.ho_only.join(' · '))); root.appendChild(ph);
      return;
    }
    var top = el('div', 'rb-site'), t = el('div'); t.appendChild(el('small', '', (M.me && (M.me.siteName || M.me.site)) || 'This site'));
    t.appendChild(el('b', '', 'The HO HR and the Super Admin can do everything in HR – always.'));
    t.appendChild(el('span', '', 'Here: what the HR Admin and the HR User of THIS site may do. An HR User sees only the pages given to him in the Portal; here – what he may do inside them. ' + (a.can_set ? 'A switch counts at once.' : 'Only the HO HR or the Super Admin changes these.')));
    top.appendChild(t); root.appendChild(top);
    var box = el('div', 'box acc'), grid = function (cls) { var r = el('div', 'acc-r' + (cls ? ' ' + cls : '')); return r; };
    var h = grid('acc-h'); h.appendChild(el('b', '', 'What')); h.appendChild(el('b', '', 'HR Admin')); h.appendChild(el('b', '', 'HR User')); box.appendChild(h);
    var who = function (role, key) { var x = a.set[(role === 'user' ? 'user.' : '') + key]; return x ? 'Changed by ' + x.by + ' · ' + stamp(x.at) : 'As before (not changed)'; };
    var last = '';
    a.things.forEach(function (th) {
      if (th.group !== last) { last = th.group; box.appendChild(el('div', 'acc-g', th.group)); }
      var r = grid(); r.appendChild(el('span', '', th.name));
      ['admin', 'user'].forEach(function (role) {
        var l = el('label', 'ck sw acc-sw'), cb = inp('checkbox'); cb.setAttribute('role', 'switch'); cb.checked = !!a[role][th.key]; cb.disabled = !a.can_set;
        cb.setAttribute('aria-label', th.name + ' – ' + (role === 'user' ? 'HR User' : 'HR Admin')); l.title = who(role, th.key);
        cb.onchange = function () { api('powerSet', { power: th.key, role: role, allowed: cb.checked }).then(function (n) { M.cfg = n; toast(cb.checked ? 'Given.' : 'Taken.'); drawRules(); }, function (e) { cb.checked = !cb.checked; fail(e); }); };
        l.appendChild(cb); r.appendChild(l);
      });
      box.appendChild(r);
    });
    root.appendChild(box);
    var ho = el('div', 'box acc-ho'); ho.appendChild(el('b', '', 'Only the HO HR and the Super Admin (never the HR of a site)')); ho.appendChild(el('p', 'muted', a.ho_only.join(' · '))); root.appendChild(ho);
  }
  /* THE FACE AND THE REQUESTS (the Rule Book's part "Face & requests", 18-11-2026): the face at every attendance, how much must match and
   * who decides a request – for the whole site, from a date. The hours, the late rules and the weekly off are the Rule Book's policies
   * now: saving here keeps them exactly as they are on that date (rulesSave part "face"). */
  function faceRules(root, c, can) {
    var r = c.rules || {}, box = el('div', 'box'); box.style.padding = '16px'; var g = el('div', 'grid');
    head(root, 'Face & requests' + (c.rules_from ? ' – valid from ' + dmy(c.rules_from) : ''), []);
    var f = { face: field(g, 'The face at every attendance', inp('select')), face_min: field(g, 'Face: at least so much must match, percent (empty = 90)', inp('number', r.face_min === undefined ? '' : r.face_min, { min: 50, max: 99 })), reg_levels: field(g, 'Who decides a request', inp('select')) };
    opt(f.face, '', 'Not asked – the photo is proof only', !r.face); opt(f.face, 'yes', 'Needed – no attendance without the registered face', !!r.face);
    opt(f.reg_levels, '1', 'The HR office', r.reg_levels !== 2); opt(f.reg_levels, '2', 'First the reporting person, then the HR office', r.reg_levels === 2);
    var from = field(g, 'Counts from (empty = today)', inp('date', '')); box.appendChild(g);
    box.appendChild(el('p', 'muted', 'For everybody of this site – one setting, not one for each person. Each person registers his own face once in the app. Saving makes a NEW version from that date – the days before it keep what they had.'));
    var er = el('p', 'err'); er.hidden = true; box.appendChild(er);
    if (can) { var acts = el('div', 'acts'); acts.style.justifyContent = 'flex-start'; acts.appendChild(btn('pri', 'Save', function () { var b = { part: 'face', valid_from: from.value }; Object.keys(f).forEach(function (k) { b[k] = f[k].value; });
      api('rulesSave', b).then(function (n) { M.cfg = n; toast('Saved.'); drawRules(); }, function (e) { er.textContent = e.message; er.hidden = false; }); })); box.appendChild(acts); }
    else Array.prototype.forEach.call(box.querySelectorAll('input,select'), function (i) { i.disabled = true; });
    var said = function (v) { var x = v.rules || {}; return (x.face ? 'face needed' + (x.face_min ? ' – ' + x.face_min + ' %' : '') : 'face not asked') + ' · ' + (x.reg_levels === 2 ? 'reporting person, then the HR office' : 'the HR office'); };
    if (c.versions.length > 1) { box.appendChild(el('label', '', 'Earlier versions')); var ul = el('ul', 'hist'); c.versions.slice(1, 12).forEach(function (v) { ul.appendChild(el('li', 'off', 'From ' + dmy(v.valid_from) + ' — ' + said(v))); }); box.appendChild(ul); }
    root.appendChild(box);
  }
  function shiftForm(sh) {
    var can = may('shifts'), s = sheet(sh ? sh.name : 'New shift', 'A change counts for the days from its date – a person\'s most exact shift wins: chosen for him, then his department, his category, everybody.'), g = el('div', 'grid'); s.body.appendChild(g);
    var name = field(g, 'Name *', inp('text', sh ? sh.name : '', { maxlength: 40 })), st = field(g, 'Starts at *', inp('time', sh ? sh.start_time : '09:00')), en = field(g, 'Ends at * (earlier than the start = next day)', inp('time', sh ? sh.end_time : '18:00')), br = field(g, 'Break, minutes (not counted as work)', inp('number', sh ? sh.break_min : 0, { min: 0, max: 240 })), ao = field(g, 'Forgot OUT: the day is closed by itself at – and counts as absent (empty = never)', inp('time', sh && sh.auto_out ? sh.auto_out : '')), from = field(g, 'From which date (empty = today)', inp('date', sh ? sh.valid_from : ''));
    var who = whomFields(g, sh), on = inp('checkbox'), l = el('label', 'ck'); on.checked = sh ? sh.active : true; l.appendChild(on); l.appendChild(document.createTextNode(' On')); var d = el('div', 'full'); d.appendChild(l); g.appendChild(d);
    if (!can) { Array.prototype.forEach.call(g.querySelectorAll('input,select'), function (i) { i.disabled = true; }); return; }
    if (sh) { var why = inp('text', '', { maxlength: 200, placeholder: 'Why is it removed?' }); why.hidden = true; var wd = el('div', 'full'); wd.appendChild(why); g.appendChild(wd); var del = btn('danger', 'Remove…', function () { if (why.hidden) { why.hidden = false; why.focus(); return; } api('shiftRemove', { id: sh.id, reason: why.value }).then(function (n) { M.cfg = n; s.close(); toast('Removed.'); drawRules(); }, function (e) { s.err(e); }); }); del.style.marginRight = 'auto'; s.acts.insertBefore(del, s.acts.firstChild); }
    s.acts.appendChild(btn('pri', 'Save', function () { api('shiftSave', Object.assign({ id: sh ? sh.id : '', name: name.value, start_time: st.value, end_time: en.value, break_min: br.value, auto_out: ao.value, valid_from: from.value, active: on.checked }, who.get())).then(function (n) { M.cfg = n; s.close(); toast('Saved.'); drawRules(); }, function (e) { s.err(e); }); }));
  }
  function holidayForm() {
    var s = sheet('New holiday', 'A holiday of this site. Whoever works on it is shown as "worked on a holiday".'), g = el('div', 'grid'); s.body.appendChild(g); var day = field(g, 'Day *', inp('date', '')), name = field(g, 'Name *', inp('text', '', { maxlength: 60 }));
    s.acts.appendChild(btn('pri', 'Save', function () { api('holidaySave', { day: day.value, name: name.value }).then(function (n) { M.cfg = n; s.close(); toast('Saved.'); drawRules(); }, function (e) { s.err(e); }); }));
  }
  function holidayMany() {
    var s = sheet('Add many holidays', 'One line a holiday: date, name – for example: 26-01-2027, Republic Day. All lines are saved, or none.'), ta = el('textarea'); ta.style.height = '180px'; ta.style.width = '100%'; s.body.appendChild(ta); var res = el('div'); s.body.appendChild(res);
    s.acts.appendChild(btn('pri', 'Check and save', function () { var rows = ta.value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) { var i = l.search(/[,;\t]/); return i < 0 ? { day: l, name: '' } : { day: l.slice(0, i).trim(), name: l.slice(i + 1).trim() }; });
      api('holidaySave', { rows: rows }).then(function (n) { if (n.saved) { M.cfg = n; s.close(); toast(n.saved + ' holidays added.'); drawRules(); return; } res.textContent = ''; res.appendChild(el('p', 'sum', 'Nothing was saved – set these lines right first:')); var ul = el('ul', 'faults'); n.lines.forEach(function (x) { ul.appendChild(el('li', '', 'Line ' + x.line + ': ' + x.error)); }); res.appendChild(ul); }, function (e) { s.err(e); }); }));
  }

  /* ───────────── an employee's face for attendance (step 9) – opened from his page ─────────────
   * Is it registered, when, on which phone; the five pictures of the registration (HR Admin / Super Admin); his last checks with
   * how far each matched; "Reset" with the reason – then he registers again. The face endpoint is its own (api/face). */
  var faceApi = function (action, body) { return window.HRAPI('api/face', Object.assign({ action: action }, body || {})); };
  function faceSheet(emp) {
    var s = sheet('Face for attendance – ' + emp.name + ' (' + emp.code + ')', 'He registers his own face in the app, once. At every attendance the photo is compared with it – it must match at least the site\'s percentage (Rule Book → Face & requests).', true);
    faceApi('faceInfo', { id: emp.id }).then(function (r) {
      var b = s.body; b.appendChild(el('p', '', r.required ? 'On this site the face is NEEDED – at least ' + r.min + ' % must match.' : 'On this site the face is not asked yet (Rule Book → Face & requests).'));
      b.appendChild(el('p', '', r.enrolled ? 'Registered on ' + stamp(r.enrolled_at) + (r.model ? ' – ' + r.model : '') + '.' : 'Not registered yet.'));
      if (r.pictures.length) { var row = el('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0'; r.pictures.forEach(function (p) { var f = el('figure'); f.style.cssText = 'margin:0;text-align:center;font-size:13px;color:#66708c'; var im = document.createElement('img'); im.alt = p.pose; im.src = p.url; im.style.cssText = 'width:96px;height:120px;object-fit:cover;border-radius:12px;display:block'; f.appendChild(im); f.appendChild(document.createTextNode(p.pose)); row.appendChild(f); }); b.appendChild(row); }
      if (r.tries.length) { b.appendChild(el('label', '', 'The last checks')); var t = table(['When', 'What', 'Result', 'Matched', 'Needed']); r.tries.forEach(function (x) { var tr = el('tr'); tr.style.cursor = 'default'; [stamp(x.at), x.kind === 'enrol' ? 'Registration' : 'Attendance', { ok: 'His face', nomatch: 'NOT his face', noface: 'No face in the picture', manyfaces: 'More than one face' }[x.result] || x.result, x.match_pct === null || x.match_pct === undefined ? '–' : x.match_pct + ' %', x.min_pct ? x.min_pct + ' %' : '–'].forEach(function (v) { tr.appendChild(el('td', '', v)); }); t.body.appendChild(tr); }); b.appendChild(t.box); }
      r.resets.forEach(function (x) { b.appendChild(el('p', 'muted', 'Reset on ' + stamp(x.reset_at) + ' by ' + x.reset_by + ' – ' + x.reason)); });
      // (18-11-2026, Phase 1 – step 14) his consent before the registration; the punch photos kept beyond 90 days (a hold)
      var LN = { en: 'English', mr: 'मराठी', hi: 'हिंदी' }, cs = (r.consents || [])[0];
      b.appendChild(el('p', '', cs ? 'Consent: given on ' + stamp(cs.given_at) + ' (' + (LN[cs.lang] || cs.lang) + ')' + (cs.current ? '.' : ' – the words have changed since; he agrees again at his next registration.') : 'Consent: not given yet – the app asks it before his face is registered.'));
      holds(b, emp);
      if (r.enrolled && r.can_reset) { var why = inp('text', '', { maxlength: 200, placeholder: 'Why is the face reset?' }); why.hidden = true; b.appendChild(why); var del = btn('danger', 'Reset the face…', function () { if (why.hidden) { why.hidden = false; why.focus(); return; } faceApi('faceReset', { id: emp.id, reason: why.value }).then(function () { s.close(); toast('Reset – he registers his face again in the app.'); }, function (e) { s.err(e); }); }); del.style.marginRight = 'auto'; s.acts.insertBefore(del, s.acts.firstChild); }
    }, function (e) { s.err(e); });
  }

  /* the punch photos of some of his days kept beyond 90 days – put and released (with the reason) by the HR Admin / Super Admin */
  function holds(b, emp) {
    var w = el('div'); b.appendChild(w);
    var draw = function () { api('holdList', { id: emp.id }).then(function (h) {
      w.textContent = ''; w.appendChild(el('label', '', 'Punch photos'));
      if (!h.ready) { w.appendChild(el('p', 'muted', h.note)); return; }
      w.appendChild(el('p', 'muted', 'The photo of every punch is removed after ' + h.days + ' days. A hold keeps the photos of some days longer – a dispute, an investigation.'));
      h.rows.forEach(function (x) { var p = el('p', x.on ? '' : 'muted', (x.on ? 'Kept: ' : 'Released: ') + dmy(x.from_day) + ' – ' + dmy(x.to_day) + ' · ' + x.reason + ' · ' + x.held_by + (x.on ? '' : ' · released by ' + x.released_by + ' – ' + x.release_reason));
        if (x.on && h.can) { var why = inp('text', '', { maxlength: 200, placeholder: 'Why the hold is released' }); why.hidden = true; p.appendChild(why); p.appendChild(btn('sm ghost', 'Release…', function () { if (why.hidden) { why.hidden = false; why.focus(); return; } api('holdRelease', { hold: x.id, reason: why.value }).then(function () { toast('Released – the ' + h.days + '-day rule applies to those photos again.'); draw(); }, function (e) { toast(e.message, true); }); })); }
        w.appendChild(p); });
      if (!h.can) return;
      var f = el('div', 'grid g3'), fr = inp('date', '', { 'aria-label': 'From' }), to = inp('date', '', { 'aria-label': 'To' }), why = inp('text', '', { maxlength: 200, placeholder: 'Why these photos are kept', 'aria-label': 'Why these photos are kept' });
      [['From', fr], ['To', to], ['Reason', why]].forEach(function (k) { var d = el('div'); d.appendChild(el('label', '', k[0])); d.appendChild(k[1]); f.appendChild(d); }); w.appendChild(f);
      w.appendChild(btn('sec', 'Keep these photos', function () { api('holdSave', { id: emp.id, from: fr.value, to: to.value, reason: why.value }).then(function () { toast('Kept – these photos are not removed until the hold is released.'); draw(); }, function (e) { toast(e.message, true); }); }));
    }, function (e) { w.textContent = ''; w.appendChild(el('p', 'muted', e.message)); }); };
    draw();
  }

  window.HRMUS = {
    face: faceSheet,
    pages: PAGES,
    has: function (page) { return PAGES.some(function (p) { return p[0] === page; }); },
    open: function (page, me, init) {
      M.me = me; M.init = init; if (!M.month) M.month = new Date(Date.now() + 19800000).toISOString().slice(0, 7);
      var go = function () { if (page === 'requests') requests(); else if (RULES[page]) rules(page); else muster(); };
      if (M.cfg || RULES[page]) go(); else api('attSetup').then(function (c) { M.cfg = c; go(); }, function () { go(); });      // (the powers: which buttons to show – the server decides anyway)
    },
    _code: CODE
  };
})();
