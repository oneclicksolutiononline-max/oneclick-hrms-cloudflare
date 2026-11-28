/* HR – A NEW EMPLOYEE SENT FOR VERIFICATION (21-11-2026, step 21; the pictures he approved: 4 to 8). hr.js opens it:
 * HRNEWEMP.open(page, me). "Added by me": my drafts and what I sent – where each stands, and after the approval his code, his sign-in
 * e-mail and his first password. "Waiting for me": the ones whose step is mine – Verify / Approve / Reject. "This site": all of them.
 * The form is four steps: 1 Papers (AI reads a photo and suggests – I check) · 2 Details · 3 Work · 4 Send; "Save draft" at every step.
 * Every text of a person is put in as TEXT, never as HTML. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  var api = function (action, body) { return window.HRAPI('api/hr', Object.assign({ action: action }, body || {})); };
  var V = { tab: 'mine', rows: null, setup: null };
  var dmy = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('-') : ''; };
  var hm = function (iso) { return iso ? new Date(Date.parse(iso) + 19800000).toISOString().slice(11, 16) : ''; };
  var CAT = [['staff', 'Staff'], ['operator', 'Operator'], ['driver', 'Driver'], ['labour', 'Labour']];
  var ST = { draft: ['s', 'Draft'], pending: ['y', 'Waiting'], approved: ['g', 'Approved'], rejected: ['r', 'Rejected'], cancelled: ['s', 'Taken back'] };
  function toast(t, bad) { var e = $('toast'); e.textContent = t; e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, bad ? 9000 : 4000); }
  function fail(e) { toast(e && e.message ? e.message : 'HR did not answer – try again.', true); }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function chip(c, text) { return el('span', 'dz-chip ' + c, text); }
  function head() { if (window.HRHEAD) window.HRHEAD.set('New employees', 'Add an employee with his papers and send him for verification. He is made – with his code and sign-in – when the last step approved.', []); }
  function field(label, node, ai) { var d = el('div', 'tm-f'), l = el('label', '', label); if (ai) l.appendChild(el('span', 'ne-ai', ' AI')); d.appendChild(l); d.appendChild(node); return d; }
  function input(type, id, val) { var i = el('input'); i.type = type; i.id = id; i.value = val || ''; i.className = 'fl-note'; return i; }
  // his first password is the PORTAL's rule for a NEW user (his first name, first letter a capital, "@1234"; a one-time one) – said here for a
  // week after his user was made, to who added him and the HR office. Worked out in the page; HR's server never has it.
  function firstWord(name) { var w = (String(name || '').trim().split(/\s+/)[0] || '').replace(/[^A-Za-z]/g, ''); return w.length >= 2 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() + '@1234' : ''; }
  // ask the Portal for the sign-in of an employee just made (with the letter to him); then tell HR what it answered
  function giveSignin(flowId, made) {
    if (!window.HRPORTAL) return Promise.resolve(null);
    return window.HRPORTAL('api/hrlogin', { site: made.site, mail: true, people: [{ email: made.email || '', mobile: made.mobile || '', name: made.name, known: '' }] }).then(function (r) {
      var x = (r.people || [])[0] || {}, state = x.state === 'made' ? 'made' : x.state === 'has' ? 'has' : 'refused';
      var link = x.id && made.employee_id && x.id !== made.email ? api('signinLinked', { rows: [{ id: made.employee_id, portal: x.id }] }).then(null, function () { /* kept at the next look */ }) : Promise.resolve();
      return link.then(function () { return api('neSignin', { id: flowId, state: state, why: x.why || '', mailed: x.mailed === true, mail_why: x.mail_why || '' }); }).then(function () { return { state: state, mailed: x.mailed === true, why: x.why || x.mail_why || '' }; });
    }, function (e) { return { state: '', why: e && e.message ? e.message : 'the Portal did not answer' }; });
  }
  function saidSignin(code, o) { if (!o) return; toast(o.state === 'made' ? 'Employee ' + code + ': sign-in made' + (o.mailed ? ' and the e-mail sent to him.' : ' – the e-mail was not sent (' + (o.why || 'no e-mail') + '): tell him yourself.') : o.state === 'has' ? 'Employee ' + code + ': he already had a sign-in.' : o.state === 'refused' ? 'Employee ' + code + ' is made; the sign-in was not given: ' + o.why : 'Employee ' + code + ' is made. His sign-in: the HR Admin gives it (New employees → Give sign-in).', o.state === 'refused'); }
  function select(id, opts, val) { var s = el('select'); s.id = id; s.className = 'fl-note'; opts.forEach(function (o) { var x = el('option', '', o[1]); x.value = o[0]; s.appendChild(x); }); s.value = val || ''; return s; }

  function draw() {
    var root = $('p_newemp'); root.textContent = ''; head();
    if (!V.setup) { root.appendChild(el('p', 'muted', 'Reading…')); api('neSetup', {}).then(function (r) { V.setup = r; draw(); }, function (e) { root.textContent = ''; root.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer.')); }); return; }
    var tabs = el('div', 'rb-tabs'); [['mine', 'Added by me'], ['wait', 'Waiting for me'], ['all', 'This site']].forEach(function (x) { var b = btn(V.tab === x[0] ? 'on' : '', x[1], function () { V.tab = x[0]; V.rows = null; draw(); }); b.id = 'ne_tab_' + x[0]; tabs.appendChild(b); }); root.appendChild(tabs);
    if (V.setup.may) { var bar = el('div', 'fl-bar'), nb = btn('pri', 'Add employee', function () { form(null); }); nb.id = 'ne_new'; bar.appendChild(nb); bar.appendChild(el('span', 'muted', 'Goes to: ' + V.setup.goes_to.map(function (c) { return (c.stage === 'verify' ? 'Verify – ' : 'Approve – ') + c.name; }).join(' → '))); root.appendChild(bar); }
    var box = el('div'); box.id = 'ne_list'; root.appendChild(box);
    if (!V.rows) { box.appendChild(el('p', 'muted', 'Reading…'));
      var p = V.tab === 'wait' ? api('flowList', { tab: 'waiting' }).then(function (r) { return (r.rows || []).filter(function (f) { return f.kind === 'new_employee'; }).map(function (f) { return { id: f.id, name: f.name, status: f.status, waits: f.waits, asked_by: f.asked_by, sent_at: f.asked_at, step: f.step, of: f.of, can: f.can, note: '' }; }); }) : api('neList', { tab: V.tab }).then(function (r) { return r.rows; });
      p.then(function (rows) { V.rows = rows; draw(); }, function (e) { box.textContent = ''; box.appendChild(el('p', 'none', e && e.message ? e.message : 'HR did not answer.')); }); return; }
    if (!V.rows.length) { box.appendChild(el('p', 'none', V.tab === 'wait' ? 'Nothing waits for you.' : V.tab === 'mine' ? 'You have not added anybody here yet.' : 'Nothing here yet.')); return; }
    var grid = el('div', 'ne-grid');
    V.rows.forEach(function (d) { var c = el('div', 'ne-card'), top = el('div', 'ne-top'), st = ST[d.status] || ['s', d.status];
      var t = el('div'); t.appendChild(el('b', '', d.name || 'Draft')); t.appendChild(el('div', 'muted', d.status === 'draft' ? 'Draft · saved ' + dmy(d.updated_at) + ' ' + hm(d.updated_at) : d.status === 'pending' ? 'Sent ' + dmy(d.sent_at) + ' · waits for ' + String(d.waits).replace(/^(\w+): /, '') + ' (' + String(d.waits).split(':')[0].toLowerCase() + ')' : d.status === 'rejected' ? 'Rejected: "' + d.note + '"' : d.status === 'approved' ? 'Approved ' + dmy(d.decided_at) : 'Taken back'));
      if (V.tab !== 'mine') t.appendChild(el('div', 'muted', 'Added by ' + d.asked_by));
      top.appendChild(t); top.appendChild(chip(st[0], st[1])); c.appendChild(top);
      if (d.result) { var r = el('div', 'ne-res'); r.appendChild(el('small', '', 'Employee code')); r.appendChild(el('b', '', d.result.code));
        if (d.result.signin_email) { r.appendChild(el('small', '', 'Sign-in')); r.appendChild(el('b', '', d.result.signin_email)); }
        var fw = d.result.signin === 'made' && d.result.signin_at && Date.now() - Date.parse(d.result.signin_at) < 7 * 86400000 ? firstWord(d.result.name || d.name) : ''; if (fw) { r.appendChild(el('small', '', 'First password (once – he sets his own at his first sign-in)')); r.appendChild(el('b', 'ne-pass', fw)); }
        r.appendChild(el('small', '', d.result.signin === 'made' ? (d.result.mailed ? 'E-mail with his sign-in sent to him.' : 'His sign-in is made. The e-mail was not sent – tell him yourself.') : d.result.signin === 'has' ? 'He already had a sign-in – he uses that one.' : d.result.signin === 'refused' ? 'Sign-in not given – the Super Admin gives it (Portal).' : 'Sign-in: the HR Admin gives it from his page (Employees → him → Sign-in).')); c.appendChild(r); }
      var acts = el('div', 'acts');
      if (d.status === 'draft' || d.status === 'rejected') { if (d.mine !== false && V.tab === 'mine') acts.appendChild(btn('pri', d.status === 'rejected' ? 'Put right and send again' : 'Go on', function () { api('neOpen', { id: d.id }).then(function (r) { form(r.draft); }, fail); })); }
      else acts.appendChild(btn('sec', 'Open', function () { view(d.id); }));
      if (d.result && d.result.may_signin && window.HRADMIN && window.HRADMIN()) { var gs = btn('pri', 'Give sign-in', function () { gs.disabled = true; api('neOpen', { id: d.id }).then(function (o) { var f = o.draft.body.form || {}; return giveSignin(d.id, { employee_id: d.result.employee_id, site: d.site, name: f.name, email: f.email, mobile: f.mobile }); }).then(function (o) { saidSignin(d.result.code, o); V.rows = null; draw(); }, fail); }); acts.appendChild(gs); }
      c.appendChild(acts); grid.appendChild(c); });
    box.appendChild(grid);
  }
  function sheetOf(title, sub) {
    var d = el('div', 'dlg'), s = el('div', 'sheet fl-sheet'), close = function () { document.removeEventListener('keydown', key); d.remove(); }, key = function (e) { if (e.key === 'Escape') close(); };
    s.appendChild(el('h2', '', title)); if (sub) s.appendChild(el('p', 'sub', sub)); var body = el('div'); s.appendChild(body);
    var er = el('p', 'err'); er.hidden = true; s.appendChild(er); var acts = el('div', 'acts'); s.appendChild(acts);
    d.appendChild(s); document.body.appendChild(d); document.addEventListener('keydown', key);
    return { body: body, acts: acts, close: close, err: function (e) { er.textContent = e ? (e.message || String(e)) : ''; er.hidden = !e; } };
  }

  /* ───── the form: 1 Papers · 2 Details · 3 Work · 4 Send ───── */
  function form(draft) {
    var S = V.setup, b = (draft && draft.body) || {}, F = Object.assign({ name: '', category: '', gender: '', dob: '', mobile: '', email: '', joined_on: '', department_id: '', designation_id: '', whatsapp: '', address: '', salary: '' }, b.form || {}), W = Object.assign({ places_mode: 'all', place_ids: [], reporting: [] }, b.work || {}), D = (b.docs || []).slice(), REP = (draft && draft.reporting) || [], AI = {}, id = draft ? draft.id : null, step = 1;
    var sh = sheetOf('Add employee', 'Site ' + S.site + ' · ' + (draft && draft.status === 'rejected' ? 'rejected: "' + draft.note + '" – put it right and send it again' : 'four steps – a draft can be saved at every step'));
    var body = function () { return { id: id, form: F, work: Object.assign({}, W, { reporting: REP.map(function (p) { return p.id; }) }), docs: D }; };
    var save = function () { return api('neDraft', id ? body() : { form: F }).then(function (r) { if (!id) { id = r.draft.id; return api('neDraft', body()); } return r; }); };
    var ensure = function () { return id ? Promise.resolve() : api('neDraft', { form: F }).then(function (r) { id = r.draft.id; }); };
    var paint = function () {
      sh.err(null); sh.body.textContent = ''; sh.acts.textContent = '';
      var steps = el('div', 'ne-steps'); ['1 Papers', '2 Details', '3 Work', '4 Send'].forEach(function (t, i) { var x = btn(step === i + 1 ? 'on' : i + 1 < step ? 'ok' : '', t, function () { step = i + 1; paint(); }); steps.appendChild(x); }); sh.body.appendChild(steps);
      var box = el('div', 'fl-box'); box.id = 'ne_step' + step; sh.body.appendChild(box);
      if (step === 1) {
        box.appendChild(el('p', 'muted', S.ai ? 'Attach the photos of his papers. AI reads each photo and fills the form – check it on the next step.' : 'Attach his papers. (AI is not switched on for you: fill the form by hand.)'));
        var list = el('div'); D.forEach(function (d, i) { var row = el('div', 'fl-step'); row.appendChild(chip('g', (S.kinds.filter(function (k) { return k.key === d.kind; })[0] || { name: d.kind }).name)); row.appendChild(el('span', '', [d.number, d.expires_on ? 'till ' + dmy(d.expires_on) : ''].filter(Boolean).join(' · ') || 'attached')); row.appendChild(btn('fl-x', '×', function () { D.splice(i, 1); paint(); })); list.appendChild(row); }); if (!D.length) list.appendChild(el('p', 'muted', 'No paper attached yet.')); box.appendChild(list);
        var kind = select('ne_kind', [['', 'AI finds what paper it is']].concat(S.kinds.map(function (k) { return [k.key, k.name]; })), ''), file = el('input'); file.type = 'file'; file.id = 'ne_file'; file.accept = 'image/jpeg,image/png,image/webp,application/pdf'; file.multiple = true;
        var bar = el('div', 'fl-bar'); bar.appendChild(kind); bar.appendChild(file); box.appendChild(bar); var said = el('div', 'muted'); said.id = 'ne_said'; box.appendChild(said);
        file.onchange = function () { var files = Array.prototype.slice.call(file.files || []).slice(0, 10); if (!files.length) return; file.disabled = true; var i = 0;
          var next = function () { if (i >= files.length) { file.disabled = false; paint(); return; } var f = files[i++]; said.textContent = 'Keeping "' + f.name + '" (' + i + ' of ' + files.length + ')…';
            ensure().then(function () { return api('neDocUrl', { id: id, type: f.type, bytes: f.size }); }).then(function (u) { return fetch(u.url, { method: 'PUT', headers: { 'Content-Type': f.type, 'x-upsert': 'false' }, body: f }).then(function (x) { if (!x.ok) throw new Error('"' + f.name + '" was not kept (' + x.status + ') – try again.'); return u.path; }); })
              .then(function (path) { var doc = { kind: kind.value || 'other', path: path, number: '', issued_on: '', expires_on: '', bytes: f.size, title: '' };
                if (!S.ai || f.type === 'application/pdf') { D.push(doc); return; }
                said.textContent = 'AI reads "' + f.name + '"…';
                return api('neDocRead', { id: id, path: path, kind: kind.value }).then(function (r) { doc.kind = kind.value || r.kind || 'other'; doc.number = r.read.number || ''; doc.issued_on = r.read.issued_on || ''; doc.expires_on = r.read.expires_on || ''; D.push(doc);
                  [['name', r.read.name], ['dob', r.read.date_of_birth], ['gender', r.read.gender], ['address', r.read.address]].forEach(function (p) { if (p[1] && !F[p[0]]) { F[p[0]] = p[1]; AI[p[0]] = r.kind_name || 'AI'; } else if (p[0] === 'name' && p[1] && F.name && p[1].toLowerCase().replace(/\s+/g, ' ') !== F.name.toLowerCase().replace(/\s+/g, ' ')) AI.nameNote = 'The name on ' + (r.kind_name || 'a paper') + ' ("' + p[1] + '") is not the same as "' + F.name + '" – please check.'; });
                }, function (e) { D.push(doc); toast('AI could not read "' + f.name + '": ' + e.message + ' – fill it by hand.', true); }); })
              .then(next, function (e) { file.disabled = false; sh.err(e); }); };
          next(); };
      } else if (step === 2) {
        var g = el('div', 'tm-form'), put = function (k, label, node) { node.oninput = node.onchange = function () { F[k] = node.value; }; g.appendChild(field(label, node, AI[k])); };
        put('name', 'Full name *', input('text', 'ne_name', F.name)); put('category', 'Category *', select('ne_cat', [['', 'Choose…']].concat(CAT), F.category)); put('gender', 'Gender', select('ne_gender', [['', '–'], ['male', 'Male'], ['female', 'Female'], ['other', 'Other']], F.gender));
        put('dob', 'Date of birth *', input('date', 'ne_dob', F.dob)); put('mobile', 'Mobile number', input('tel', 'ne_mobile', F.mobile)); put('joined_on', 'Joining date', input('date', 'ne_join', F.joined_on));
        put('designation_id', 'Designation', select('ne_des', [['', '–']].concat(S.designations.map(function (x) { return [x.id, x.name]; })), F.designation_id)); put('department_id', 'Department', select('ne_dep', [['', '–']].concat(S.departments.map(function (x) { return [x.id, x.name]; })), F.department_id)); put('address', 'Address', input('text', 'ne_addr', F.address));
        var sal = input('text', 'ne_salary', F.salary || ''); sal.inputMode = 'numeric'; sal.placeholder = 'e.g. 25000'; put('salary', 'Monthly salary (₹) – proposed', sal);
        box.appendChild(g); box.appendChild(el('p', 'muted', 'Monthly salary: a proposal only. After the employee is approved it waits for the HO HR / Super Admin, as every salary does. Leave it empty when it is not decided.')); if (AI.nameNote) box.appendChild(el('p', 'ne-warn', AI.nameNote)); if (Object.keys(AI).length) box.appendChild(el('p', 'muted', 'Fields marked AI were read from his papers – a suggestion only: look at the paper and check.'));
      } else if (step === 3) {
        box.appendChild(field('Site', el('b', '', S.site)));
        var pm = select('ne_places', [['all', 'All places of ' + S.site], ['selected', 'Selected places']], W.places_mode), pl = el('div', 'tm-places'); pl.hidden = W.places_mode !== 'selected';
        S.places.forEach(function (x) { var lb = el('label', 'sw'), cb = el('input'); cb.type = 'checkbox'; cb.checked = W.place_ids.indexOf(x.id) > -1; cb.onchange = function () { W.place_ids = W.place_ids.filter(function (v) { return v !== x.id; }).concat(cb.checked ? [x.id] : []); }; lb.appendChild(cb); lb.appendChild(el('span', '', x.name)); pl.appendChild(lb); });
        pm.onchange = function () { W.places_mode = pm.value; pl.hidden = pm.value !== 'selected'; }; box.appendChild(field('Where may he punch?', pm)); box.appendChild(pl);
        var rb = el('div', 'tm-f'); rb.appendChild(el('label', '', 'Reporting persons – one or many (the first is the main one)')); var rt = el('div', 'fl-tags'); rb.appendChild(rt);
        var redraw = function () { rt.textContent = ''; REP.forEach(function (y, i) { var t = el('span', 'fl-tag', (i + 1) + '. ' + y.name); t.appendChild(btn('fl-x', '×', function () { REP.splice(i, 1); redraw(); })); rt.appendChild(t); }); if (!REP.length) rt.appendChild(el('span', 'muted', 'Nobody')); }; redraw();
        var inp = input('search', 'ne_rep', ''); inp.placeholder = 'Search a person (any site)…'; var res = el('div', 'fl-found'), tm = null;
        inp.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { var v = inp.value.trim(); if (v.length < 2) { res.textContent = ''; return; } api('apprPick', { q: v, any: 1 }).then(function (r) { res.textContent = ''; (r.people || []).filter(function (p) { return !REP.some(function (y) { return y.id === p.id; }); }).slice(0, 10).forEach(function (p) { res.appendChild(btn('sec fl-p', p.name + ' · ' + p.site, function () { if (REP.length < 5) REP.push(p); inp.value = ''; res.textContent = ''; redraw(); })); }); }, fail); }, 250); };
        rb.appendChild(inp); rb.appendChild(res); box.appendChild(rb);
      } else {
        var g4 = el('div', 'tm-form'), em = input('email', 'ne_email', F.email), wa = input('tel', 'ne_wa', F.whatsapp); em.oninput = function () { F.email = em.value.trim(); }; wa.oninput = function () { F.whatsapp = wa.value.trim(); };
        g4.appendChild(field('E-mail (his sign-in)', em)); g4.appendChild(field('WhatsApp number', wa)); box.appendChild(g4);
        var go = el('div', 'fl-box'); go.appendChild(el('b', '', 'Goes to')); S.goes_to.forEach(function (c, i) { var r = el('div', 'fl-step'); r.appendChild(chip(c.stage === 'verify' ? 'y' : 'g', 'Step ' + (i + 1))); r.appendChild(el('span', '', (c.stage === 'verify' ? 'Verifies – ' : 'Approves – ') + c.name)); go.appendChild(r); }); sh.body.appendChild(go);
        sh.body.appendChild(el('p', 'muted', 'After the last approval: his employee code is made, his sign-in is made (by the HR Admin / Super Admin), and the e-mail with his sign-in goes to him.'));
      }
      sh.acts.appendChild(btn('sec', 'Close', sh.close));
      var sd = btn('sec', 'Save draft', function () { save().then(function () { toast('Draft saved.'); V.rows = null; draw(); }, sh.err); }); sd.id = 'ne_save'; sh.acts.appendChild(sd);
      if (step < 4) { var nx = btn('pri', 'Next', function () { step++; paint(); }); nx.id = 'ne_next'; sh.acts.appendChild(nx); }
      else { var snd = btn('pri', 'Send for verification', function () { snd.disabled = true; save().then(function () { return api('neSend', { id: id }); }).then(function (r) { sh.close(); toast('Sent – it waits for ' + String(r.draft.waits).replace(/^\w+: /, '') + '.'); V.tab = 'mine'; V.rows = null; draw(); }, function (e) { snd.disabled = false; sh.err(e); }); }); snd.id = 'ne_send'; sh.acts.appendChild(snd); }
    };
    paint();
  }

  /* ───── one that was sent: its form, its papers, its steps – and the decision of the person it waits for ───── */
  function view(id) {
    api('neOpen', { id: id }).then(function (r) {
      var d = r.draft, b = d.body || {}, f = b.form || {}, S = V.setup, nameOf = function (list, v) { var x = (list || []).filter(function (y) { return y.id === v; })[0]; return x ? x.name : ''; };
      var sh = sheetOf(f.name || 'New employee', 'Added by ' + d.asked_by + ' · ' + (ST[d.status] || ['', d.status])[1] + (d.waits ? ' · ' + d.waits : ''));
      var box = el('div', 'fl-box ne-view'); [['Category', (CAT.filter(function (c) { return c[0] === f.category; })[0] || ['', ''])[1]], ['Date of birth', dmy(f.dob)], ['Mobile', f.mobile], ['E-mail', f.email], ['WhatsApp', f.whatsapp], ['Joining date', dmy(f.joined_on)], ['Designation', nameOf(S.designations, f.designation_id)], ['Department', nameOf(S.departments, f.department_id)], ['Address', f.address], ['Monthly salary (proposed)', f.salary ? '₹ ' + f.salary : ''],
        ['Work places', (b.work || {}).places_mode === 'selected' ? ((b.work || {}).place_ids || []).map(function (p) { return nameOf(S.places, p); }).filter(Boolean).join(', ') : 'All places of ' + d.site], ['Reporting persons', (d.reporting || []).map(function (p) { return p.name; }).join(', ')]].forEach(function (x) { if (!x[1]) return; var row = el('div'); row.appendChild(el('small', '', x[0])); row.appendChild(el('b', '', x[1])); box.appendChild(row); }); sh.body.appendChild(box);
      var docs = el('div', 'fl-box'); docs.appendChild(el('b', '', 'Papers (' + (b.docs || []).length + ')')); var dl = el('div', 'fl-tags'); (b.docs || []).forEach(function (x) { var a = el('a', 'fl-tag', x.name + (x.number ? ' · ' + x.number : '')); if (x.url) { a.href = x.url; a.target = '_blank'; a.rel = 'noopener'; } dl.appendChild(a); }); if (!(b.docs || []).length) dl.appendChild(el('span', 'muted', 'No paper attached.')); docs.appendChild(dl); sh.body.appendChild(docs);
      if ((d.steps || []).length) { var st = el('div', 'fl-box'); st.appendChild(el('b', '', 'Step by step')); d.steps.forEach(function (t) { var row = el('div', 'fl-step'); row.appendChild(chip(t.ok ? 'g' : 'r', t.stage === 'verify' ? 'Verify' : t.stage === 'sent' ? 'Sent' : 'Approve')); row.appendChild(el('span', '', t.name + ' · ' + dmy(t.at) + ' ' + hm(t.at) + (t.note ? ' · ' + t.note : ''))); st.appendChild(row); }); sh.body.appendChild(st); }
      sh.acts.appendChild(btn('sec', 'Close', sh.close));
      if (d.can) {
        var note = input('text', 'ne_note', ''); note.placeholder = 'Reason (compulsory for a reject)'; sh.body.appendChild(note);
        var decide = function (ok) { return function () { api('flowDecide', { id: d.id, ok: ok, note: note.value }).then(function (x) {
          if (!x.made) { sh.close(); toast(x.flow.status === 'rejected' ? 'Rejected – it went back to who added him.' : 'Done – now it waits for: ' + String(x.flow.waits).replace(/^\w+: /, '')); V.rows = null; draw(); return; }
          // the last step: he is made. His sign-in is the Portal's – asked now when this sign-in may (HR Admin of the site / Super Admin)
          sh.close(); toast('Approved – employee ' + x.made.code + ' is made.'); V.rows = null; draw();
          if (window.HRADMIN && window.HRADMIN()) giveSignin(d.id, x.made).then(function (o) { saidSignin(x.made.code, o); V.rows = null; draw(); });
        }, sh.err); }; };
        var no = btn('danger', 'Reject', decide(false)); no.id = 'ne_no'; sh.acts.appendChild(no); var yes = btn('pri', /^Verify/.test(d.waits) ? 'Verify' : 'Approve', decide(true)); yes.id = 'ne_yes'; sh.acts.appendChild(yes);
      } else if (d.mine && d.status === 'pending') sh.acts.appendChild(btn('danger', 'Take back', function () { api('neCancel', { id: d.id }).then(function () { sh.close(); toast('Taken back.'); V.rows = null; draw(); }, sh.err); }));
    }, fail);
  }

  window.HRNEWEMP = {
    pages: [['newemp', 'New employees']],
    has: function (page) { return page === 'newemp'; },
    open: function () { V.rows = null; V.setup = null; draw(); }
  };
})();
