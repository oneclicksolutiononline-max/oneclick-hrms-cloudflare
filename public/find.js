/* HR – CTRL K (asked 13-11-2026: "ctrl k thew … all kahi hi serch krta yaw"): ONE box that finds
 *   a page of HR · an employee of this site (name, code, mobile, e-mail – the same search as the Employees page) ·
 *   a department or a designation · an action (Add employee, Import, Export, Give sign-in to all …).
 * It only opens what the person may open anyway: the pages are the ones of his menu, an action is offered only when its button
 * is on his screen, and the employees come from the server's own list (empList) with its own checks. Every text is put in as TEXT. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  var F = { items: [], at: 0, seq: 0, timer: 0, people: [], near: [], data: null, q: '' };
  /* (21-11-2026, asked: "hr madhla ctrl k search khup kamjor aahe, tyala ajun powerful kr – kahi pn app madhle data ch related search kel
   * tr search disayla hawa, empty search nahi disnar") A STRONGER SEARCH:
   *   – a page is found by what people call it too (salary, pagar → Payroll; hajeri → Attendance / Muster; rajaa, chutti → Leave …);
   *   – more of HR's own data: work places and projects, Rule Book policies, company policies, shifts, holidays; an employee also by
   *     his designation, department or site (every site's people for the office);
   *   – a small spelling mistake is forgiven (one letter wrong, a letter missing);
   *   – never an empty list: nothing by those words → the closest pages and people, said as such. */
  var WORDS = { dashboard: 'home start overview', employees: 'employee staff people person worker labour karmachari kamgar manus add new master kyc', joining: 'joining new joiner onboarding link bharti', papers: 'papers documents document verify kyc aadhaar adhar pan licence kagad',
    attendance: 'attendance punch hajeri hajiri present sign in out selfie today', muster: 'muster hajeri hajiri register month correction bulk absent present excel', requests: 'requests regularization regularize regularise correction missed punch', phones: 'phones phone mobile device release bind',
    places: 'work places place location geofence site map project thikan', tracking: 'tracking location live gps track route', leave: 'leave rajaa raja suti sutti chutti holiday balance ledger', approvals: 'approvals approve pending overtime comp-off compoff opening balance manjuri',
    month: 'month verification verify approve close lock', payroll: 'payroll salary pagar pay slip payslip advance wages vetan bank', reports: 'reports report excel pdf download ahwal', rulebook: 'rule book rules policy policies shift shifts holiday holidays late weekly off niyam access',
    notices: 'notifications notification reminder whatsapp email alert', ai: 'ai assistant ask question read paper', lists: 'lists pick list compulsory fields', departments: 'departments department vibhag', designations: 'designations designation post pad' };
  // one letter wrong or missing is forgiven in a word of 4 letters or more
  function near1(a, b) { if (a === b) return true; var la = a.length, lb = b.length; if (Math.abs(la - lb) > 1 || la < 4) return false; var i = 0, j = 0, d = 0; while (i < la && j < lb) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (la > lb) i++; else if (lb > la) j++; else { i++; j++; } } return d + (la - i) + (lb - j) <= 1; }
  function loose(text, q) { var toks = norm(text).split(/[^a-z0-9\u0900-\u097f]+/).filter(Boolean), w = q.split(' ').filter(Boolean); if (!w.length) return 0; for (var i = 0; i < w.length; i++) { var ok = false; for (var k = 0; k < toks.length && !ok; k++) ok = toks[k].indexOf(w[i]) === 0 || near1(toks[k], w[i]) || (toks[k].length > w[i].length && (near1(toks[k].slice(0, w[i].length), w[i]) || near1(toks[k].slice(0, w[i].length + 1), w[i]))); if (!ok) return 0; } return 1; }
  var ACTIONS = [['Add employee', 'employees', 'b_add', 'new person join'], ['Import Excel', 'employees', 'b_imp', 'upload sheet'], ['Export Excel', 'employees', 'b_exp', 'download sheet'], ['Give sign-in to all', 'employees', 'b_signin', 'login password']];
  var CAT = { staff: 'Staff', operator: 'Operator', driver: 'Driver', labour: 'Labour' };
  var norm = function (t) { return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  // every word typed must be somewhere in the text; a text that STARTS with what was typed comes first
  function match(text, q) { var t = norm(text), w = q.split(' '); for (var i = 0; i < w.length; i++) if (t.indexOf(w[i]) === -1) return loose(text, q) ? 0.5 : 0; return t.indexOf(q) === 0 ? 2 : 1; }
  function fixed(q) {
    var H = window.HR, out = [], rank = function (list) { return list.filter(function (x) { return x.m; }).sort(function (a, b) { return b.m - a.m; }); };
    var pg = (H && H.pages ? H.pages() : []).map(function (p) { return { kind: 'Pages', mark: '▤', title: p[1], sub: p[2] || 'HR', m: q ? Math.max(match(p[1] + ' ' + p[2], q), match(WORDS[p[0]] || '', q) ? 0.8 : 0) : 1, run: function () { H.go(p[0]); } }; });
    out = out.concat(rank(pg));
    var ac = ACTIONS.filter(function (a) { var b = $(a[2]); return b && !b.hidden && (H && H.pages ? H.pages().some(function (p) { return p[0] === a[1]; }) : false); })
      .map(function (a) { return { kind: 'Actions', mark: '⚡', title: a[0], sub: 'Employees', m: q ? match(a[0] + ' ' + a[3], q) : 1, run: function () { H.go(a[1]); var b = $(a[2]); if (b && !b.hidden && !b.disabled) b.click(); } }; });
    out = out.concat(rank(ac));
    if (q && H && H.lists && H.lists()) {
      var L = H.lists(), can = function (k) { return H.pages().some(function (p) { return p[0] === k; }); };
      [['departments', 'Departments', L.departments], ['designations', 'Designations', L.designations]].forEach(function (k) {
        if (!can('departments')) return;      // (the two lists are one page)
        out = out.concat(rank((k[2] || []).map(function (x) { return { kind: k[1], mark: k[1].slice(0, 1), title: x.name, sub: x.active === false ? 'Inactive' : k[1].slice(0, -1), m: match(x.name, q), run: function () { H.go('departments'); } }; })).slice(0, 5));
      });
    }
    // (21-11-2026) HR's own data, read once when the box is opened (each only if its page is his): places, policies, shifts, holidays
    if (q && F.data) {
      var has = function (k) { return H.pages().some(function (p) { return p[0] === k; }); }, D = F.data, add = function (kind, mark, page, list, title, sub) { if (!has(page)) return; out = out.concat(rank((list || []).map(function (x) { var t = title(x); return { kind: kind, mark: mark, title: t, sub: sub(x), m: t ? match(t + ' ' + sub(x), q) : 0, run: function () { H.go(page); } }; })).slice(0, 5)); };
      add('Work places', '⌖', 'places', D.places, function (x) { return x.name; }, function () { return 'Work place'; });
      add('Projects', '▣', 'places', D.projects, function (x) { return x.name; }, function (x) { return x.active === false ? 'Project · inactive' : 'Project'; });
      add('Rule Book policies', '§', 'rulebook', D.policies, function (x) { return x.name; }, function (x) { return (D.kinds[x.kind] || 'Policy') + (x.active === false ? ' · closed' : ''); });
      add('Company policies', '§', 'rulebook', D.cpolicies, function (x) { return x.title; }, function (x) { return 'Company policy' + (x.category ? ' · ' + x.category : ''); });
      add('Shifts', '◷', 'rulebook', D.shifts, function (x) { return x.name; }, function (x) { return 'Shift' + (x.start && x.end ? ' · ' + String(x.start).slice(0, 5) + ' – ' + String(x.end).slice(0, 5) : ''); });
      add('Holidays', '✦', 'rulebook', D.holidays, function (x) { return x.name; }, function (x) { return 'Holiday' + (x.day ? ' · ' + String(x.day).slice(0, 10).split('-').reverse().join('-') : ''); });
    }
    return out;
  }
  function data() {
    if (F.data || F.dataAsked || !window.HRAPI) return; F.dataAsked = true; var get = function (a) { return window.HRAPI('api/hr', { action: a }).then(function (r) { return r || {}; }, function () { return {}; }); };
    Promise.all([get('placeList'), get('rbList'), get('cpList'), get('attSetup')]).then(function (r) { var kinds = {}; (r[1].kinds || []).forEach(function (k) { kinds[k.key] = k.name; });
      F.data = { places: r[0].places || [], projects: r[0].projects || [], policies: r[1].policies || [], kinds: kinds, cpolicies: r[2].rows || [], shifts: r[3].shifts || [], holidays: r[3].holidays || [] }; if (!$('dlg_find').hidden) draw(); });
  }
  // nothing by those words: the closest pages (by any one word, a spelling mistake forgiven) – else every page; never an empty list
  function closest(q) {
    var H = window.HR, pg = H && H.pages ? H.pages() : [], w = q.split(' ').filter(Boolean);
    var hit = pg.filter(function (p) { return w.some(function (x) { return x.length > 1 && (loose(p[1] + ' ' + (WORDS[p[0]] || ''), x) || norm(p[1] + ' ' + (WORDS[p[0]] || '')).indexOf(x.slice(0, 3)) > -1); }); });
    return (hit.length ? hit : pg).slice(0, 8).map(function (p) { return { kind: hit.length ? 'Closest to “' + q + '”' : 'Nothing by “' + q + '” – the pages of HR', mark: '▤', title: p[1], sub: p[2] || 'HR', run: function () { H.go(p[0]); } }; });
  }
  function draw() {
    var box = $('find_list'), last = ''; box.textContent = '';
    var q = norm($('find_q').value), items = fixed(q).concat(F.people);
    if (q && !items.length && !F.wait) items = F.near.concat(closest(q));      // (21-11-2026) never an empty list
    F.items = items; if (F.at >= items.length) F.at = 0;
    items.forEach(function (it, i) {
      if (it.kind !== last) { last = it.kind; box.appendChild(el('div', 'fd-h', it.kind)); }
      var b = el('button', 'fd-i' + (i === F.at ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', i === F.at ? 'true' : 'false');
      b.appendChild(el('i', '', it.mark)); var t = el('span'); t.appendChild(el('b', '', it.title)); if (it.sub) t.appendChild(el('small', '', it.sub)); b.appendChild(t); if (it.side) b.appendChild(el('em', '', it.side));
      b.onclick = function () { run(i); }; b.onmousemove = function () { if (F.at !== i) { F.at = i; mark(); } }; box.appendChild(b);
    });
    if (!items.length) box.appendChild(el('p', 'fd-none', q ? (F.wait ? 'Searching…' : 'Nothing found for “' + $('find_q').value.trim() + '”.') : 'Type to search.'));
  }
  function mark() { Array.prototype.forEach.call($('find_list').querySelectorAll('.fd-i'), function (b, i) { var on = i === F.at; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); if (on && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); }); }
  function run(i) { var it = F.items[i]; if (!it) return; close(); try { it.run(); } catch (e) { /* the page says what went wrong */ } }
  // the employees: asked from the server 250 ms after the last key (2 letters or more); an older answer never replaces a newer one
  function people() {
    var q = $('find_q').value.trim(), n = ++F.seq; clearTimeout(F.timer); F.people = []; F.near = []; F.wait = false;
    if (q.length < 2 || !window.HRAPI) return;
    F.wait = true;
    var card = function (kind) { return function (e) { return { id: e.id, kind: kind, mark: String(e.name || '?').slice(0, 1).toUpperCase(), title: e.name, sub: [e.code, CAT[e.category] || '', e.designation || '', e.department || '', e.mobile || '', e.site && window.HR.site && e.site !== window.HR.site() ? 'site ' + e.site : ''].filter(Boolean).join(' · '), side: e.status === 'left' ? 'Relieved' : '', run: function () { window.HR.emp(e.id); } }; }; };
    var ask = function (a, body) { return window.HRAPI('api/hr', Object.assign({ action: a }, body)).then(function (r) { return r.rows || []; }, function () { return []; }); };
    F.timer = setTimeout(function () {
      // this site's people by name, code, mobile, e-mail (relieved too) – and, for the office, by designation, department or site
      Promise.all([ask('empList', { q: q, status: '', category: '' }), ask('empList', { q: q, status: 'left', category: '' }), ask('repPick', { q: q })]).then(function (r) {
        if (n !== F.seq) return; var seen = {}, here = window.HR.site ? window.HR.site() : '', all = [];
        r[0].concat(r[1]).forEach(function (e) { if (!seen[e.id]) { seen[e.id] = 1; all.push(card('Employees')(e)); } });
        r[2].forEach(function (e) { if (!seen[e.id] && (!here || e.site === here)) { seen[e.id] = 1; all.push(card('Employees')(e)); } });
        F.people = all.slice(0, 10);
        if (F.people.length || fixed(norm(q)).length) { F.wait = false; draw(); return; }
        // nobody and nothing: the people closest to it – by the first letters of its longest word
        var w = q.split(/\s+/).sort(function (x, y) { return y.length - x.length; })[0] || '', cut = w.slice(0, Math.max(2, Math.min(3, w.length - 1)));
        ask('empList', { q: cut, status: '', category: '' }).then(function (rows) { if (n !== F.seq) return; F.near = rows.slice(0, 5).map(card('People closest to “' + q + '”')); F.wait = false; draw(); });
      });
    }, 250);
  }
  function open() {
    if (!window.HR || !window.HR.pages || !window.HR.pages().length || !document.body.classList.contains('in')) return;
    F.back = document.activeElement; $('dlg_find').hidden = false; var q = $('find_q'); q.value = ''; F.people = []; F.near = []; F.at = 0; F.wait = false; data(); draw(); q.focus();
  }
  function close() { if ($('dlg_find').hidden) return; $('dlg_find').hidden = true; F.seq++; clearTimeout(F.timer); if (F.back && F.back.focus) try { F.back.focus(); } catch (e) { /* the element is gone */ } }
  function start() {
    if (!$('dlg_find')) return;
    $('find_open').onclick = open;
    if (/Mac|iPhone|iPad/.test(navigator.platform || '')) Array.prototype.forEach.call(document.querySelectorAll('.fd-open kbd, .fd-foot span:last-child kbd'), function (k) { k.textContent = '⌘ K'; });
    $('find_q').oninput = function () { F.at = 0; people(); draw(); };
    $('dlg_find').onclick = function (ev) { if (ev.target === $('dlg_find')) close(); };
    document.addEventListener('keydown', function (ev) {
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && String(ev.key).toLowerCase() === 'k') { ev.preventDefault(); if ($('dlg_find').hidden) open(); else close(); return; }
      if ($('dlg_find').hidden) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); close(); }
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); var n = F.items.length; if (n) { F.at = (F.at + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n; mark(); } }
      else if (ev.key === 'Enter') { ev.preventDefault(); run(F.at); }
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.HRFIND = { open: open, close: close, _match: match, _norm: norm, _near1: near1, _loose: loose, _closest: closest };
})();
