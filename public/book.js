/* HR – THE RULE BOOK (step 13, 13-11-2026). hr.js opens it: HRBOOK.open(page, me).
 * His words: "super admin kade ek main rule book haway … ek hun anek policy banwayta yeil … employee la site la ho la asign
 * krta yetil … banwaleli policy edit and delet krta yetil … authorization … kon verify krel kon approval krel".
 *   The kinds down the left (Attendance, Late & early, Weekly off, Leave, Comp-off, Overtime); on the right the policies of the
 *   kind as cards – what each says today in plain words, who verifies and who approves, its versions, how many people have it.
 *   The Super Admin makes a policy, changes it (a NEW VERSION FROM A DATE) and closes it. The HR Admin of the site, the HO HR
 *   and the Super Admin GIVE it: to the whole site ("the site's own"), or to chosen people from a date.
 * Every text of a person is put in as TEXT, never as HTML. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  var api = function (action, body) { return window.HRAPI('api/hr', Object.assign({ action: action }, body || {})); };
  var V = { me: null, kind: 'attendance', data: null, view: 'policies', people: null, picked: {}, q: '' };
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], NTH = ['1st', '2nd', '3rd', '4th', '5th'];
  var HINT = { attendance: 'How many hours make a full day and a half day.', late: 'From when a person is late or gone early, and what that costs.', weekoff: 'Which days of the week are off – also only the 2nd and 4th Saturday.',
    leave: 'How leave is earned, whether it is carried on, what happens when he is relieved.', compoff: 'What work on a weekly off or a holiday gives.', overtime: 'From when extra time counts and what it gives.' };
  var dmy = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('-') : ''; };
  var today = function () { return new Date(Date.now() + 19800000).toISOString().slice(0, 10); };
  function toast(t, bad) { var e = $('toast'); e.textContent = t; e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, bad ? 8000 : 3500); }
  function fail(e) { toast(e && e.message ? e.message : 'HR did not answer – try again.', true); }
  function done(title, sub) { if (window.HRPROF && window.HRPROF.saved) window.HRPROF.saved(title, sub || ''); else toast(title); }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  var nameOf = function (id) { var p = (V.data.policies || []).filter(function (x) { return x.id === id; })[0]; return p ? p.name : ''; };
  var roleName = function (k) { var r = (V.data.roles || []).filter(function (x) { return x.key === k; })[0]; return r ? r.name : k; };

  /* what a policy says, in plain words – one line for each thing that is filled (nothing filled: "nothing is applied") */
  function lines(kind, b) {
    b = b || {}; var o = [];
    if (kind === 'attendance') { if (b.full_hours !== undefined) o.push(['Full day', b.full_hours + ' hours or more']); if (b.half_hours !== undefined) o.push(['Half day', b.half_hours + ' hours or more – less is absent']); if (b.once) o.push(['Punch', 'one IN and one OUT a day']); }
    else if (kind === 'late') {
      if (b.grace_min !== undefined) o.push(['Late', 'IN more than ' + b.grace_min + ' min after the shift starts']); if (b.early_min !== undefined) o.push(['Early', 'OUT more than ' + b.early_min + ' min before the shift ends']);
      if (b.free !== undefined) o.push(['In a month', b.free + ' late / early days are only marked – every one after them is a half day']);
      if (b.half_after_min !== undefined) o.push(['Half day at once', 'IN more than ' + b.half_after_min + ' min late']); if (b.half_before_min !== undefined) o.push(['Half day at once', 'OUT more than ' + b.half_before_min + ' min early']);
    } else if (kind === 'weekoff') {
      var d = (b.days || []).map(function (w) { return 'every ' + WD[w]; }); Object.keys(b.nth || {}).forEach(function (w) { d.push('the ' + b.nth[w].map(function (n) { return NTH[n - 1]; }).join(' and ') + ' ' + WD[w]); });
      o.push(['Off', d.length ? d.join(', ') : 'no weekly off – every day is a working day']);
    } else if (kind === 'leave') {
      o.push(['Earned', b.earn === 'sunday' ? 'one leave for each Sunday worked – at most ' + b.per_month + ' a month' : b.per_month + ' leave(s) at the start of every month']);
      o.push(['Unused leave', b.carry === false ? 'lapses at the month\'s end' : 'goes on to the next month']); o.push(['Absent without a request', b.auto_absent ? 'takes one leave by itself' : 'the balance stays – the day is unpaid']);
      if (b.exit) o.push(['When relieved', b.exit === 'pay' ? 'unused leave is paid' + (b.exit_max !== undefined ? ' – at most ' + b.exit_max + ' days' : '') : 'unused leave is not paid']);
    } else if (kind === 'compoff') { o.push(['Work on a day off', b.result === 'leave' ? 'one day added to the Comp-off balance' : b.result === 'pay' ? 'paid as an extra day' : 'gives nothing']); if (b.result !== 'none') o.push(['Counts when', b.full_shift === false ? 'he worked at all' : 'he worked a whole shift']); }
    else if (kind === 'overtime') {
      if (b.after_min !== undefined) o.push(['Counted', 'when OUT is ' + b.after_min + ' min or more after the shift ends']); if (b.round_min !== undefined) o.push(['In steps of', b.round_min + ' min']);
      o.push(['Overtime gives', b.result === 'pay' ? 'pay' + (b.rate !== undefined ? ' – ' + b.rate + ' × the hourly rate' : '') : b.result === 'leave' ? 'leave – a shift\'s hours make one day' : 'nothing']);
    }
    return o;
  }
  /* (18-11-2026, his answer: "sagle Rule Book madhe") the site's rules of before (the old "Attendance rules" of Shifts & rules): they
   * count for a kind the site gives no policy of – shown here, so that every rule is seen in one place; they are changed by a policy */
  var OLDK = { attendance: 1, late: 1, weekoff: 1, leave: 1 };
  function oldLines(kind, r) {
    // (19-11-2026, asked: "leave policy ekach thikani rule book madhech thew") the leave policy of before – it was on the Leave page
    if (kind === 'leave') { var lv = r.leave; if (!lv) return []; return [['Earned', lv.per_month + ' leaves every month'], ['Unused leave', lv.carry ? 'goes on to the next month' : 'lapses at the month\'s end'], ['An absent day', lv.auto_absent ? 'takes one leave (while there is one)' : 'takes nothing – it stays absent'], ['Who approves', lv.levels === 2 ? 'the reporting person, then the HR office' : 'the HR office only'], ['Since', dmy(lv.valid_from)]]; }
    if (kind === 'attendance') return lines('attendance', { full_hours: r.full_hours, half_hours: r.half_hours, once: r.once });
    if (kind === 'weekoff') return (r.week_off || []).length ? lines('weekoff', { days: r.week_off }) : [];
    var o = lines('late', { grace_min: r.grace_min, early_min: r.early_min, half_after_min: r.half_after_min });
    if (r.late_free !== undefined) o.push(['In a month', r.late_free + ' late days are only marked – every one after them is a half day']);
    if (r.late_to_half !== undefined) o.push(['In pay', r.late_to_half + ' late days = one half day less']);
    return o;
  }
  function who(list) { return (list || []).map(function (p) { return p.role ? roleName(p.role) : p.email + (p.stand_in ? ' (or ' + p.stand_in + ')' : ''); }).join(' or '); }

  /* (21-11-2026, asked: "policy pages khup kami samjutiche aahet … current konti policy chalu, konala chalu – all asel tr all, ek jri
   * miss asel tr partial … new policy add or lagu krtana pop madhun confirmations … kontya policy madhun kay hotey, kay kel ki kay
   * hotey he pn proper samjayla haw") THE RULE BOOK SAYS IT PLAINLY: what is in force today and for how many; what a policy of this
   * kind does; what each button does; and every step that changes something is confirmed in a sheet that says what will happen. */
  var MEANS = {
    attendance: 'It decides from the hours worked whether a day is a full day, a half day or absent.',
    late: 'It decides from when a person is late or gone early, and what that costs him.',
    weekoff: 'It decides which days of the week are off. A day off is not absent and needs no leave.',
    leave: 'It decides how leave is earned. An approved leave is paid only while the balance has it – with no balance the day stays absent.',
    compoff: 'It decides what a person gets for work on a weekly off or a holiday.',
    overtime: 'It decides from when extra time counts as overtime and what it gives.' };
  var HOW = [['+ New policy', 'It only makes the policy. Nothing changes for anybody until it is given.'],
    ['Change… (the site\'s own policy)', 'Everybody of the site without a policy of his own gets it from the date – also every new employee.'],
    ['Give to people…', 'Only the people ticked get it from the date. Their own policy counts before the site\'s.'],
    ['Change from a date…', 'A new version of the same policy. Everybody who has it follows the new version from that date.'],
    ['Close', 'It cannot be given any more. The people who have it keep it.']];
  // the state of a kind today: for everybody (all), for some (partial), for nobody (off)
  function stateOf(kind) {
    var r = V.data, def = r.defaults[kind] || {}, c = (r.counts || {})[kind] || { total: 0, site: 0, own: 0, none: 0 };
    if (def.policy_id) return { key: c.own || c.none ? 'partial' : 'all', c: c, def: def };
    return { key: c.own ? 'partial' : 'off', c: c, def: def };
  }
  function stChip(st) { return el('span', 'rb-st ' + st.key, st.key === 'all' ? 'All' : st.key === 'partial' ? 'Partial' : 'Not in force'); }
  function ppl(n) { return n + (n === 1 ? ' person' : ' people'); }
  /* THE CONFIRMATION: what will be done, line by line, a warning where days gone are counted again, and only then the step.
   * rows: [[label, text]]; warn: a text or ''; fn(done, fail) does it. */
  function confirmStep(title, rows, warn, okText, fn, red) {
    var d = sheet(title, 'Read it once – it is done only when you confirm.'); d.body.parentNode.classList.add('rb-cf');
    var dl = el('dl', 'rb-cfl'); rows.forEach(function (x) { if (!x || !x[1]) return; dl.appendChild(el('dt', '', x[0])); dl.appendChild(el('dd', '', x[1])); }); d.body.appendChild(dl);
    if (warn) { var w = el('div', 'rb-warn'); w.appendChild(el('b', '', 'Please note')); w.appendChild(el('p', '', warn)); d.body.appendChild(w); }
    d.acts.appendChild(btn('sec', 'No, go back', d.close));
    var ok = btn(red ? 'pri del' : 'pri', okText, function () { ok.disabled = true; d.err(''); fn(function () { d.close(); }, function (e) { ok.disabled = false; d.err(e && e.message ? e.message : 'HR did not answer – try again.'); }); }); d.acts.appendChild(ok); ok.focus();
  }
  var PAST = 'The date is before today: every day from that date is counted again by this policy. Attendance, leave balances and the pay of a month that is still open change for these people.';
  function pastWarn(day) { return day && day < today() ? PAST : ''; }
  var kindName = function (k) { return ((V.data.kinds || []).filter(function (x) { return x.key === k; })[0] || {}).name || k; };

  /* ───────── the page ───────── */
  function load() { api('rbList').then(function (r) { V.data = r; draw(); }, function (e) { var root = $('p_book'); root.textContent = ''; root.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer – try again.')); }); }
  function draw() {
    var r = V.data, root = $('p_book'); root.textContent = '';
    if (window.HRHEAD && !root.hidden) window.HRHEAD.set('Rule Book', 'Every policy of attendance, leave, weekly off, comp-off and overtime – with its date, who verifies and who approves, and for whom it counts.', r && r.ready && r.can.make ? [btn('st-btn red', '+ New policy', function () { form(null); })] : []);
    if (!r.ready) { var n = el('div', 'rb-off'); n.appendChild(el('b', '', 'The Rule Book is not set up yet')); n.appendChild(el('p', '', r.note || '')); n.appendChild(el('p', 'muted', 'Until then attendance, leave and pay go on exactly as they do today.')); root.appendChild(n); return; }
    var wrap = el('div', 'rb'), side = el('aside', 'rb-side'), main = el('div', 'rb-main');
    r.kinds.forEach(function (k) {
      var n = r.policies.filter(function (p) { return p.kind === k.key; }).length, b = btn('rb-k' + (V.kind === k.key ? ' on' : ''), '', function () { V.kind = k.key; V.view = 'policies'; V.people = null; V.picked = {}; V.only = ''; draw(); });
      var t = el('span'); t.appendChild(el('b', '', k.name)); t.appendChild(el('small', '', HINT[k.key])); b.appendChild(t); var sk = stateOf(k.key); b.appendChild(el('i', 'rb-dot ' + sk.key)); b.title = sk.key === 'all' ? 'In force for everybody' : sk.key === 'partial' ? 'In force for some people only' : 'No policy of the Rule Book in force'; b.appendChild(el('em', '', n)); if (V.kind === k.key) b.setAttribute('aria-current', 'true'); side.appendChild(b);
    });
    wrap.appendChild(side); wrap.appendChild(main); root.appendChild(wrap);
    var tabs = el('div', 'rb-tabs'); [['policies', 'Policies'], ['people', 'Who has which']].forEach(function (x) { var b = btn(V.view === x[0] ? 'on' : '', x[1], function () { V.view = x[0]; draw(); }); tabs.appendChild(b); }); main.appendChild(tabs);
    if (V.view === 'people') people(main); else policies(main);
  }
  function policies(main) {
    var r = V.data, list = r.policies.filter(function (p) { return p.kind === V.kind; }), def = r.defaults[V.kind] || {};
    // IN FORCE TODAY: which policy, since when, and for whom – All / Partial / Not in force
    var st = stateOf(V.kind), c = st.c, top = el('div', 'rb-now ' + st.key), t = el('div', 'rb-now-t'), hd = el('div', 'rb-now-h'); hd.appendChild(el('small', '', 'In force on this site today')); hd.appendChild(stChip(st)); t.appendChild(hd);
    t.appendChild(el('b', '', def.policy_id ? nameOf(def.policy_id) || 'a policy not open for this site' : 'No policy of the Rule Book – the site\'s rules of before count'));
    if (def.policy_id) t.appendChild(el('span', '', 'since ' + dmy(def.valid_from))); if (def.next) t.appendChild(el('span', 'next', 'from ' + dmy(def.next.valid_from) + ': ' + (def.next.policy_id ? nameOf(def.next.policy_id) : 'none')));
    var cnt = el('div', 'rb-cnt'), cell = function (n, label, only, cls) { var b = btn('rb-c ' + (cls || ''), '', function () { V.view = 'people'; V.only = only; draw(); }); b.appendChild(el('b', '', n)); b.appendChild(el('small', '', label)); cnt.appendChild(b); };
    cell(c.total, 'Working on this site', ''); cell(c.site, 'By the site\'s policy', 'site', 'ok'); cell(c.own, 'By a policy of their own', 'person', c.own ? 'warn' : ''); cell(c.none, 'By no policy – the rules of before', 'none', c.none && (def.policy_id || c.own) ? 'warn' : ''); t.appendChild(cnt);
    t.appendChild(el('p', 'rb-say', st.key === 'all' ? 'Everybody of this site follows this policy.' : st.key === 'partial' ? (def.policy_id ? 'Not everybody follows the site\'s policy – press a number to see who.' : 'Only some people have a policy of this kind – the others follow the rules of before. Press a number to see who.') : 'Nobody has a policy of this kind – the rules of before count for everybody.'));
    top.appendChild(t); if (r.can.give) top.appendChild(btn('st-btn', 'Change…', function () { giveSite(); })); main.appendChild(top);
    // what a policy of this kind does, and what each button does
    var how = el('div', 'rb-how'), hw = el('div'); hw.appendChild(el('small', '', 'What this policy does')); hw.appendChild(el('p', '', MEANS[V.kind] || '')); how.appendChild(hw);
    var hd2 = el('details'); hd2.appendChild(el('summary', '', 'What each button does')); var hl = el('dl'); HOW.forEach(function (x) { hl.appendChild(el('dt', '', x[0])); hl.appendChild(el('dd', '', x[1])); }); hd2.appendChild(hl);
    hd2.appendChild(el('p', 'muted', 'A date before today counts the days from that date again. A month approved by the HO HR is never changed.')); how.appendChild(hd2); main.appendChild(how);
    if (!def.policy_id && OLDK[V.kind]) {
      var ol = oldLines(V.kind, r.old || {}), ob = el('div', 'rb-warn rb-old'); ob.appendChild(el('b', '', 'The site\'s rules of before – they count now'));
      if (ol.length) { var odl = el('dl'); ol.forEach(function (x) { odl.appendChild(el('dt', '', x[0])); odl.appendChild(el('dd', '', x[1])); }); ob.appendChild(odl); } else ob.appendChild(el('p', '', 'None set – nothing of this kind is applied.'));
      ob.appendChild(el('p', 'muted', 'To change them: make a policy of this kind and give it to the site ("Change…" above).')); main.appendChild(ob);
    }
    if (!list.length) { main.appendChild(el('p', 'none', r.can.make ? 'No policy of this kind yet – press "+ New policy".' : 'No policy of this kind is open for this site yet – the Super Admin makes them.')); return; }
    var grid = el('div', 'rb-grid');
    list.forEach(function (p) {
      var c = el('div', 'rb-card' + (p.active ? '' : ' closed')), h = el('div', 'rb-h'), nm = el('div'); nm.appendChild(el('b', '', p.name));
      nm.appendChild(el('small', '', p.valid_from ? 'version of ' + dmy(p.valid_from) + (p.versions.length > 1 ? ' · ' + p.versions.length + ' versions' : '') : 'starts ' + dmy((p.versions[p.versions.length - 1] || {}).valid_from)));
      h.appendChild(nm); var tags = el('div', 'rb-tags'); if (!p.active) tags.appendChild(el('span', 'st s-left', 'Closed')); if (def.policy_id === p.id) tags.appendChild(el('span', 'st s-active', 'In force · the site\'s own')); if (p.people) tags.appendChild(el('span', 'st s-pending', 'Given to ' + ppl(p.people))); if (p.active && def.policy_id !== p.id && !p.people) tags.appendChild(el('span', 'st s-left', 'Not given to anybody')); h.appendChild(tags); c.appendChild(h);
      var body = p.body || (p.versions[p.versions.length - 1] || {}).body, au = p.auth || (p.versions[p.versions.length - 1] || {}).auth || {}, dl = el('dl'), ls = lines(p.kind, body);
      ls.forEach(function (x) { dl.appendChild(el('dt', '', x[0])); dl.appendChild(el('dd', '', x[1])); }); if (!ls.length) { dl.appendChild(el('dt', '', 'Says')); dl.appendChild(el('dd', '', 'nothing is applied')); }
      c.appendChild(dl);
      var a = el('div', 'rb-auth'); if ((au.verify || []).length) { a.appendChild(el('span', '', 'Verify')); a.appendChild(el('b', '', who(au.verify))); a.appendChild(el('i', '', '→')); } a.appendChild(el('span', '', 'Approve')); a.appendChild(el('b', '', who(au.approve) || '–')); c.appendChild(a);
      c.appendChild(el('p', 'rb-for', p.sites.length ? 'Site: ' + p.sites.map(siteName).join(', ') : 'Every site (an old policy)'));
      var f = el('div', 'rb-do');
      if (r.can.give && p.active && p.open) f.appendChild(btn('st-btn', 'Give to people…', function () { V.view = 'people'; V.want = p.id; draw(); }));
      if (r.can.make) { f.appendChild(btn('st-btn', 'Change from a date…', function () { form(p); })); f.appendChild(btn('st-btn', p.active ? 'Close' : 'Open again', function () { confirmStep(p.active ? 'Close this policy?' : 'Open this policy again?', [['Policy', p.name], ['What happens', p.active ? 'It cannot be given to anybody any more. The people who have it today keep it – nothing changes for them.' : 'It can be given again. Nothing changes for anybody until it is given.']], p.active && def.policy_id === p.id ? 'It is the site\'s own policy: it stays in force for the site. To take it away from the site, use "Change…" at the top.' : '', p.active ? 'Yes, close it' : 'Yes, open it', function (ok, no) { api('rbClose', { id: p.id, active: !p.active }).then(function () { ok(); done(p.active ? 'Closed' : 'Open again', p.name); load(); }, no); }); }));
        if (!p.people && def.policy_id !== p.id) f.appendChild(btn('st-btn del', 'Delete', function () { confirmStep('Delete this policy?', [['Policy', p.name], ['What happens', 'It leaves the Rule Book. Only a policy that was never given to anybody can be deleted – so nothing changes for anybody.']], '', 'Yes, delete it', function (ok, no) { api('rbDelete', { id: p.id }).then(function () { ok(); done('Deleted', p.name); load(); }, no); }, true); })); }
      c.appendChild(f);
      if (p.versions.length > 1) { var d = el('details', 'rb-ver'); d.appendChild(el('summary', '', 'Earlier and coming versions')); p.versions.forEach(function (v) { var row = el('p'); row.appendChild(el('b', '', 'From ' + dmy(v.valid_from))); row.appendChild(document.createTextNode(' – ' + (lines(p.kind, v.body).map(function (x) { return x[0] + ': ' + x[1]; }).join('; ') || 'nothing is applied') + ' · by ' + v.by)); d.appendChild(row); }); c.appendChild(d); }
      grid.appendChild(c);
    });
    main.appendChild(grid);
  }

  /* ───────── who has which: the people of the site, tick some, give them a policy from a date ───────── */
  function people(main) {
    var r = V.data, list = r.policies.filter(function (p) { return p.kind === V.kind && p.active && p.open; });
    if (!V.people) { main.appendChild(el('p', 'none', 'Reading…')); api('rbPeople', { kind: V.kind }).then(function (x) { V.people = x.rows || []; draw(); }, fail); return; }
    var tools = el('div', 'tools'), q = el('input'); q.type = 'search'; q.placeholder = 'Search name or code'; q.value = V.q; q.setAttribute('aria-label', 'Search'); q.oninput = function () { V.q = q.value; rows(); }; tools.appendChild(q);
    var sel = el('select'); sel.setAttribute('aria-label', 'Policy to give'); var o0 = el('option', '', '– the site\'s own policy –'); o0.value = ''; sel.appendChild(o0); list.forEach(function (p) { var o = el('option', '', p.name); o.value = p.id; sel.appendChild(o); }); if (V.want) sel.value = V.want;
    var from = el('input'); from.type = 'date'; from.value = today(); from.setAttribute('aria-label', 'From which day'); var why = el('input'); why.type = 'text'; why.maxLength = 200; why.placeholder = 'Reason (optional)'; why.setAttribute('aria-label', 'Reason');
    var give = btn('pri', 'Give to the ticked', function () {
      var ids = Object.keys(V.picked).filter(function (k) { return V.picked[k]; }); if (!ids.length) { toast('Tick at least one employee.', true); return; } if (!from.value) { toast('From: choose the day.', true); return; }
      var pn = sel.value ? nameOf(+sel.value) : '', names = V.people.filter(function (e) { return V.picked[e.id]; }).map(function (e) { return e.name; });
      confirmStep('Give this policy to ' + ppl(ids.length) + '?', [['Kind', kindName(V.kind)], ['Policy', pn || 'None of their own – back to the site\'s own policy'], ['From', dmy(from.value)], ['For', names.slice(0, 6).join(', ') + (names.length > 6 ? ' and ' + (names.length - 6) + ' more' : '')],
        ['What happens', pn ? 'From that date these people follow this policy, not the site\'s. Everybody else stays as he is.' : 'From that date these people follow the site\'s own policy again.']], pastWarn(from.value), 'Yes, give it',
        function (ok, no) { api('rbAssign', { kind: V.kind, policy_id: sel.value ? +sel.value : null, valid_from: from.value, employees: ids, reason: why.value }).then(function (x) { ok(); done('Given', x.given + (x.given === 1 ? ' employee' : ' employees') + ' · from ' + dmy(from.value)); V.people = null; V.picked = {}; V.want = null; load(); }, no); });
    });
    if (r.can.give) { tools.appendChild(sel); tools.appendChild(from); tools.appendChild(why); tools.appendChild(give); }
    var c = stateOf(V.kind).c, fl = el('div', 'rb-fl'); [['', 'Everybody', c.total], ['site', 'By the site\'s policy', c.site], ['person', 'By a policy of their own', c.own], ['none', 'By no policy', c.none]].forEach(function (x) { var b = btn('rb-f' + ((V.only || '') === x[0] ? ' on' : ''), '', function () { V.only = x[0]; draw(); }); b.appendChild(document.createTextNode(x[1] + ' ')); b.appendChild(el('b', '', x[2])); fl.appendChild(b); });
    main.appendChild(fl); main.appendChild(tools);
    var box = el('div', 'box'), t = el('table'), th = el('thead'), hr = el('tr'), all = el('input'); all.type = 'checkbox'; all.setAttribute('aria-label', 'Tick everybody shown');
    var h0 = el('th'); if (r.can.give) h0.appendChild(all); hr.appendChild(h0); ['Employee', 'Category', 'Policy today', 'From'].forEach(function (x) { hr.appendChild(el('th', '', x)); }); th.appendChild(hr); t.appendChild(th); var tb = el('tbody'); t.appendChild(tb); box.appendChild(t); main.appendChild(box);
    var CAT = { staff: 'Staff', operator: 'Operator', driver: 'Driver', labour: 'Labour' };
    function rows() {
      tb.textContent = ''; var f = V.q.trim().toLowerCase(), only = V.only || '', shown = V.people.filter(function (e) { return (!only || (e.from || 'none') === only) && (!f || e.name.toLowerCase().indexOf(f) > -1 || String(e.code).toLowerCase().indexOf(f) > -1); });
      shown.forEach(function (e) {
        var tr = el('tr'), c = el('td'), ck = el('input'); ck.type = 'checkbox'; ck.checked = !!V.picked[e.id]; ck.setAttribute('aria-label', 'Tick ' + e.name); ck.onchange = function () { V.picked[e.id] = ck.checked; count(); }; if (r.can.give) c.appendChild(ck); tr.appendChild(c);
        var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', e.name)); bx.appendChild(el('small', '', e.code)); nm.appendChild(bx); tr.appendChild(nm);
        var ct = el('td'); ct.appendChild(el('span', 'cat c-' + e.category, CAT[e.category] || e.category)); tr.appendChild(ct);
        tr.appendChild(el('td', '', e.policy_id ? nameOf(e.policy_id) || 'a policy not open for this site' : 'None – the rules of before'));
        var fr = el('td'); fr.appendChild(el('span', 'st ' + (e.from === 'person' ? 's-pending' : e.from === 'site' ? 's-active' : 's-left'), e.from === 'person' ? 'His own · since ' + dmy(e.since) : e.from === 'site' ? 'The site\'s' : 'None')); tr.appendChild(fr);
        tr.style.cursor = 'default'; tb.appendChild(tr);
      });
      all.checked = shown.length > 0 && shown.every(function (e) { return V.picked[e.id]; }); all.onchange = function () { shown.forEach(function (e) { V.picked[e.id] = all.checked; }); rows(); count(); };
      if (!shown.length) { var tr0 = el('tr'), td0 = el('td', 'none', 'Nobody matches.'); td0.colSpan = 5; tr0.appendChild(td0); tb.appendChild(tr0); }
    }
    function count() { var n = Object.keys(V.picked).filter(function (k) { return V.picked[k]; }).length; give.textContent = n ? 'Give to ' + n + ' ticked' : 'Give to the ticked'; }
    rows(); count();
  }
  // the site's own policy of this kind, from a date
  function giveSite() {
    var r = V.data, list = r.policies.filter(function (p) { return p.kind === V.kind && p.active && p.open; }), d = sheet('The site\'s own policy · ' + (r.kinds.filter(function (k) { return k.key === V.kind; })[0] || {}).name, 'Everybody of this site who has no policy of his own gets it – also every new employee. The days before the date keep what they had.');
    var g = el('div', 'grid'), sel = el('select'); var o0 = el('option', '', '– none: the site\'s rules of before –'); o0.value = ''; sel.appendChild(o0); list.forEach(function (p) { var o = el('option', '', p.name); o.value = p.id; sel.appendChild(o); }); sel.value = (r.defaults[V.kind] || {}).policy_id || '';
    var from = el('input'); from.type = 'date'; from.value = today(); field(g, 'Policy', sel); field(g, 'From which day', from); d.body.appendChild(g);
    d.acts.appendChild(btn('sec', 'Cancel', d.close)); var ok = btn('pri', 'Continue', function () {
      if (!from.value) { d.err('From which day: choose the day.'); return; } d.err('');
      var c = stateOf(V.kind).c, pn = sel.value ? nameOf(+sel.value) : '', get = c.total - c.own;
      confirmStep('Give this policy to the whole site?', [['Kind', kindName(V.kind)], ['Policy', pn || 'None – the site\'s rules of before'], ['From', dmy(from.value)], ['For', ppl(get) + ' of ' + c.total + ' – everybody without a policy of his own, and every new employee'],
        ['Not for', c.own ? ppl(c.own) + ' with a policy of their own – they keep it' : ''], ['What happens', pn ? 'From that date their days are counted by this policy. The days before it keep what they had.' : 'From that date the site\'s rules of before count again for them.']], pastWarn(from.value), 'Yes, give it to the site',
        function (yes, no) { api('rbDefault', { kind: V.kind, policy_id: sel.value ? +sel.value : null, valid_from: from.value }).then(function () { yes(); d.close(); done('Saved', 'The site\'s own policy · from ' + dmy(from.value)); V.people = null; load(); }, no); });
    }); d.acts.appendChild(ok);
  }

  /* ───────── a new policy / a new version of one (Super Admin) ───────── */
  function field(parent, label, input, hint) { var d = el('div'), l = el('label', '', label); d.appendChild(l); d.appendChild(input); if (hint) d.appendChild(el('small', 'rb-hint', hint)); parent.appendChild(d); return input; }
  function sheet(title, sub) {
    var d = el('div', 'dlg'), s = el('div', 'sheet wide'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.appendChild(el('h2', '', title)); if (sub) s.appendChild(el('p', 'sub', sub));
    var body = el('div'), err = el('p', 'err'); err.hidden = true; err.setAttribute('role', 'alert'); var acts = el('div', 'acts'); s.appendChild(body); s.appendChild(err); s.appendChild(acts); d.appendChild(s);
    var close = function () { document.removeEventListener('keydown', key); if (d.parentNode) d.parentNode.removeChild(d); }, key = function (ev) { if (ev.key === 'Escape') close(); }; document.addEventListener('keydown', key); document.body.appendChild(d);
    return { body: body, acts: acts, close: close, err: function (t) { err.textContent = t || ''; err.hidden = !t; } };
  }
  function numIn(v, ph) { var i = el('input'); i.type = 'number'; i.step = 'any'; i.min = '0'; if (v !== undefined && v !== null) i.value = v; i.placeholder = ph || 'leave empty = not applied'; return i; }
  /* (14-11-2026, asked: "rule book madhe nkki kay takaych he samjat nahi he simplify kr suggestion de drop down de") A NUMBER IS CHOSEN,
   * not typed: the usual values with their unit, "Not applied" (the rule is left out), or "Other" – then it is typed. */
  function numPick(v, list, unit) {
    var w = el('div', 'rb-num'), sel = el('select'), inp = numIn(undefined, 'type the number'), has = v !== undefined && v !== null && v !== '';
    var add = function (val, text) { var o = el('option', '', text); o.value = val; sel.appendChild(o); };
    add('', 'Not applied'); list.forEach(function (n) { add(String(n), UNIT[unit](n)); }); add('other', 'Other – type it');
    var show = function () { inp.hidden = sel.value !== 'other'; };
    var set = function (x) { var t = x === undefined || x === null || x === '' ? '' : String(Number(x)); if (t === '' || list.map(String).indexOf(t) > -1) { sel.value = t; inp.value = ''; } else { sel.value = 'other'; inp.value = t; } show(); };
    sel.onchange = function () { show(); if (sel.value === 'other') inp.focus(); }; inp.setAttribute('aria-label', 'The number');
    w.appendChild(sel); w.appendChild(inp); set(has ? v : '');
    return { el: w, get: function () { return sel.value === 'other' ? inp.value : sel.value; }, set: set };
  }
  var UNIT = { hours: function (n) { return n + ' hours'; }, minutes: function (n) { return n + ' minutes'; }, days: function (n) { return n + ' days'; }, month: function (n) { return n + ' a month'; }, times: function (n) { return n + ' times'; } };
  var USUAL = { full_hours: [[8, 8.5, 9, 10, 12], 'hours'], half_hours: [[4, 4.5, 5, 6], 'hours'], grace_min: [[0, 5, 10, 15, 20, 30], 'minutes'], early_min: [[0, 5, 10, 15, 20, 30], 'minutes'], free: [[0, 1, 2, 3, 4, 5], 'days'],
    half_after_min: [[30, 60, 90, 120, 180, 240], 'minutes'], half_before_min: [[30, 60, 90, 120, 180, 240], 'minutes'], per_month: [[1, 1.5, 2, 2.5, 3, 4], 'month'], exit_max: [[15, 30, 45, 60, 90], 'days'],
    after_min: [[15, 30, 45, 60], 'minutes'], round_min: [[15, 30, 60], 'minutes'], rate: [[1, 1.5, 2], 'times'] };
  /* SUGGESTIONS – usual policies to start from. Choosing one only FILLS the form: nothing counts until it is saved, and every
   * value can still be changed. w = the weekly off: days off every week, nth = { day: [weeks of the month] }. */
  var IDEAS = {
    attendance: [['Office – 8 hours a full day, 4 hours a half day', { full_hours: 8, half_hours: 4, once: false }], ['Site – 9 hours a full day, 4.5 hours a half day', { full_hours: 9, half_hours: 4.5, once: false }], ['Site, long shift – 12 hours a full day, 6 hours a half day', { full_hours: 12, half_hours: 6, once: false }]],
    late: [['Usual – late after 15 minutes, 3 days a month allowed', { grace_min: 15, early_min: 15, free: 3 }], ['Strict – late after 5 minutes, none allowed', { grace_min: 5, early_min: 5, free: 0 }], ['With a half day – late after 15 minutes, half day after 2 hours', { grace_min: 15, early_min: 15, free: 3, half_after_min: 120, half_before_min: 120 }]],
    weekoff: [['Every Sunday', { w: [0], nth: {} }], ['Every Sunday + the 2nd and 4th Saturday', { w: [0], nth: { 6: [2, 4] } }], ['Every Saturday and Sunday', { w: [0, 6], nth: {} }], ['No weekly off (a road site)', { w: [], nth: {} }]],
    leave: [['1.5 leaves every month, carried on', { earn: 'month', per_month: 1.5, carry: true, auto_absent: false }], ['1 leave every month, carried on', { earn: 'month', per_month: 1, carry: true, auto_absent: false }], ['One leave for each Sunday worked, at most 4 a month (a road site)', { earn: 'sunday', per_month: 4, carry: true, auto_absent: false }]],
    compoff: [['A day in the Comp-off balance – for a whole shift', { result: 'leave', full_shift: true }], ['Pay for an extra day – for a whole shift', { result: 'pay', full_shift: true }], ['Nothing', { result: 'none', full_shift: true }]],
    overtime: [['Pay at the plain rate – after 30 minutes, in steps of 30', { after_min: 30, round_min: 30, result: 'pay', rate: 1 }], ['Pay at double rate – after 60 minutes, in steps of 30', { after_min: 60, round_min: 30, result: 'pay', rate: 2 }], ['Leave – after 60 minutes, in steps of 60', { after_min: 60, round_min: 60, result: 'leave' }]] };
  // a site by its name and code (his sites as the Portal said); a site he does not have: its code
  function siteName(c) { var x = ((V.me && V.me.sites) || []).filter(function (y) { return y.code === c; })[0]; return x && x.name && x.name !== c ? x.name + ' (' + c + ')' : c; }
  function pickIn(list, v) { var s = el('select'); list.forEach(function (x) { var o = el('option', '', x[1]); o.value = x[0]; s.appendChild(o); }); if (v !== undefined) s.value = String(v); return s; }
  function form(p) {
    var r = V.data, kind = p ? p.kind : V.kind, b = (p && (p.body || (p.versions[0] || {}).body)) || {}, au = (p && (p.auth || (p.versions[0] || {}).auth)) || { verify: [], approve: [] }, kn = (r.kinds.filter(function (k) { return k.key === kind; })[0] || {}).name;
    var cur = p && p.valid_from ? String(p.valid_from).slice(0, 10) : '';
    var d = sheet(p ? 'Change "' + p.name + '" from a date' : 'New policy · ' + kn, p ? 'This is what counts today' + (cur ? ' – since ' + dmy(cur) : '') + '. Change what you need and save. Keep the date to correct this version; choose a later date when the change should start from that day.' : HINT[kind] + ' Choose from the lists – "Not applied" leaves a rule out.');
    var g = el('div', 'grid g3'), name = el('input'); name.maxLength = 60; name.value = p ? p.name : ''; var from = el('input'); from.type = 'date'; from.value = cur || today();      // (21-11-2026, asked) the version of today WITH ITS DATE – not today's date
    // (18-11-2026, his correction) a policy is of its own site: a new one – the site open at the top; a new version keeps its site
    var forSite = el('div', 'rb-site1', (p && p.sites.length ? p.sites : [r.site]).map(siteName).join(', '));
    field(g, 'Name *', name); field(g, 'Counts from *', from); field(g, 'Site', forSite, p ? '' : 'The policy is only for this site – for another site, open that site at the top.'); d.body.appendChild(g);
    d.body.appendChild(el('p', 'fs', 'What it says'));
    // a suggestion to start from (a new policy only): it fills the form, nothing more
    var idea = null; if (!p && IDEAS[kind]) { idea = pickIn([['', 'Choose a usual policy to fill the form…']].concat(IDEAS[kind].map(function (x, i) { return [String(i), x[0]]; }))); var ib = el('div', 'rb-idea'); ib.appendChild(el('label', '', 'Start from a suggestion')); ib.appendChild(idea); ib.appendChild(el('small', 'rb-hint', 'It only fills the form below – change anything, then Save.')); d.body.insertBefore(ib, d.body.lastChild); }
    var f = el('div', 'grid g3'), get = {}, put = {}; d.body.appendChild(f);
    var N = function (key, label, hint) { var u = USUAL[key], n = numPick(b[key], u[0], u[1]); field(f, label, n.el, hint); get[key] = n.get; put[key] = n.set; }, P = function (key, label, list, hint) { var s = field(f, label, pickIn(list, b[key]), hint); get[key] = function () { return s.value; }; put[key] = function (v) { s.value = v === undefined ? list[0][0] : String(v); }; }, Y = function (key, label, def) { var s = field(f, label, pickIn([['yes', 'Yes'], ['no', 'No']], (b[key] === undefined ? def : b[key]) ? 'yes' : 'no')); get[key] = function () { return s.value === 'yes'; }; put[key] = function (v) { s.value = (v === undefined ? def : v) ? 'yes' : 'no'; }; };
    if (kind === 'attendance') { N('full_hours', 'Hours for a full day'); N('half_hours', 'Hours for a half day', 'less than this is absent'); Y('once', 'One IN and one OUT a day', false); }
    else if (kind === 'late') { N('grace_min', 'Late after (minutes)', 'after the shift starts'); N('early_min', 'Early before (minutes)', 'before the shift ends'); N('free', 'Late / early days allowed in a month', 'every one after them is a half day'); N('half_after_min', 'Half day when later than (minutes)'); N('half_before_min', 'Half day when gone earlier than (minutes)'); }
    else if (kind === 'weekoff') {
      var grid = el('div', 'rb-wo'), state = {}; WD.forEach(function (w, i) {
        var row = el('div'), nth = (b.nth || {})[i] || (b.nth || {})[String(i)] || [], every = (b.days || []).indexOf(i) > -1; state[i] = every ? [1, 2, 3, 4, 5] : nth.slice(); row.appendChild(el('b', '', w));
        NTH.forEach(function (n, k) { var l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = state[i].indexOf(k + 1) > -1; c.setAttribute('data-wo', i + ':' + (k + 1)); c.onchange = function () { state[i] = state[i].filter(function (x) { return x !== k + 1; }); if (c.checked) state[i].push(k + 1); }; l.appendChild(c); l.appendChild(document.createTextNode(' ' + n)); row.appendChild(l); });
        grid.appendChild(row);
      });
      f.className = ''; f.appendChild(el('p', 'rb-hint', 'Tick the weeks of the month in which the day is off. All five ticked = every week. Nothing ticked anywhere = no weekly off (a road site).')); f.appendChild(grid);
      put.w = function (days, nth) { WD.forEach(function (w, i) { state[i] = (days || []).indexOf(i) > -1 ? [1, 2, 3, 4, 5] : ((nth || {})[i] || []).slice(); }); grid.querySelectorAll('input[data-wo]').forEach(function (c) { var a = c.getAttribute('data-wo').split(':'); c.checked = state[a[0]].indexOf(Number(a[1])) > -1; }); };
      get.days = function () { return Object.keys(state).filter(function (k) { return state[k].length === 5; }).map(Number); }; get.nth = function () { var o = {}; Object.keys(state).forEach(function (k) { if (state[k].length && state[k].length < 5) o[k] = state[k].slice().sort(); }); return o; };
    } else if (kind === 'leave') { P('earn', 'How leave is earned *', [['month', 'So many at the start of every month'], ['sunday', 'One for each Sunday worked']]); N('per_month', 'Leaves a month *', 'by a Sunday worked: at most so many'); Y('carry', 'Unused leave goes on to the next month', true); Y('auto_absent', 'An absent day takes one leave by itself', false); P('exit', 'Unused leave when he is relieved', [['', '– not decided –'], ['pay', 'It is paid'], ['none', 'It is not paid']]); N('exit_max', 'Relieving: at most so many days are paid'); }
    else if (kind === 'compoff') { P('result', 'Work on a day off gives *', [['leave', 'A day in the Comp-off balance'], ['pay', 'Pay for an extra day'], ['none', 'Nothing']]); Y('full_shift', 'Only when he worked a whole shift', true); }
    else if (kind === 'overtime') { N('after_min', 'Counted when later than the shift\'s end by (minutes)'); N('round_min', 'Counted in steps of (minutes)', '30 = 50 minutes count as 30'); P('result', 'Overtime gives *', [['pay', 'Pay'], ['leave', 'Leave (a shift\'s hours = one day)'], ['none', 'Nothing']]); N('rate', 'Pay: times the hourly rate', '1 = the plain rate'); }
    // IN PLAIN WORDS – what the form says now (the same lines as on the policy's card), drawn again at every change
    var body = function () { var o = {}; Object.keys(get).forEach(function (k) { var v = get[k](); if (USUAL[k]) { if (v !== '' && isFinite(Number(v))) o[k] = Number(v); } else if (v !== '' || k !== 'exit') o[k] = v; }); return o; };
    var plain = el('div', 'rb-plain'), say = function () { plain.textContent = ''; plain.appendChild(el('b', '', 'In plain words')); var bd = body(), L = kind === 'leave' && bd.per_month === undefined ? [] : lines(kind, bd); if (!L.length) plain.appendChild(el('p', 'muted', kind === 'leave' ? 'Choose "Leaves a month" – a leave policy needs it.' : 'Nothing is chosen yet – nothing would be applied.'));
      L.forEach(function (x) { var row = el('p'); row.appendChild(el('span', '', x[0])); row.appendChild(document.createTextNode(x[1])); plain.appendChild(row); }); };
    d.body.appendChild(plain); f.addEventListener('change', say); f.addEventListener('input', say); say();
    if (idea) idea.onchange = function () { var x = IDEAS[kind][Number(idea.value)]; if (idea.value === '' || !x) return; var v = x[1];
      if (kind === 'weekoff') put.w(v.w, v.nth); else Object.keys(put).forEach(function (k) { put[k](v[k]); });
      if (!name.value.trim()) name.value = x[0].split(' – ')[0].slice(0, 60); say(); };
    // who verifies, who approves
    d.body.appendChild(el('p', 'fs', 'Who verifies and who approves'));
    d.body.appendChild(el('p', 'rb-hint', 'Verify = the first check (it may be left empty). Approve = the final yes – choose at least one. Choose a role from the list, or type one person\'s e-mail and press Add.'));
    var ag = el('div', 'grid'), step = function (label, list, hint) {
      var box = el('div', 'rb-step'), picked = (list || []).map(function (x) { return Object.assign({}, x); }), chips = el('div', 'rb-chips'), add = el('div', 'rb-add');
      var paint = function () { chips.textContent = ''; picked.forEach(function (x, i) { var c = el('span', 'rb-chip', x.role ? roleName(x.role) : x.email + (x.stand_in ? ' (or ' + x.stand_in + ')' : '')); var rm = btn('', '×', function () { picked.splice(i, 1); paint(); }); rm.setAttribute('aria-label', 'Remove'); c.appendChild(rm); chips.appendChild(c); }); if (!picked.length) chips.appendChild(el('small', 'muted', hint)); };
      var role = pickIn([['', '+ a role…']].concat(r.roles.map(function (x) { return [x.key, x.name]; }))); role.onchange = function () { if (role.value && !picked.some(function (x) { return x.role === role.value; })) picked.push({ role: role.value }); role.value = ''; paint(); };
      var mail = el('input'); mail.type = 'email'; mail.placeholder = 'or a person\'s e-mail'; var sub = el('input'); sub.type = 'email'; sub.placeholder = 'stand-in (optional)';
      var plus = btn('sm ghost', 'Add', function () { var m = mail.value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(m)) { toast('A person: his e-mail.', true); return; } var o = { email: m }; if (sub.value.trim()) o.stand_in = sub.value.trim().toLowerCase(); picked.push(o); mail.value = ''; sub.value = ''; paint(); });
      add.appendChild(role); add.appendChild(mail); add.appendChild(sub); add.appendChild(plus); box.appendChild(el('label', '', label)); box.appendChild(chips); box.appendChild(add); ag.appendChild(box); paint(); return function () { return picked; };
    };
    var ver = step('Verify (may be left empty)', au.verify, 'nobody – it goes straight to approval'), app = step('Approve *', au.approve, 'choose at least one'); d.body.appendChild(ag);
    d.acts.appendChild(btn('sec', 'Cancel', d.close));
    var ok = btn('pri', 'Continue', function () {
      var body = {}; Object.keys(get).forEach(function (k) { body[k] = get[k](); });
      d.err(''); if (name.value.trim().length < 2) { d.err('Name: at least 2 letters.'); return; } if (!from.value) { d.err('Counts from: choose the day.'); return; }
      var au2 = { verify: ver(), approve: app() }, says = lines(kind, body).map(function (x) { return x[0] + ': ' + x[1]; }).join(' · ') || 'nothing is applied', def = r.defaults[kind] || {}, onSite = p && def.policy_id === p.id, c = stateOf(kind).c, has = p ? (onSite ? c.site : 0) + (p.people || 0) : 0;
      confirmStep(p ? 'Save this new version?' : 'Make this policy?', [['Kind', kn], ['Policy', name.value.trim()], ['Counts from', dmy(from.value) + (p && cur && from.value === cur ? ' – the same date: it corrects the version of today' : '')], ['It says', says], ['Verify', who(au2.verify) || 'nobody – straight to approval'], ['Approve', who(au2.approve) || '–'],
        ['What happens', p ? (has ? ppl(has) + ' have this policy: from that date they follow the new version.' : 'Nobody has this policy today – nothing changes until it is given.') : 'The policy is made. Nothing changes for anybody until you give it – to the site ("Change…") or to people ("Give to people…").']], p && has ? pastWarn(from.value) : '', p ? 'Yes, save the new version' : 'Yes, make it',
        function (yes, no) { api('rbSave', { id: p ? p.id : undefined, kind: kind, name: name.value, valid_from: from.value, body: body, auth: au2 }).then(function () { yes(); d.close(); done('Saved', name.value + ' · from ' + dmy(from.value)); V.kind = kind; load(); }, no); });
    }); d.acts.appendChild(ok); name.focus();
  }

  /* ───────── APPROVALS: what waits for "verify" and "approve" – overtime, comp-off, extra leave ───────── */
  var A = { status: 'pending', view: 'asks', month: '', found: null, picked: {} };
  var KIND = { overtime: 'Overtime', compoff: 'Comp-off', leave_credit: 'Leave days', att_import: 'Attendance correction' }, CATN = { staff: 'Staff', operator: 'Operator', driver: 'Driver', labour: 'Labour' };
  function what(r) {
    var b = r.body || {};
    if (r.kind === 'overtime') return (Math.round(b.minutes / 6) / 10) + ' h extra → ' + (b.result === 'leave' ? b.days + ' day(s) in the Comp-off balance' : b.result === 'pay' ? 'pay (' + b.rate + ' × the hourly rate)' : 'nothing');
    if (r.kind === 'compoff') return 'worked ' + b.hours + ' h on a day off → ' + (b.result === 'leave' ? b.days + ' day in the Comp-off balance' : 'pay for an extra day');
    if (r.kind === 'att_import') return (b.changes || []).length + ' day(s) of ' + b.month + ' to set right – ' + (b.reason || '');
    if (r.kind === 'leave_credit' && b.opening) return 'Opening balance of ' + b.people + (b.people === 1 ? ' person' : ' people') + ' · Paid leave ' + b.paid + ' · Comp-off ' + b.comp + (b.file ? ' · ' + b.file : '') + ' – ' + (b.reason || '');
    if (r.kind === 'leave_credit') return (b.days > 0 ? '+' : '') + b.days + ' day(s) · ' + (b.bucket === 'comp' ? 'Comp-off' : 'Paid leave') + (b.source === 'opening' ? ' · opening balance' : '') + ' – ' + (b.reason || '');
    return '';
  }
  function approvals() {
    var root = $('p_book'); root.textContent = '';
    if (window.HRHEAD && !root.hidden) window.HRHEAD.set('Approvals', 'Overtime, comp-off and extra leave count only after they are verified and approved – by whom each policy says.', []);
    var tabs = el('div', 'rb-tabs'); [['asks', 'Requests'], ['extras', 'Overtime & comp-off of the month'], ['opening', 'Opening leave balance'], ['bank', 'Bank changes']].forEach(function (x) { tabs.appendChild(btn(A.view === x[0] ? 'on' : '', x[1], function () { A.view = x[0]; approvals(); })); }); root.appendChild(tabs);
    var body = el('div'); root.appendChild(body); if (A.view === 'extras') extras(body); else if (A.view === 'opening') opening(body); else if (A.view === 'bank') bank(body); else asks(body);
  }
  /* (18-11-2026, Phase 1 – step 14) BANK CHANGES: a change of an employee's bank details asked on his page or with the employee sheet
   * waits here; the HO HR or the Super Admin approves or refuses it (one, or the ticked ones at once) – never who asked it, never the
   * employee himself. Until then the old details stay. What the employee was told by e-mail is shown. */
  var BK = { status: 'waiting', picked: {} };
  function bank(root) {
    var tools = el('div', 'tools'); [['waiting', 'Waiting'], ['approved', 'Approved'], ['refused', 'Refused'], ['replaced', 'Replaced']].forEach(function (k) { tools.appendChild(btn(BK.status === k[0] ? 'sm' : 'sm ghost', k[1], function () { BK.status = k[0]; BK.picked = {}; approvals(); })); }); root.appendChild(tools);
    api('bankList', { status: BK.status }).then(function (r) {
      if (!r.ready) { root.appendChild(el('p', 'none', r.note)); return; }
      var told = function (q) { var m = (q.told || [])[q.told.length - 1]; return m ? (m.sent ? 'Told by e-mail (' + dmy(m.at) + ')' : 'Not told: ' + m.why) : ''; };
      var box = el('div', 'box'), t = el('table'), th = el('thead'), hr = el('tr'); ['', 'Employee', 'New bank details', 'Asked', 'The employee', 'Where it stands', ''].forEach(function (x) { hr.appendChild(el('th', '', x)); }); th.appendChild(hr); t.appendChild(th); var tb = el('tbody'); t.appendChild(tb); box.appendChild(t);
      r.rows.forEach(function (q) {
        var tr = el('tr'); tr.style.cursor = 'default'; var ck = el('td');
        if (q.can) { var c = el('input'); c.type = 'checkbox'; c.checked = !!BK.picked[q.id]; c.setAttribute('aria-label', 'Tick ' + q.name); c.onchange = function () { BK.picked[q.id] = c.checked; }; ck.appendChild(c); } tr.appendChild(ck);
        var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', q.name || '–')); bx.appendChild(el('small', '', q.code)); nm.appendChild(bx); tr.appendChild(nm);
        var nb = el('td'); nb.style.whiteSpace = 'normal'; nb.appendChild(el('div', '', [q.bank_name, q.bank_ifsc].filter(Boolean).join(' · '))); nb.appendChild(el('small', 'rb-hint', 'Account ' + (q.account || '–') + (q.old_last4 ? ' (was …' + q.old_last4 + ')' : '') + (q.bank_holder ? ' · ' + q.bank_holder : ''))); tr.appendChild(nb);
        var as = el('td'); as.style.whiteSpace = 'normal'; as.appendChild(el('div', '', q.asked_by)); as.appendChild(el('small', 'rb-hint', dmy(q.asked_at) + (q.source === 'sheet' ? ' · employee sheet' : ' · his page'))); tr.appendChild(as);
        var tl = el('td', '', told(q)); tl.style.whiteSpace = 'normal'; tr.appendChild(tl);
        var st = el('td'); st.style.whiteSpace = 'normal'; st.appendChild(el('span', 'st ' + (q.status === 'approved' ? 's-active' : q.status === 'waiting' ? 's-incomplete' : 's-left'), { waiting: 'Waits for approval', approved: 'Approved', refused: 'Refused', replaced: 'Replaced by a newer one' }[q.status]));
        if (q.decided_by) st.appendChild(el('small', 'rb-hint', 'by ' + q.decided_by + (q.note ? ' – ' + q.note : ''))); tr.appendChild(st);
        var a = el('td');
        if (q.can) {
          var note = el('input'); note.type = 'text'; note.maxLength = 200; note.placeholder = 'Why it is refused'; note.setAttribute('aria-label', 'Why it is refused'); note.hidden = true; note.style.cssText = 'height:38px;border:1px solid #ECECEE;border-radius:10px;padding:0 10px;margin-right:6px';
          var send = function (ok) { api('bankDecide', { ids: [q.id], ok: ok, note: note.value }).then(function (x) { if (x.skipped.length) toast(x.skipped[0].why, true); else done(ok ? 'Approved' : 'Refused', (q.name || '') + ' · bank details'); approvals(); }, fail); };
          a.appendChild(note); a.appendChild(btn('mz-ok', 'Approve', function () { send(true); })); a.appendChild(btn('mz-no', 'Refuse', function () { if (note.hidden) { note.hidden = false; note.focus(); } else send(false); }));
        }
        tr.appendChild(a); tb.appendChild(tr);
      });
      if (r.rows.some(function (q) { return q.can; })) tools.appendChild(btn('pri', 'Approve the ticked', function () { var ids = Object.keys(BK.picked).filter(function (k) { return BK.picked[k]; }).map(Number); if (!ids.length) { toast('Tick at least one.', true); return; }
        api('bankDecide', { ids: ids, ok: true }).then(function (x) { done('Approved', x.done + (x.done === 1 ? ' bank change' : ' bank changes') + (x.skipped.length ? ' · ' + x.skipped.length + ' not yours to approve' : '')); BK.picked = {}; approvals(); }, fail); }));
      root.appendChild(box); if (!r.rows.length) root.appendChild(el('p', 'none', BK.status === 'waiting' ? 'Nothing waits.' : 'Nothing here.'));
      if (BK.status === 'waiting' && r.rows.length && !r.can) root.appendChild(el('p', 'muted', 'The HO HR or the Super Admin approves these.'));
    }, fail);
  }
  function asks(root) {
    var tools = el('div', 'tools'); [['pending', 'Waiting'], ['approved', 'Approved'], ['refused', 'Refused'], ['cancelled', 'Taken back']].forEach(function (k) { tools.appendChild(btn(A.status === k[0] ? 'sm' : 'sm ghost', k[1], function () { A.status = k[0]; approvals(); })); }); root.appendChild(tools);
    api('askList', { status: A.status }).then(function (r) {
      if (!r.ready) { root.appendChild(el('p', 'none', r.note)); return; }
      var box = el('div', 'box'), t = el('table'), th = el('thead'), hr = el('tr'); ['Employee', 'What', 'Day', 'It is', 'Where it stands', ''].forEach(function (x) { hr.appendChild(el('th', '', x)); }); th.appendChild(hr); t.appendChild(th); var tb = el('tbody'); t.appendChild(tb); box.appendChild(t);
      r.rows.forEach(function (q) {
        var tr = el('tr'); tr.style.cursor = 'default'; var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', q.name || '–')); bx.appendChild(el('small', '', q.code + (q.category ? ' · ' + CATN[q.category] : ''))); nm.appendChild(bx); tr.appendChild(nm);
        tr.appendChild(el('td', '', KIND[q.kind] || q.kind)); tr.appendChild(el('td', '', dmy(q.day))); var w = el('td', '', what(q)); w.style.whiteSpace = 'normal'; tr.appendChild(w);
        var last = (q.steps || [])[q.steps.length - 1], st = el('td'); st.style.whiteSpace = 'normal';
        st.appendChild(el('span', 'st ' + (q.status === 'approved' ? 's-active' : q.status === 'refused' ? 's-left' : 's-incomplete'), q.status === 'pending' ? (q.stage === 'verify' ? 'Waits for verify' : 'Waits for approval') : q.status === 'approved' ? 'Approved' : q.status === 'cancelled' ? 'Taken back' : 'Refused'));
        st.appendChild(el('small', 'rb-hint', q.status === 'pending' ? who((q.auth || {})[q.stage]) : (last ? 'by ' + last.by + (last.note ? ' – ' + last.note : '') : ''))); tr.appendChild(st);
        var a = el('td');
        if (q.can) {
          var note = el('input'); note.type = 'text'; note.maxLength = 200; note.placeholder = 'Why it is refused'; note.setAttribute('aria-label', 'Why it is refused'); note.hidden = true; note.style.cssText = 'height:38px;border:1px solid #ECECEE;border-radius:10px;padding:0 10px;margin-right:6px';
          var send = function (ok) { api('askDecide', { id: q.id, ok: ok, note: note.value }).then(function (x) { done(ok ? (x.status === 'approved' ? 'Approved' : 'Verified') : 'Refused', (q.name || '') + ' · ' + (KIND[q.kind] || '')); approvals(); }, fail); };
          a.appendChild(note); a.appendChild(btn('mz-ok', q.stage === 'verify' ? 'Verify' : 'Approve', function () { send(true); })); a.appendChild(btn('mz-no', 'Refuse', function () { if (note.hidden) { note.hidden = false; note.focus(); } else send(false); }));
        }
        // (step 16) a request that still waits is taken back – by who sent it, the HR Admin, the HO HR or the Super Admin (the server checks)
        if (q.status === 'pending' && V.me && (String(q.asked_by || '').toLowerCase() === String(V.me.user.email || '').toLowerCase() || (window.HRCAN ? window.HRCAN('ask_cancel') : (V.me.user.role === 'admin' || V.me.user.role === 'super')))) a.appendChild(btn('sm ghost', 'Take back', function () { var why = window.prompt('Why is it taken back? (Nothing of it was applied.)'); if (why === null) return; api('askCancel', { id: q.id, reason: why }).then(function () { done('Taken back', (q.name || '') + ' · ' + (KIND[q.kind] || '')); approvals(); }, fail); }));
        tr.appendChild(a); tb.appendChild(tr);
      });
      root.appendChild(box); if (!r.rows.length) root.appendChild(el('p', 'none', A.status === 'pending' ? 'Nothing waits.' : 'Nothing here.'));
    }, fail);
  }
  function extras(root) {
    var tools = el('div', 'tools'), m = el('input'); m.type = 'month'; m.value = A.month || today().slice(0, 7); m.setAttribute('aria-label', 'Month'); m.onchange = function () { A.month = m.value; A.picked = {}; approvals(); }; tools.appendChild(m);
    var send = btn('pri', 'Send the ticked for approval', function () { var rows = Object.keys(A.picked).filter(function (k) { return A.picked[k]; }).map(function (k) { var p = k.split('|'); return { employee_id: p[0], kind: p[1], day: p[2] }; }); if (!rows.length) { toast('Tick at least one.', true); return; } send.disabled = true; api('extraAsk', { month: m.value, rows: rows }).then(function (x) { done('Sent for approval', x.sent + (x.sent === 1 ? ' day' : ' days')); A.picked = {}; A.view = 'asks'; A.status = 'pending'; approvals(); }, function (e) { send.disabled = false; fail(e); }); });
    tools.appendChild(send); root.appendChild(tools);
    api('extraFind', { month: m.value }).then(function (r) {
      if (!r.ready) { root.appendChild(el('p', 'none', r.note)); return; }
      var box = el('div', 'box'), t = el('table'), th = el('thead'), hr = el('tr'), all = el('input'); all.type = 'checkbox'; all.setAttribute('aria-label', 'Tick all that can be sent'); var h0 = el('th'); h0.appendChild(all); hr.appendChild(h0);
      ['Employee', 'Day', 'What', 'It is', 'Where it stands'].forEach(function (x) { hr.appendChild(el('th', '', x)); }); th.appendChild(hr); t.appendChild(th); var tb = el('tbody'); t.appendChild(tb); box.appendChild(t);
      var free = r.rows.filter(function (q) { return q.status !== 'pending' && q.status !== 'approved'; });
      r.rows.forEach(function (q) {
        var k = q.employee_id + '|' + q.kind + '|' + q.day, can = q.status !== 'pending' && q.status !== 'approved', tr = el('tr'), c = el('td'); tr.style.cursor = 'default';
        if (can) { var ck = el('input'); ck.type = 'checkbox'; ck.checked = !!A.picked[k]; ck.setAttribute('aria-label', 'Tick ' + q.name + ' ' + dmy(q.day)); ck.onchange = function () { A.picked[k] = ck.checked; }; c.appendChild(ck); } tr.appendChild(c);
        var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', q.name)); bx.appendChild(el('small', '', q.code + ' · ' + (CATN[q.category] || ''))); nm.appendChild(bx); tr.appendChild(nm);
        tr.appendChild(el('td', '', dmy(q.day))); tr.appendChild(el('td', '', KIND[q.kind])); var w = el('td', '', what(q)); w.style.whiteSpace = 'normal'; tr.appendChild(w);
        var st = el('td'); st.appendChild(el('span', 'st ' + (q.status === 'approved' ? 's-active' : q.status === 'pending' ? 's-incomplete' : 's-left'), q.status === 'approved' ? 'Approved' : q.status === 'pending' ? (q.stage === 'verify' ? 'Waits for verify' : 'Waits for approval') : q.status === 'refused' ? 'Refused – can be sent again' : 'Not sent yet')); tr.appendChild(st); tb.appendChild(tr);
      });
      all.onchange = function () { free.forEach(function (q) { A.picked[q.employee_id + '|' + q.kind + '|' + q.day] = all.checked; }); approvals(); };
      root.appendChild(box); if (!r.rows.length) root.appendChild(el('p', 'none', 'No overtime and no work on a day off in this month – or no policy of the Rule Book gives anything for it.'));
    }, fail);
  }

  /* ───────── a person's LEAVE on his page: the two balances, the ledger (where every day came from), "add / take days" ───────── */
  var SRC = { month: 'Leave of the month', sunday: 'Sunday worked', opening: 'Opening balance', hr: 'HR office', overtime: 'Overtime', compoff: 'Work on a day off', leave: 'Leave taken', absent: 'Absent', lapse: 'Lapsed' };
  function ledger(id, card, box, live, canAsk) {
    card.hidden = true; box.textContent = '';
    api('leaveLedger', { id: id }).then(function (r) {
      if (!live() || !r.book) return;      // no leave policy of the Rule Book for him: his page stays as it was
      card.hidden = false; var top = el('div', 'lg-top');
      [['Paid leave', r.paid, 'k-p'], ['Comp-off', r.comp, 'k-v'], ['Booked ahead', r.booked, 'k-o'], ['Asked, not decided', r.pending, 'k-l']].forEach(function (x) { var d = el('div', x[2]); d.appendChild(el('b', '', x[1])); d.appendChild(el('span', '', x[0])); top.appendChild(d); }); box.appendChild(top);
      var list = el('div', 'lg-list'); r.ledger.slice(0, 14).forEach(function (x) { var row = el('div'); row.appendChild(el('b', x.days > 0 ? 'plus' : 'minus', (x.days > 0 ? '+' : '') + x.days)); var t = el('span'); t.appendChild(el('i', '', (SRC[x.source] || x.source) + (x.bucket === 'comp' ? ' · Comp-off' : ''))); t.appendChild(el('small', '', dmy(x.day) + (x.text && x.text !== SRC[x.source] ? ' – ' + x.text : ''))); row.appendChild(t); list.appendChild(row); });
      if (!r.ledger.length) list.appendChild(el('p', 'muted', 'Nothing in his ledger yet.')); box.appendChild(list); if (r.ledger.length > 14) box.appendChild(el('p', 'muted', '+ ' + (r.ledger.length - 14) + ' earlier lines'));
      var ab = Object.keys(r.absent || {}); if (ab.length) { var n = { none: 0, refused: 0, nobalance: 0 }; ab.forEach(function (k) { n[r.absent[k]]++; }); box.appendChild(el('p', 'warn', 'Absent: ' + [n.none ? n.none + ' with no request' : '', n.refused ? n.refused + ' although the leave was refused' : '', n.nobalance ? n.nobalance + ' – the balance had no more' : ''].filter(Boolean).join(' · ') + '.')); }
      if (canAsk) { var a = el('div', 'ep-row'); a.appendChild(btn('sec', 'Add or take days…', function () { askDays(id, function () { ledger(id, card, box, live, canAsk); }); })); box.appendChild(a); }
    }, function () { /* not set up, or not his to see: the card stays away */ });
  }
  function askDays(id, after) {
    var d = sheet('Add or take leave days', 'It is ASKED here and added to his balance when it is approved – by whom his leave policy says (the HO HR when he has none).');
    var g = el('div', 'grid g3'), bucket = pickIn([['paid', 'Paid leave'], ['comp', 'Comp-off']], 'paid'), days = el('input'); days.type = 'number'; days.step = '0.5'; days.placeholder = '2 or -1 or 0.5'; var day = el('input'); day.type = 'date'; day.value = today();
    var why = el('input'); why.maxLength = 200; var open = pickIn([['no', 'No'], ['yes', 'Yes – his opening balance']], 'no');
    field(g, 'Balance', bucket); field(g, 'Days *', days, 'a minus takes days away'); field(g, 'On which day', day); d.body.appendChild(g); var g2 = el('div', 'grid'); field(g2, 'Reason *', why); field(g2, 'Is this his opening balance?', open); d.body.appendChild(g2);
    d.acts.appendChild(btn('sec', 'Cancel', d.close)); var ok = btn('pri', 'Send for approval', function () { ok.disabled = true; api('leaveCreditAsk', { id: id, bucket: bucket.value, days: +days.value, day: day.value, reason: why.value, opening: open.value === 'yes' }).then(function (x) { d.close(); done('Sent for approval', x.stage === 'verify' ? 'It waits for "verify" first' : 'It waits for approval'); if (after) after(); }, function (e) { ok.disabled = false; d.err(e.message); }); }); d.acts.appendChild(ok); days.focus();
  }

  /* ───────── BULK ATTENDANCE CORRECTION: the month as an Excel sheet out, the corrected sheet back in ─────────
   * (his words: "attendance export karel jith a aahe tith p kare nantr import karel") Only what is in the person's favour is
   * taken; the file is first LOOKED AT (nothing saved) and shown line by line, then set right with one reason. (20-11-2026) It is
   * shown in the Muster ("Bulk correction (Excel)") – one place for a day corrected and for many; Approvals has no tab of it. */
  /* ───────── THE OPENING LEAVE BALANCE OF MANY PEOPLE (his answer: "HR fills by Excel → approval → credited") ───────── */
  function opening(root) {
    var st = A.open || (A.open = { day: today(), look: null, rows: null, file: '' });
    var card = el('div', 'rb-site'), t = el('div'); t.appendChild(el('small', '', 'How it works')); t.appendChild(el('b', '', '1 Download the sheet · 2 fill Paid leave and Comp-off in Excel · 3 import the file'));
    t.appendChild(el('span', '', 'The file is looked at first. Then ONE request goes for approval – the balances get their days only when it is approved. A person gets an opening balance once: a second one is refused.')); card.appendChild(t); root.appendChild(card);
    var tools = el('div', 'tools'), d = el('input'); d.type = 'date'; d.value = st.day; d.max = today(); d.setAttribute('aria-label', 'The balance is as of this day'); d.onchange = function () { st.day = d.value || today(); }; var lb = el('label', 'rb-hint', 'As of'); lb.style.cssText = 'margin:0;align-self:center'; tools.appendChild(lb); tools.appendChild(d);
    var exp = btn('sec', 'Download the sheet (Excel)', function () {
      exp.disabled = true; Promise.all([api('rbPeople', { kind: 'leave' }), xlsx()]).then(function (x) {
        exp.disabled = false; var r = x[0]; if (!r.ready) { toast(r.note, true); return; } if (!x[1]) { toast('The Excel part could not be loaded – try again.', true); return; }
        var rows = [['Code', 'Name', 'Category', 'Paid leave', 'Comp-off']].concat(r.rows.map(function (w) { return [w.code, w.name, CATN[w.category] || w.category, '', '']; }));
        var ws = window.XLSX.utils.aoa_to_sheet(rows), wb = window.XLSX.utils.book_new(); ws['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 10 }, { wch: 12 }, { wch: 12 }]; window.XLSX.utils.book_append_sheet(wb, ws, 'Opening balance');
        var help = window.XLSX.utils.aoa_to_sheet([['RCL HR – opening leave balance'], [''], ['Write the days each person has today: in "Paid leave" and, if he has any, in "Comp-off". Whole or half days (5, 2.5).'], ['Leave both empty for a person who has nothing – his row is skipped.'], ['Do not change Code. A person who has an opening balance already is refused.']]); help['!cols'] = [{ wch: 110 }]; window.XLSX.utils.book_append_sheet(wb, help, 'How to');
        var a = el('a'); a.href = URL.createObjectURL(new Blob([window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = 'Opening_leave_balance.xlsx'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); done('Downloaded', 'The sheet of ' + r.rows.length + ' people');
      }, function (e) { exp.disabled = false; fail(e); });
    });
    var pick = el('input'); pick.type = 'file'; pick.accept = '.xlsx,.xls,.csv'; pick.hidden = true;
    pick.onchange = function () {
      var f = pick.files && pick.files[0]; if (!f) return; xlsx().then(function (ok) {
        if (!ok) { toast('The Excel part could not be loaded – try again.', true); return; }
        var rd = new FileReader(); rd.onload = function () {
          var rows = []; try {
            var wb = window.XLSX.read(new Uint8Array(rd.result), { type: 'array' }), tbl = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }), h = (tbl[0] || []).map(function (x) { return String(x).trim().toLowerCase(); });
            var ci = h.indexOf('code'), pi = h.indexOf('paid leave'), mi = h.indexOf('comp-off'); if (ci < 0 || (pi < 0 && mi < 0)) throw new Error('The sheet needs the columns "Code", "Paid leave" and "Comp-off" – use the downloaded sheet.');
            tbl.slice(1).forEach(function (row) { var code = String(row[ci] || '').trim(); if (code) rows.push({ code: code, paid: pi > -1 ? String(row[pi]).trim() : '', comp: mi > -1 ? String(row[mi]).trim() : '' }); });
          } catch (e) { toast(e.message || 'This file could not be read.', true); return; }
          if (!rows.length) { toast('The file has no person in it.', true); return; }
          st.rows = rows; st.file = f.name; api('leaveOpening', { rows: rows, day: st.day, dry: true }).then(function (r) { st.look = r; approvals(); }, fail);
        }; rd.readAsArrayBuffer(f);
      }); pick.value = '';
    };
    tools.appendChild(exp); tools.appendChild(btn('pri', 'Import the filled sheet…', function () { pick.click(); })); tools.appendChild(pick); root.appendChild(tools);
    var r = st.look; if (!r) return;
    var sum = el('div', 'rb-site'), tt = el('div'); tt.appendChild(el('small', '', st.file + ' · as of ' + dmy(r.day))); tt.appendChild(el('b', '', r.people + (r.people === 1 ? ' person' : ' people') + ' · Paid leave ' + r.paid + ' · Comp-off ' + r.comp + ' · ' + r.refusedCount + ' refused · ' + r.skipped + ' left empty')); sum.appendChild(tt);
    if (r.people) { var why = el('input'); why.type = 'text'; why.maxLength = 200; why.placeholder = 'Reason for the whole file *'; why.setAttribute('aria-label', 'Reason for the whole file'); why.style.cssText = 'height:42px;border:1px solid #ECECEE;border-radius:10px;padding:0 12px;min-width:280px;font:inherit';
      var go = btn('st-btn red', 'Send for approval', function () { go.disabled = true; api('leaveOpening', { rows: st.rows, day: st.day, reason: why.value, file_name: st.file }).then(function (x) { st.look = null; st.rows = null; done('Sent for approval', 'The opening balance of ' + x.people + (x.people === 1 ? ' person waits' : ' people waits') + ' in Approvals'); A.view = 'asks'; A.status = 'pending'; approvals(); }, function (e) { go.disabled = false; fail(e); }); });
      sum.appendChild(why); sum.appendChild(go); }
    root.appendChild(sum);
    var box = el('div', 'box'), tb0 = el('table'), th = el('thead'), hr = el('tr'); ['Employee', 'Paid leave', 'Comp-off', ''].forEach(function (x) { hr.appendChild(el('th', '', x)); }); th.appendChild(hr); tb0.appendChild(th); var tb = el('tbody'); tb0.appendChild(tb); box.appendChild(tb0);
    r.take.forEach(function (c) { var tr = el('tr'); tr.style.cursor = 'default'; var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', c.name)); bx.appendChild(el('small', '', c.code)); nm.appendChild(bx); tr.appendChild(nm); tr.appendChild(el('td', '', c.paid || '–')); tr.appendChild(el('td', '', c.comp || '–')); var ok = el('td'); ok.appendChild(el('span', 'st s-active', 'Will be added')); tr.appendChild(ok); tb.appendChild(tr); });
    r.refused.forEach(function (c) { var tr = el('tr'); tr.style.cursor = 'default'; var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', c.name || c.code)); bx.appendChild(el('small', '', c.code)); nm.appendChild(bx); tr.appendChild(nm); tr.appendChild(el('td', '', '')); tr.appendChild(el('td', '', '')); var w = el('td'); w.style.whiteSpace = 'normal'; w.appendChild(el('span', 'st s-left', 'Refused')); w.appendChild(el('small', 'rb-hint', c.why)); tr.appendChild(w); tb.appendChild(tr); });
    root.appendChild(box);
  }
  function xlsx() { return new Promise(function (ok) { if (window.XLSX) return ok(true); var s = document.createElement('script'); s.src = '/vendor/xlsx-0.20.3.full.min.js'; s.onload = function () { ok(!!window.XLSX); }; s.onerror = function () { ok(false); }; document.head.appendChild(s); }); }
  /* (21-11-2026, asked with his picture of the page: "bulk correction keli ki as kay correct keley te samjayla hawa") WHAT ONE BULK
   * CORRECTION SET RIGHT: who made it, when, why, from which file – and every person with his days: what the day was → what it became. */
  function bulkSeen(root, st, redraw) {
    var back = btn('sec', '← All corrections', function () { st.seen = null; redraw(); }); var top = el('div', 'tools'); top.appendChild(back); root.appendChild(top);
    if (!st.seen.data) { root.appendChild(el('p', 'none', 'Reading…')); var want = st.seen; api('attImportRows', { id: want.id }).then(function (x) { if (st.seen !== want) return; want.data = x; redraw(); }, function (e) { if (st.seen === want) { st.seen = null; redraw(); } fail(e); }); return; }
    var r = st.seen.data, i = r.import, card = el('div', 'rb-site'), t = el('div');
    t.appendChild(el('small', '', 'Bulk correction #' + i.id + ' · ' + i.month + ' · ' + dmy(String(i.at).slice(0, 10)) + ' · ' + i.by));
    t.appendChild(el('b', '', r.days + (r.days === 1 ? ' day' : ' days') + ' set right for ' + r.people.length + (r.people.length === 1 ? ' employee' : ' employees') + (i.refused ? ' · ' + i.refused + ' refused' : '')));
    t.appendChild(el('span', '', 'Reason: ' + (i.reason || '–') + ' · File: ' + (i.file_name || '–') + (i.refused ? ' · The refused lines were shown when the file was looked at; they changed nothing.' : ''))); card.appendChild(t); root.appendChild(card);
    var q = el('input'); q.type = 'search'; q.placeholder = 'Search name or code'; q.setAttribute('aria-label', 'Search'); q.value = st.seen.q || ''; top.appendChild(q);
    var box = el('div', 'box'), t2 = el('table'), th = el('thead'), hr = el('tr'); ['Employee', 'Days', 'Which day: it was → it became'].forEach(function (h) { hr.appendChild(el('th', '', h)); }); th.appendChild(hr); t2.appendChild(th); var tb = el('tbody'); t2.appendChild(tb); box.appendChild(t2); root.appendChild(box);
    var none = el('p', 'none', 'Nobody found.'); none.hidden = true; root.appendChild(none);
    var rows = function () { tb.textContent = ''; var w = q.value.trim().toLowerCase(), n = 0; st.seen.q = q.value;
      r.people.forEach(function (p) { if (w && String(p.name).toLowerCase().indexOf(w) < 0 && String(p.code).toLowerCase().indexOf(w) < 0) return; n++;
        var tr = el('tr'); tr.style.cursor = 'default'; var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', p.name || '–')); bx.appendChild(el('small', '', p.code)); nm.appendChild(bx); tr.appendChild(nm); tr.appendChild(el('td', '', p.days.length));
        var d = el('td'); d.style.whiteSpace = 'normal'; p.days.forEach(function (x) { var c = el('span', 'st s-active', dmy(x.day).slice(0, 5) + ' · ' + (x.was || '–') + ' → ' + x.to); c.style.cssText = 'margin:2px 6px 2px 0;display:inline-block'; d.appendChild(c); }); tr.appendChild(d); tb.appendChild(tr); });
      none.hidden = n > 0; box.hidden = n === 0; };
    q.oninput = rows; rows();
  }
  function bulk(root, o) {
    o = o || {}; var redraw = o.redraw || approvals;
    if (o.month && (!A.bulk || A.bulk.month !== o.month)) A.bulk = { month: o.month, look: null, cells: null, file: '' };
    var st = A.bulk || (A.bulk = { month: today().slice(0, 7), look: null, cells: null, file: '' });
    if (st.seen) { bulkSeen(root, st, redraw); return; }      // (21-11-2026) what one correction set right
    var card = el('div', 'rb-site'), t = el('div'); t.appendChild(el('small', '', 'How it works')); t.appendChild(el('b', '', '1 Export the month · 2 change A to P, HD or L in Excel · 3 import the file'));
    t.appendChild(el('span', '', 'Only what is in the person\'s favour is taken (absent → P / HD / L, half day → P; an empty day of before attendance began here can be filled too). The punches stay as they came – every changed day is a new entry with the reason. A month the HO HR approved is closed.')); card.appendChild(t); root.appendChild(card);
    var tools = el('div', 'tools'), m = el('input'); m.type = 'month'; m.value = st.month; m.setAttribute('aria-label', 'Month'); m.onchange = function () { st.month = m.value; st.look = null; st.cells = null; if (o.onMonth && m.value) o.onMonth(m.value); redraw(); }; tools.appendChild(m);
    /* (21-11-2026, asked with his picture of the page: "ethun ek employee pn gheta yawa"; the same day, with the page live: "ethun te
     * code distey tith name yeyla hawa ani ethun multiple select krta yawa, 2 peksha jast") SOME EMPLOYEES' MONTH: they are searched by
     * name or code and chosen one after the other – each stands here by his NAME (his code beside it), with × to take him out. The
     * exported file has only them (the same file, the same import). Nobody chosen: everybody, as before. */
    if (!Array.isArray(st.who)) st.who = [];
    var pickBox = el('div', 'bk-who'), chips = el('span', 'bk-chips'), one = el('input'), sug = el('div', 'bk-sug'); sug.hidden = true;
    one.type = 'search'; one.setAttribute('aria-label', 'Choose employees: name or code'); one.autocomplete = 'off';
    var chipsDraw = function () { chips.textContent = ''; st.who.forEach(function (p, i) { var c = el('span', 'bk-chip'); c.appendChild(el('b', '', p.name)); c.appendChild(el('small', '', p.code)); var x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Take out ' + p.name); x.onclick = function () { st.who.splice(i, 1); chipsDraw(); }; c.appendChild(x); chips.appendChild(c); });
      one.placeholder = st.who.length ? 'Add another employee…' : 'Choose employees: name or code (nobody chosen = everybody)'; exp.textContent = expName(); };
    var sugT = 0, sugSeq = 0, sugDraw = function (rows) { sug.textContent = ''; rows.filter(function (p) { return !st.who.some(function (w) { return w.code === p.code; }); }).forEach(function (p) { var b = el('button'); b.type = 'button'; b.appendChild(el('b', '', p.name)); b.appendChild(el('small', '', p.code)); b.onmousedown = function (ev) { ev.preventDefault(); }; b.onclick = function () { st.who.push({ code: p.code, name: p.name }); one.value = ''; sug.hidden = true; chipsDraw(); one.focus(); }; sug.appendChild(b); });
      if (!sug.children.length) sug.appendChild(el('p', 'muted', 'Nobody found.')); sug.hidden = false; };
    one.oninput = function () { clearTimeout(sugT); var q = one.value.trim(), n = ++sugSeq; if (q.length < 2) { sug.hidden = true; return; } sugT = setTimeout(function () { api('empPick', { q: q }).then(function (x) { if (n === sugSeq) sugDraw(x.rows || []); }, function () { /* the list stays away */ }); }, 250); };
    one.onblur = function () { setTimeout(function () { sug.hidden = true; }, 150); }; one.onkeydown = function (ev) { if (ev.key === 'Enter' && !sug.hidden && sug.querySelector('button')) { ev.preventDefault(); sug.querySelector('button').click(); } else if (ev.key === 'Backspace' && !one.value && st.who.length) { st.who.pop(); chipsDraw(); } };
    pickBox.appendChild(chips); pickBox.appendChild(one); pickBox.appendChild(sug); tools.appendChild(pickBox);
    var expName = function () { return st.who.length === 1 ? 'Export his month (Excel)' : st.who.length ? 'Export the month of ' + st.who.length + ' employees (Excel)' : 'Export the month (Excel)'; };
    var exp = btn('sec', expName(), function () {
      exp.disabled = true; Promise.all([api('muster', { month: st.month }), xlsx()]).then(function (x) {
        exp.disabled = false; var r = x[0]; if (!x[1]) { toast('The Excel part could not be loaded – try again.', true); return; }
        var only = '', said = '';
        if (st.who.length) { var codes = st.who.map(function (p) { return String(p.code).toLowerCase(); }), hit = r.rows.filter(function (w) { return codes.indexOf(String(w.code).toLowerCase()) > -1; });
          if (!hit.length) { toast('None of the chosen employees is in the muster of ' + st.month + '.', true); return; }
          if (hit.length < st.who.length) toast((st.who.length - hit.length) + ' of the chosen employees are not in the muster of ' + st.month + ' – the file has the other ' + hit.length + '.', true);
          r = Object.assign({}, r, { rows: hit }); only = hit.length === 1 ? '_' + String(hit[0].code).replace(/[^A-Za-z0-9_-]/g, '') : '_' + hit.length + '_employees'; said = hit.length === 1 ? ' · ' + hit[0].name + ' (' + hit[0].code + ')' : ' · ' + hit.length + ' employees'; }
        var heads = ['Code', 'Name', 'Category'].concat(r.days.map(function (d) { return +String(d).slice(8, 10); })).concat(['Reason (for the days changed in this row)']);
        var rows = [heads].concat(r.rows.map(function (w) { return [w.code, w.name, CATN[w.category] || w.category].concat(w.codes).concat(['']); }));
        var ws = window.XLSX.utils.aoa_to_sheet(rows), wb = window.XLSX.utils.book_new(); ws['!cols'] = [{ wch: 10 }, { wch: 26 }, { wch: 10 }].concat(r.days.map(function () { return { wch: 5 }; })).concat([{ wch: 44 }]); window.XLSX.utils.book_append_sheet(wb, ws, st.month);
        var help = window.XLSX.utils.aoa_to_sheet([['RCL HR – attendance of ' + st.month + ' for correction'], [''], ['Change only the cells of the days: write P (present), HD (half day) or L (leave) where it says A.'], ['An EMPTY day of before attendance began at the site can be filled the same way – then fill it for EVERYBODY: from the earliest day filled, a day without attendance counts as absent for the whole site.'], ['Only a change in the person\'s favour is taken: A → P / HD / L, HD → P. Everything else is refused and told.'], ['Do not change Code. Rows and cells you leave as they are, are simply skipped.'], ['P present · HD half day · A absent · L leave · WO weekly off · H holiday · WOP / HP worked on a day off · MIS IN without OUT']]); help['!cols'] = [{ wch: 110 }]; window.XLSX.utils.book_append_sheet(wb, help, 'How to');
        var a = el('a'); a.href = URL.createObjectURL(new Blob([window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = 'Attendance_' + st.month + only + '_for_correction.xlsx'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); done('Exported', 'Attendance of ' + st.month + said);
      }, function (e) { exp.disabled = false; fail(e); });
    });
    var pick = el('input'); pick.type = 'file'; pick.accept = '.xlsx,.xls,.csv'; pick.hidden = true;
    pick.onchange = function () {
      var f = pick.files && pick.files[0]; if (!f) return; xlsx().then(function (ok) {
        if (!ok) { toast('The Excel part could not be loaded – try again.', true); return; }
        var rd = new FileReader(); rd.onload = function () {
          var cells = []; try {
            var wb = window.XLSX.read(new Uint8Array(rd.result), { type: 'array' }), tbl = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }), h = (tbl[0] || []).map(function (x) { return String(x).trim(); });
            var ci = h.indexOf('Code'), ri = h.map(function (x) { return x.toLowerCase().indexOf('reason') === 0; }).indexOf(true); if (ci < 0) throw new Error('The sheet has no "Code" column – use the exported file.');
            tbl.slice(1).forEach(function (row) { var code = String(row[ci] || '').trim(); if (!code) return; h.forEach(function (col, i) { var dn = +col; if (!(dn >= 1 && dn <= 31) || String(col) !== String(dn)) return; var v = String(row[i] === undefined ? '' : row[i]).trim(); if (v) cells.push({ code: code, day: st.month + '-' + ('0' + dn).slice(-2), to: v, reason: ri > -1 ? String(row[ri] || '').trim() : '' }); }); });
          } catch (e) { toast(e.message || 'This file could not be read.', true); return; }
          if (!cells.length) { toast('The file has no day in it.', true); return; }
          st.cells = cells; st.file = f.name; api('attImport', { month: st.month, rows: cells, dry: true }).then(function (r) { st.look = r; redraw(); }, fail);
        }; rd.readAsArrayBuffer(f);
      }); pick.value = '';
    };
    tools.appendChild(exp); tools.appendChild(btn('pri', 'Import the corrected file…', function () { pick.click(); })); tools.appendChild(pick); root.appendChild(tools); chipsDraw();
    var r = st.look;
    if (r) {
      var sum = el('div', 'rb-site'), tt = el('div'); tt.appendChild(el('small', '', st.file)); tt.appendChild(el('b', '', r.changes.length + (r.changes.length === 1 ? ' day' : ' days') + ' can be set right · ' + r.refused.length + ' refused · ' + r.skipped + ' left as they are')); sum.appendChild(tt);
      if (r.changes.length) { var why = el('input'); why.type = 'text'; why.maxLength = 200; why.placeholder = 'Reason for the whole file *'; why.setAttribute('aria-label', 'Reason for the whole file'); why.style.cssText = 'height:42px;border:1px solid #ECECEE;border-radius:10px;padding:0 12px;min-width:280px;font:inherit';
        var go = btn('st-btn red', 'Set right ' + r.changes.length + (r.changes.length === 1 ? ' day' : ' days'), function () { go.disabled = true; api('attImport', { month: st.month, rows: st.cells, reason: why.value, file_name: st.file }).then(function (x) { st.look = null; st.cells = null; if (x.waits) { done('Sent for approval', x.changes + ' days wait in Approvals'); A.view = 'asks'; A.status = 'pending'; } else done('Set right', x.changed + (x.changed === 1 ? ' day' : ' days') + ' · ' + st.month); redraw(); }, function (e) { go.disabled = false; fail(e); }); });
        sum.appendChild(why); sum.appendChild(go); }
      root.appendChild(sum);
      // days of before attendance began here are filled: what that means for the others is said BEFORE anything is saved
      if (r.begins) { var bg = el('p', 'rb-warn'); bg.setAttribute('role', 'status'); bg.appendChild(el('b', '', r.begins.days + (r.begins.days === 1 ? ' day is' : ' days are') + ' of before attendance began at this site.')); bg.appendChild(document.createTextNode(' Once saved, this site\'s attendance begins on ' + dmy(r.begins.from) + (r.begins.was ? ' (now: ' + dmy(r.begins.was) + ')' : '') + ': from that day a day without attendance is ABSENT for everybody of the site – also for the people who are not in this file. Fill those days for all of them.')); root.appendChild(bg); }
      var box = el('div', 'box'), tb0 = el('table'), th = el('thead'), hr = el('tr'); ['Employee', 'Day', 'It is', 'It becomes', 'Reason / why not'].forEach(function (x) { hr.appendChild(el('th', '', x)); }); th.appendChild(hr); tb0.appendChild(th); var tb = el('tbody'); tb0.appendChild(tb); box.appendChild(tb0);
      r.changes.slice(0, 400).forEach(function (c) { var tr = el('tr'); tr.style.cursor = 'default'; var nm = el('td', 'nm pwho'), bx = el('div'); bx.appendChild(el('b', '', c.name)); bx.appendChild(el('small', '', c.code)); nm.appendChild(bx); tr.appendChild(nm); tr.appendChild(el('td', '', dmy(c.day))); tr.appendChild(el('td', '', c.was)); var to = el('td'); to.appendChild(el('span', 'st s-active', c.to)); tr.appendChild(to); tr.appendChild(el('td', '', c.reason || '–')); tb.appendChild(tr); });
      r.refused.slice(0, 200).forEach(function (c) { var tr = el('tr'); tr.style.cursor = 'default'; tr.appendChild(el('td', '', c.code)); tr.appendChild(el('td', '', dmy(c.day))); tr.appendChild(el('td', '', '')); var to = el('td'); to.appendChild(el('span', 'st s-left', 'Refused: ' + c.to)); tr.appendChild(to); var w = el('td', '', c.why); w.style.whiteSpace = 'normal'; tr.appendChild(w); tb.appendChild(tr); });
      root.appendChild(box); if (r.changes.length > 400) root.appendChild(el('p', 'muted', '+ ' + (r.changes.length - 400) + ' more days'));
    } else {
      api('attImports').then(function (x) {
        if (!x.ready || !x.rows.length) { root.appendChild(el('p', 'none', 'No bulk correction on this site yet.')); return; }
        var hd = el('h3', '', 'Corrections made'); hd.style.margin = '18px 0 8px'; root.appendChild(hd);
        var box = el('div', 'box'), t2 = el('table'), th = el('thead'), hr = el('tr'); ['Month', 'Days set right', 'Refused', 'Reason', 'File', 'By', 'When', ''].forEach(function (h) { hr.appendChild(el('th', '', h)); }); th.appendChild(hr); t2.appendChild(th); var tb = el('tbody'); t2.appendChild(tb); box.appendChild(t2);
        x.rows.forEach(function (i) { var tr = el('tr'), see = function () { st.seen = { id: i.id, data: null }; redraw(); }; tr.onclick = see; tr.title = 'See what it set right'; [i.month, i.changed, i.refused, i.reason, i.file_name || '–', i.by, dmy(String(i.at).slice(0, 10))].forEach(function (v, k) { var td = el('td', '', v); if (k === 3) td.style.whiteSpace = 'normal'; tr.appendChild(td); });
          var go = el('td'), sb = btn('sm', 'See what was set right', function (ev) { ev.stopPropagation(); see(); }); sb.className = 'sec sm'; go.appendChild(sb); tr.appendChild(go); tb.appendChild(tr); }); root.appendChild(box);
      }, function () { /* the list stays away */ });
    }
  }

  /* ───────── THE PAPERS OF A LEAVE REQUEST (asked: "leave form attachment"; from 19-11-2026 every new request has one) – the HR office looks, attaches, removes ───────── */
  function papers(q, after) {
    var sh = sheet('Papers of the leave', (q.code ? q.code + ' · ' : '') + (q.name || '') + ' · ' + dmy(q.from) + (q.to && q.to !== q.from ? ' – ' + dmy(q.to) : '')), list = el('div', 'lf-list'), add = el('div', 'lf-add'), changed = false;
    sh.body.appendChild(list); sh.body.appendChild(add); sh.acts.appendChild(btn('sec', 'Close', function () { sh.close(); if (changed && after) after(); }));
    var kb = function (n) { return n >= 1048576 ? (Math.round(n / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
    function load() {
      api('leaveFiles', { request: q.id }).then(function (r) {
        list.textContent = ''; add.textContent = ''; sh.err('');
        if (!r.files.length) list.appendChild(el('p', 'none', 'No paper is attached. (A request made before 19-11-2026 – from then on every leave is asked with its paper.)'));
        r.files.forEach(function (f) {
          var row = el('div', 'lf-row'), nm = el('div', 'lf-nm'); nm.appendChild(el('b', '', f.name || (f.mime === 'application/pdf' ? 'PDF' : 'Photo'))); nm.appendChild(el('small', 'rb-hint', (f.mime === 'application/pdf' ? 'PDF' : 'Photo') + ' · ' + kb(f.size) + ' · ' + f.added_by + ' · ' + dmy(f.added_at)));
          row.appendChild(el('span', 'lf-ic', f.mime === 'application/pdf' ? 'PDF' : 'IMG')); row.appendChild(nm);
          row.appendChild(btn('sm', 'Open', function () { var w = window.open('', '_blank'); api('leaveFileLink', { file: f.id }).then(function (k) { if (w) w.location = k.url; else window.location = k.url; }, function (e) { if (w) w.close(); fail(e); }); }));
          if (f.canRemove) row.appendChild(btn('sm ghost', 'Remove', function () { if (!window.confirm('Remove this paper from the request? It stays in the record.')) return; api('leaveFileRemove', { file: f.id }).then(function () { changed = true; toast('Removed – kept in the record.'); load(); }, fail); }));
          list.appendChild(row);
        });
        if (r.canAdd && r.files.length < r.max) {
          var inp = el('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp,application/pdf'; inp.setAttribute('aria-label', 'The paper to attach');
          var b = btn('pri', 'Attach', function () {
            var f = inp.files[0]; if (!f) return sh.err('Choose the file first.'); b.disabled = true;
            api('leaveFileUrl', { request: q.id, type: f.type, bytes: f.size }).then(function (u) {
              return fetch(u.url, { method: 'PUT', headers: { 'Content-Type': f.type, 'x-upsert': 'false' }, body: f }).then(function (x) { if (!x.ok) throw new Error('"' + f.name + '" was not kept (' + x.status + ') – try again.'); return api('leaveFileAdd', { request: q.id, path: u.path, name: f.name, bytes: f.size }); }, function () { throw new Error('"' + f.name + '" could not be sent – check the internet and try again.'); });
            }).then(function () { changed = true; toast('Attached.'); load(); }, function (e) { b.disabled = false; sh.err(e.message); });
          });
          add.appendChild(inp); add.appendChild(b); add.appendChild(el('small', 'rb-hint', 'A photo (JPG, PNG, WebP) or a PDF, at most ' + r.maxMb + ' MB · at most ' + r.max + ' papers'));
        } else if (r.canAdd) add.appendChild(el('small', 'rb-hint', 'This request holds ' + r.max + ' papers – no more can be attached.'));
      }, function (e) { list.textContent = ''; list.appendChild(el('p', 'none', e.message)); });
    }
    load();
  }

  window.HRBOOK = {
    papers: papers,
    ledger: ledger,
    // (20-11-2026, asked: "ekach correction aso ki bulk madhun aso ekach thikana hun krta yaw" – his answer: the Muster) the bulk
    // correction of a month is drawn inside the Muster: HRBOOK.bulk(root, { month, redraw, onMonth })
    bulk: function (root, o) { bulk(root, o); },
    pages: [['rulebook', 'Rule Book'], ['approvals', 'Approvals']],
    has: function (page) { return page === 'rulebook' || page === 'approvals'; },
    open: function (page, me) { V.me = me; var root = $('p_book'); if (page === 'approvals') { root.textContent = ''; root.appendChild(el('p', 'none', 'Opening…')); if (!V.data) api('rbList').then(function (r) { V.data = r; approvals(); }, function () { V.data = { roles: [], policies: [] }; approvals(); }); else approvals(); return; } if (window.HRHEAD) window.HRHEAD.set('Rule Book', 'Every policy of attendance, leave, weekly off, comp-off and overtime.', []); if (!V.data) { root.textContent = ''; root.appendChild(el('p', 'none', 'Opening…')); } else draw(); load(); },
    _lines: lines
  };
})();
