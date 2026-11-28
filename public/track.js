/* HR – LOCATION TRACKING (20-11-2026, step 20; the pictures he saw: Live · A person's day · Settings). hr.js opens it:
 * HRTRACK.open(page, me, init). Where the people of the site are WHILE ON DUTY (their IN → their OUT, every 5 minutes from the phone);
 * kept 30 days, then deleted by themselves – never in a backup. Reading only, but "Settings" switches it off for a person / dates
 * (with "Site HR access" → "Location tracking: switch off"). The map is Leaflet (public/vendor/leaflet) with OpenStreetMap's pictures,
 * as on Work places. Every text of a person is put in as TEXT, never as HTML. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  var api = function (action, body) { return window.HRAPI('api/hr', Object.assign({ action: action }, body || {})); };
  var V = { me: null, view: 'live', cat: '', data: null, day: null, set: null, who: '', date: '', map: null, timer: null, q: '', sel: {} };
  var CAT = { staff: 'Staff', operator: 'Operator', driver: 'Driver', labour: 'Labour' };
  var STATE = { place: ['g', 'At work place'], moving: ['b', 'Moving'], outside: ['y', 'Outside'], nosignal: ['s', 'No signal'], off: ['v', 'Tracking off'] };
  var COLOR = { place: '#12A150', moving: '#0B5FA5', outside: '#D97706', nosignal: '#8A94A6', off: '#6B4EE6' };
  var dmy = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('-') : ''; };
  var today = function () { return new Date(Date.now() + 19800000).toISOString().slice(0, 10); };
  var can = function (k) { return window.HRCAN ? window.HRCAN(k) : true; };
  function toast(t, bad) { var e = $('toast'); e.textContent = t; e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, bad ? 8000 : 3500); }
  function fail(e) { toast(e && e.message ? e.message : 'HR did not answer – try again.', true); }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function chip(k, text) { var c = STATE[k] || ['s', k]; return el('span', 'dz-chip ' + c[0], text || c[1]); }
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '').slice(0, 1) + (p.length > 1 ? p[p.length - 1].slice(0, 1) : '')).toUpperCase(); }
  function head(sub, nodes) { if (window.HRHEAD) window.HRHEAD.set('Location tracking', sub, nodes || []); }
  function mins(n) { n = +n || 0; return n >= 60 ? Math.floor(n / 60) + ' h ' + ('0' + (n % 60)).slice(-2) + ' m' : n + ' m'; }

  function draw() {
    var root = $('p_track'); root.textContent = ''; if (V.timer) { clearInterval(V.timer); V.timer = null; }
    head('Where the people of this site are while they are on duty (IN → OUT). Kept 30 days, then deleted by itself – no backup.');
    var tabs = el('div', 'rb-tabs'); [['live', 'Live'], ['day', 'A person\'s day'], ['settings', 'Settings']].forEach(function (x) { var b = btn(V.view === x[0] ? 'on' : '', x[1], function () { V.view = x[0]; draw(); }); tabs.appendChild(b); }); root.appendChild(tabs);
    var body = el('div'); root.appendChild(body);
    if (V.view === 'day') return day(body); if (V.view === 'settings') return settings(body); live(body);
  }

  /* ───── the map (gmap.js): Google Maps when the key is set (init.maps), else OpenStreetMap – the work places, then the people / route.
   * The handle collects every point it draws, so fit() shows them all; it draws itself once the map is ready (the Google SDK loads async). ───── */
  function mapIn(box, places) {
    if (V.map) { try { V.map.destroy(); } catch (e) { /* gone */ } V.map = null; }
    var m = V.map = window.GMAP.map(box);
    (places || []).forEach(function (o) { m.place(o); });
    return m;
  }
  function fit(m) { if (m) m.fit(0.25, 16); }
  function pin(m, lat, lng, color, text, tip) { if (m) m.pin(lat, lng, color, text, tip); }

  /* ───── LIVE ───── */
  function live(root) {
    var cards = el('div'); root.appendChild(cards);
    var row = el('div', 'tk-row'), mb = el('div', 'tk-map'), side = el('div', 'dz-card'); mb.setAttribute('aria-label', 'Map of the people on duty'); row.appendChild(mb); row.appendChild(side); root.appendChild(row);
    side.appendChild(el('p', 'none', 'Reading…'));
    var load = function () {
      api('trackLive').then(function (r) {
        V.data = r; cards.textContent = '';
        var k = el('div', 'dk dk-4'); k.style.gridTemplateColumns = 'repeat(4,minmax(0,1fr))';
        [['On duty, tracked', r.count.tracked, '#12A150'], ['Outside the work places', r.count.outside, '#B56A00'], ['No signal over ' + r.no_signal_min + ' min', r.count.nosignal, '#55607c'], ['Tracking off today', r.count.off, '#6B4EE6']].forEach(function (x) {
          var d = el('div', 'dk-c'), t = el('div'), b = el('b', '', x[1]); b.style.color = x[2]; t.appendChild(el('span', '', x[0])); t.appendChild(b); t.appendChild(el('small', '', 'now · ' + r.now)); d.appendChild(t); k.appendChild(d);
        });
        cards.appendChild(k);
        var m = mapIn(mb, r.places);
        var shown = r.people.filter(function (p) { return !V.cat || p.category === V.cat; });
        shown.forEach(function (p) { if (p.last && m) pin(m, p.last.lat, p.last.lng, COLOR[p.state] || '#8A94A6', initials(p.name), p.name + ' · ' + p.last.at); });
        fit(m);
        side.textContent = ''; var h = el('h3', '', 'People on duty · ' + r.count.duty); h.appendChild(el('span', 'dz-link', 'Every ' + r.every_min + ' minutes')); side.appendChild(h);
        var cats = el('div', 'rb-tabs st-ntabs'); [['', 'All']].concat(Object.keys(CAT).map(function (c) { return [c, CAT[c]]; })).forEach(function (x) { cats.appendChild(btn(V.cat === x[0] ? 'on' : '', x[1], function () { V.cat = x[0]; draw(); })); }); side.appendChild(cats);
        var w = el('div', 'dz-scroll st-who all'); shown.forEach(function (p) {
          var r2 = el('div', 'st-w'); r2.appendChild(el('span', 'dz-av', initials(p.name))); var bx = el('div', 'st-wn'), nm = el('b', '', p.name); if (CAT[p.category]) nm.appendChild(el('em', 'c-' + p.category, CAT[p.category])); bx.appendChild(nm);
          bx.appendChild(el('small', '', p.code + ' · IN ' + p.in + (p.place ? ' · ' + p.place : ''))); r2.appendChild(bx);
          var t = el('div', 'st-wt'); t.appendChild(el('b', '', p.last ? p.last.at : '– –')); t.appendChild(chip(p.state)); r2.appendChild(t);
          r2.style.cursor = 'pointer'; r2.title = 'Open his day'; r2.onclick = function () { V.who = p.id; V.date = today(); V.view = 'day'; draw(); }; w.appendChild(r2);
        });
        side.appendChild(w); if (!shown.length) side.appendChild(el('p', 'none', r.people.length ? 'Nobody of this category.' : 'Nobody is on duty right now.'));
      }, function (e) { side.textContent = ''; side.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer – try again.')); });
    };
    load(); V.timer = setInterval(function () { if (!$('p_track').hidden && V.view === 'live' && !document.hidden) load(); }, 60000);
  }

  /* ───── A PERSON'S DAY ───── */
  function day(root) {
    var bar = el('div', 'tools'), who = el('select'), dt = el('input'); who.setAttribute('aria-label', 'Employee'); dt.type = 'date'; dt.setAttribute('aria-label', 'Day');
    var first = new Date(Date.now() + 19800000 - 29 * 86400000).toISOString().slice(0, 10); dt.min = first; dt.max = today(); dt.value = V.date || today();
    bar.appendChild(who); bar.appendChild(dt); var note = el('span', 'muted', 'Any day of the last 30 days (' + dmy(first) + ' → today)'); note.style.marginLeft = '8px'; bar.appendChild(note); root.appendChild(bar);
    var row = el('div', 'tk-row'), mb = el('div', 'tk-map'), side = el('div', 'dz-card'); mb.setAttribute('aria-label', 'Map of his route'); row.appendChild(mb); row.appendChild(side); root.appendChild(row);
    var show = function () {
      V.who = who.value; V.date = dt.value; side.textContent = ''; if (!V.who) { side.appendChild(el('p', 'none', 'Choose the employee.')); mapIn(mb, []); return; }
      side.appendChild(el('p', 'none', 'Reading…'));
      api('trackDay', { id: V.who, day: V.date }).then(function (r) {
        V.day = r; side.textContent = '';
        side.appendChild(el('h3', '', r.employee.name + ' · ' + dmy(r.day) + (r.duty.length ? ' · ' + r.duty.map(function (d) { return d.in + ' → ' + (d.out || 'now'); }).join(', ') : '')));
        if (r.off) side.appendChild(el('p', 'rb-warn', 'Tracking was OFF for him on this day.'));
        var k = el('div', 'tk-sum'); [['Distance', r.sum.km + ' km'], ['At work places', mins(r.sum.place_min)], ['Outside', mins(r.sum.outside_min)]].forEach(function (x) { var d = el('div'); d.appendChild(el('small', '', x[0])); d.appendChild(el('b', '', x[1])); k.appendChild(d); }); side.appendChild(k);
        if (!r.points.length) side.appendChild(el('p', 'none', r.duty.length ? 'No place was received from his phone on this day.' : 'He was not on duty on this day.'));
        r.parts.forEach(function (p) {
          var line = el('div', 'st-w'), t = el('b', 'tk-t', p.from === p.to ? p.from : p.from + ' – ' + p.to); line.appendChild(t);
          var bx = el('div', 'st-wn'); bx.appendChild(el('span', '', p.kind === 'place' ? p.name : p.kind === 'moving' ? 'On the move' : p.kind === 'outside' ? 'Outside the work places' + (p.name ? ' (' + p.name + ')' : '') : 'No signal (' + mins(p.min) + ')')); line.appendChild(bx);
          var c = el('div', 'st-wt'); c.appendChild(chip(p.kind === 'place' ? 'place' : p.kind)); line.appendChild(c); side.appendChild(line);
        });
        if (r.points.length) { var ex = el('div', 'tools'); ex.style.marginTop = '10px'; ex.appendChild(btn('sec', 'Download the day (Excel)', function () { csv(r); })); side.appendChild(ex); }
        var m = mapIn(mb, r.places);
        if (m && r.points.length) {
          var line = r.points.map(function (p) { return [p.lat, p.lng]; }); m.line(line, '#D2001A', 4);
          pin(m, line[0][0], line[0][1], '#12A150', 'IN', r.points[0].at); pin(m, line[line.length - 1][0], line[line.length - 1][1], '#D2001A', r.duty.some(function (d) { return !d.out; }) ? '●' : 'OUT', r.points[r.points.length - 1].at);
          r.points.forEach(function (p, i) { if (i && i < r.points.length - 1) m.dot(p.lat, p.lng, '#D2001A', p.at); });
        }
        fit(m);
      }, function (e) { side.textContent = ''; side.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer – try again.')); mapIn(mb, []); });
    };
    who.onchange = show; dt.onchange = show;
    var fill = function (rows) { who.textContent = ''; var o0 = el('option', '', '– choose the employee –'); o0.value = ''; who.appendChild(o0); rows.forEach(function (e) { var o = el('option', '', e.name + ' (' + e.code + ') · ' + (CAT[e.category] || '')); o.value = e.id; if (e.id === V.who) o.selected = true; who.appendChild(o); }); show(); };
    if (V.set) fill(V.set.rows); else api('trackSettings').then(function (r) { V.set = r; fill(r.rows); }, function (e) { fail(e); fill([]); });
  }
  function csv(r) {
    var q = function (v) { v = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [['Employee', 'Code', 'Day', 'Time', 'Latitude', 'Longitude', 'Accuracy (m)'].map(q).join(',')];
    r.points.forEach(function (p) { lines.push([r.employee.name, r.employee.code, dmy(r.day), p.at, p.lat, p.lng, p.acc === null ? '' : p.acc].map(q).join(',')); });
    var a = el('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' })); a.download = 'Route_' + r.employee.code + '_' + r.day + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ───── SETTINGS: on for everybody; off for a person (the switch) or only for some dates ───── */
  function settings(root) {
    root.appendChild(el('p', 'none', 'Reading…'));
    api('trackSettings').then(function (r) {
      V.set = r; root.textContent = '';
      var top = el('div', 'rb-site'), t = el('div'); t.appendChild(el('small', '', 'For this site')); t.appendChild(el('b', '', 'Tracking is ON for every employee, from his IN to his OUT – every ' + r.every_min + ' minutes.'));
      t.appendChild(el('span', '', 'Turn it off for a person, or only for some dates. The places are kept ' + r.keep_days + ' days and then deleted by themselves – they are never in a backup or an export.')); top.appendChild(t); root.appendChild(top);
      var bar = el('div', 'tools'), q = el('input'); q.type = 'search'; q.placeholder = 'Search a name or code'; q.value = V.q; q.style.minWidth = '260px'; q.setAttribute('aria-label', 'Search'); bar.appendChild(q);
      var gap = el('span'); gap.style.flex = '1'; bar.appendChild(gap);
      var ticked = function () { return Object.keys(V.sel).filter(function (k) { return V.sel[k]; }); };
      if (r.can) bar.appendChild(btn('sec', 'Turn off for dates… (ticked)', function () { var ids = ticked(); if (!ids.length) { toast('Tick the people first.', true); return; } offSheet(ids, true); }));
      root.appendChild(bar);
      var box = el('div', 'box'), tb = el('table'), th = el('thead'), hr = el('tr'), all = el('input'); all.type = 'checkbox'; all.setAttribute('aria-label', 'Tick everybody shown');
      [r.can ? all : '', 'Employee', 'Tracking', 'Off for dates', 'Changed by'].forEach(function (x) { var c = el('th'); if (typeof x === 'string') c.textContent = x; else c.appendChild(x); hr.appendChild(c); }); th.appendChild(hr); tb.appendChild(th);
      var body = el('tbody'); tb.appendChild(body); box.appendChild(tb); root.appendChild(box);
      var paint = function () {
        body.textContent = ''; var s = q.value.trim().toLowerCase(); V.q = q.value;
        var rows = r.rows.filter(function (e) { return !s || e.name.toLowerCase().indexOf(s) > -1 || String(e.code).toLowerCase().indexOf(s) > -1; });
        all.checked = rows.length > 0 && rows.every(function (e) { return V.sel[e.id]; }); all.onchange = function () { rows.forEach(function (e) { V.sel[e.id] = all.checked; }); paint(); };
        rows.forEach(function (e) {
          var tr = el('tr'); tr.style.cursor = 'default';
          if (r.can) { var c0 = el('td'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!V.sel[e.id]; cb.setAttribute('aria-label', 'Tick ' + e.name); cb.onchange = function () { V.sel[e.id] = cb.checked; }; c0.appendChild(cb); tr.appendChild(c0); }
          var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', e.name)); bx.appendChild(el('small', '', e.code + ' · ' + (CAT[e.category] || ''))); nm.appendChild(bx); tr.appendChild(nm);
          var c2 = el('td'), l = el('label', 'ck sw'), sw = el('input'); sw.type = 'checkbox'; sw.setAttribute('role', 'switch'); sw.checked = e.on; sw.disabled = !r.can; sw.setAttribute('aria-label', 'Tracking of ' + e.name);
          sw.onchange = function () { if (sw.checked) api('trackOn', { employee: e.id }).then(function (n) { toast('Tracking is on again.'); r.rows = n.rows; V.set = n; paint(); }, function (er) { sw.checked = false; fail(er); }); else { sw.checked = true; offSheet([e.id], false); } };
          l.appendChild(sw); l.appendChild(document.createTextNode(e.on ? ' On' : ' Off')); l.style.cssText = 'border:0;padding:0;margin:0'; c2.appendChild(l); tr.appendChild(c2);
          var c3 = el('td');
          if (!e.off.length) c3.appendChild(el('span', 'muted', '–'));
          e.off.forEach(function (o) { var c = el('span', 'dz-chip ' + (o.to ? 'v' : 's'), o.to ? dmy(o.from) + (o.to !== o.from ? ' → ' + dmy(o.to) : ' (one day)') : 'Off – from ' + dmy(o.from)); c.title = o.reason; c3.appendChild(c);
            if (r.can && o.to) { var x = btn('sm ghost', '×', function () { api('trackOn', { id: o.id }).then(function (n) { toast('Those dates are on again.'); r.rows = n.rows; V.set = n; paint(); }, fail); }); x.setAttribute('aria-label', 'Take these dates away'); c3.appendChild(x); } });
          if (r.can) { var add = btn('sm ghost', '+ dates', function () { offSheet([e.id], true); }); add.style.marginLeft = '6px'; c3.appendChild(add); }
          tr.appendChild(c3);
          var last = e.off[e.off.length - 1]; tr.appendChild(el('td', 'muted', last ? last.by + ' · ' + dmy(String(last.at).slice(0, 10)) : '–'));
          body.appendChild(tr);
        });
        if (!rows.length) { var tr0 = el('tr'), td0 = el('td', 'none', 'Nobody matches.'); td0.colSpan = 5; tr0.appendChild(td0); body.appendChild(tr0); }
      };
      q.oninput = paint; paint();
      root.appendChild(el('p', 'muted', 'Who may see and change this: the HO HR and the Super Admin; the HR of the site as Rule Book → Site HR access gives it. Every change is kept with who and when.'));
    }, function (e) { root.textContent = ''; root.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer – try again.')); });
  }
  // the sheet to switch off: the switch (from today, until it is switched on again) or only some dates – always with the reason
  function offSheet(ids, dates) {
    var d = el('div', 'dlg tk-dlg'), s = el('div', 'sheet'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true');
    s.appendChild(el('h2', '', dates ? 'Tracking off for some dates' : 'Switch tracking off')); s.appendChild(el('p', 'sub', (ids.length === 1 ? '1 person' : ids.length + ' people') + (dates ? ' – only on these days; on every other day it stays on.' : ' – from today until it is switched on again.')));
    var g = el('div', 'grid'), from = el('input'), to = el('input'), why = el('input'); from.type = 'date'; to.type = 'date'; from.min = to.min = today(); from.value = today(); to.value = today(); why.type = 'text'; why.maxLength = 200; why.placeholder = 'Why (for example: leave, office work)';
    var f = function (label, input) { var x = el('div'); x.appendChild(el('label', '', label)); x.appendChild(input); g.appendChild(x); };
    if (dates) { f('From', from); f('To', to); } var wr = el('div', 'full'); wr.appendChild(el('label', '', 'Reason *')); wr.appendChild(why); g.appendChild(wr); s.appendChild(g);
    var er = el('p', 'err'); er.hidden = true; er.setAttribute('role', 'alert'); s.appendChild(er);
    var acts = el('div', 'acts'), close = function () { document.removeEventListener('keydown', key); if (d.parentNode) d.parentNode.removeChild(d); }, key = function (ev) { if (ev.key === 'Escape') close(); };
    acts.appendChild(btn('sec', 'Cancel', close));
    var go = btn('pri', dates ? 'Turn off for these dates' : 'Switch off', function () {
      go.disabled = true; api('trackOff', { ids: ids, from: dates ? from.value : today(), to: dates ? to.value : '', reason: why.value }).then(function (n) { close(); V.sel = {}; V.set = n; toast(dates ? 'Off for those dates.' : 'Tracking is off.'); draw(); }, function (e) { go.disabled = false; er.textContent = e.message || String(e); er.hidden = false; });
    }); acts.appendChild(go); s.appendChild(acts); d.appendChild(s); document.body.appendChild(d); document.addEventListener('keydown', key); why.focus();
  }

  window.HRTRACK = {
    pages: [['tracking', 'Location tracking']],
    has: function (page) { return page === 'tracking'; },
    open: function (page, me) { V.me = me; V.set = null; if (!can('track_see')) { var r = $('p_track'); r.textContent = ''; r.appendChild(el('p', 'none', 'Location tracking is not given to you on this site.')); return; } draw(); }
  };
})();
