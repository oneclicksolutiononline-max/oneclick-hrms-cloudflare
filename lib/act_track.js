/* LOCATION TRACKING (20-11-2026, step 20). Asked: "saglet main location tracking pratek employee ch karaych aahe ek tab banaw location
 * treacking che ani tyat bydefault saglenche on asel off pn krta yeil date wise pn ase location data 1 month sathi asel 1 month nantr
 * auto delet hoil backup gheta yenaar nahi"; the pictures he saw (Live · A person's day · Settings · the phone); his answer: "duety in
 * zzal ki out prynt track aasel tya nantr nahi".
 *   The phone ("My HR", the app) sends where he is every 5 minutes – ONLY between his IN and his OUT (trackSend). The server keeps
 *   a point only when it falls inside one of his duty times (an IN and its OUT, or an IN still open) and tracking is not OFF for him
 *   that day; everything else is thrown away, never kept.
 *   ON for everybody by itself; the HO HR / Super Admin (and a site's HR with "Site HR access") switch it OFF for a person – from a
 *   day on, or only for some dates (hr_track_off; switched on again = the row is ended, never deleted).
 *   Kept 30 days (the step's nightly timer deletes older points); never in the HR backup / export; never shown older than 30 days.
 *   The HR office sees: Live (who is on duty, his last place, at a work place / outside / moving / no signal), a person's day (his route,
 *   where he stayed and how long, the distance, the gaps) and Settings. Reading only – nothing here changes attendance or pay. */
'use strict';
const { fail } = require('./http');
const { db, enc } = require('./db');
const { audit } = require('./audit');
const R = require('./rules');
const G = require('./geo');
const ATT = require('./act_attend');
const power = require('./powers');
const me = s => ATT.me(s);      // the employee his sign-in is ("My HR")

const EVERY_MIN = 5, KEEP_DAYS = 30, NO_SIGNAL_MIN = 30, GAP_MIN = 15, MOVING_MS = 1.5;
const NOT_READY20 = 'Location tracking is not set up yet: the Super Admin runs sql/hr_step20_tracking.sql once in the rcl-hr Supabase → SQL Editor.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const day = ms => R.today(ms);
const dayStart = d => Date.parse(d + 'T00:00:00+05:30');
const hm = ms => new Date(ms + 19800000).toISOString().slice(11, 16);
const office = s => { if (s.role === 'self') throw fail(403, 'This is for the HR office only.', 'role'); };
const ready = e => { if (e && e.code === 'notinstalled') throw fail(400, NOT_READY20, 'notready'); throw e; };
const soft = p => p.catch(e => { if (e && e.code === 'notinstalled') return null; throw e; });
const dmy = d => String(d || '').split('-').reverse().join('-');

// his tracking switched off on a day? (open rows of the person: from_day ≤ day ≤ to_day, or no to_day)
const offOn = (rows, d) => (rows || []).some(r => !r.ended_at && r.from_day <= d && (!r.to_day || r.to_day >= d));
async function offRows(filter) { return (await soft(db('GET', 'hr_track_off?select=id,employee_id,from_day,to_day,reason,set_by,set_at,ended_at&ended_at=is.null&' + filter))) || []; }
// his duty times from his punches: [{ from, to }] – an IN until its OUT (or until now while it is open)
function duties(punches, now) {
  const out = []; let open = null;
  (punches || []).slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).forEach(p => {
    const t = Date.parse(p.at); if (p.kind === 'in') { if (open === null) open = t; } else if (open !== null) { out.push({ from: open, to: t }); open = null; }
  });
  if (open !== null) out.push({ from: open, to: now, open: true });
  return out;
}
const punchesOf = (empIds, fromMs) => db('GET', 'hr_punches?select=employee_id,kind,at&employee_id=in.(' + empIds.join(',') + ')&at=gte.' + enc(new Date(fromMs).toISOString()) + '&order=at&limit=5000');

const ACT = {
  /* ───── the employee's phone ───── */
  // is his location to be shared now? (the app asks after IN, on Home, and on its own every few minutes)
  async myTrack(s) {
    const emp = await me(s), now = Date.now(), today = day(now);
    const off = await soft(db('GET', 'hr_track_off?select=id,from_day,to_day,ended_at&ended_at=is.null&employee_id=eq.' + emp.id));
    if (off === null) return { ready: false, on: false, every_min: EVERY_MIN, keep_days: KEEP_DAYS };
    const d = duties(await punchesOf([emp.id], now - 36 * 3600000), now), duty = d.some(x => x.open), offToday = offOn(off, today);
    return { ready: true, on: duty && !offToday, duty: duty, off_today: offToday, every_min: EVERY_MIN, keep_days: KEEP_DAYS };
  },
  // the points of his phone: { points: [{ seq, t, lat, lng, acc, speed, mock }] } – at most 500 a call; kept once (seq)
  async trackSend(s, x) {
    const emp = await me(s), now = Date.now(), list = (Array.isArray(x && x.points) ? x.points : []).slice(0, 500);
    if (!list.length) return { kept: 0, dropped: 0 };
    const pts = list.map(p => ({ seq: Math.round(Number(p && p.seq)), t: Date.parse(p && p.t), lat: G.num(p && p.lat), lng: G.num(p && p.lng), acc: G.num(p && p.acc), speed: G.num(p && p.speed), mock: !!(p && p.mock) }))
      .filter(p => Number.isFinite(p.seq) && p.seq > 0 && Number.isFinite(p.t) && G.okLat(p.lat) && G.okLng(p.lng) && p.t <= now + 120000 && p.t >= now - 3 * 86400000);
    const off = await soft(db('GET', 'hr_track_off?select=id,from_day,to_day,ended_at&ended_at=is.null&employee_id=eq.' + emp.id));
    if (off === null) return { kept: 0, dropped: list.length, ready: false };
    if (!pts.length) return { kept: 0, dropped: list.length };
    const d = duties(await punchesOf([emp.id], Math.min(...pts.map(p => p.t)) - 36 * 3600000), now);
    // only inside a duty time (IN → OUT), not on a day it is OFF for him
    const keep = pts.filter(p => d.some(w => p.t >= w.from - 60000 && p.t <= w.to + 60000) && !offOn(off, day(p.t)));
    if (keep.length) {
      try {
        await db('POST', 'hr_track_points?on_conflict=employee_id,seq', keep.map(p => ({ site: emp.site, employee_id: emp.id, at: new Date(p.t).toISOString(), lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6,
          acc: Number.isFinite(p.acc) && p.acc >= 0 ? Math.round(p.acc * 10) / 10 : null, speed: Number.isFinite(p.speed) && p.speed >= 0 ? Math.round(p.speed * 100) / 100 : null, mock: p.mock, seq: p.seq })), 'resolution=ignore-duplicates,return=minimal');
      } catch (e) { if (e && e.code === 'notinstalled') return { kept: 0, dropped: list.length, ready: false }; throw e; }
    }
    const today = day(now);
    return { kept: keep.length, dropped: list.length - keep.length, on: d.some(w => w.open) && !offOn(off, today), every_min: EVERY_MIN };
  },

  /* ───── the HR office ───── */
  // LIVE: who is on duty now on this site, his last place, at a work place / outside / moving / no signal; who has it off today
  async trackLive(s) {
    office(s); await power.need(s, 'track_see');
    const now = Date.now(), today = day(now);
    const off = await soft(db('GET', 'hr_track_off?select=employee_id,from_day,to_day,ended_at&ended_at=is.null&site=eq.' + enc(s.site)));
    if (off === null) throw fail(400, NOT_READY20, 'notready');
    const [emps, places] = await Promise.all([db('GET', 'hr_employees?select=id,code,name,category&site=eq.' + enc(s.site) + '&status=neq.left&order=name&limit=5000'), sitePlaces(s.site, today)]);
    const ids = (emps || []).map(e => e.id), offBy = {}; (off || []).forEach(r => { (offBy[r.employee_id] = offBy[r.employee_id] || []).push(r); });
    const punches = []; for (let i = 0; i < ids.length; i += 150) punches.push(...((await punchesOf(ids.slice(i, i + 150), now - 36 * 3600000)) || []));
    const byEmp = {}; punches.forEach(p => { (byEmp[p.employee_id] = byEmp[p.employee_id] || []).push(p); });
    const onDuty = (emps || []).map(e => ({ e: e, d: duties(byEmp[e.id], now).find(w => w.open) })).filter(x => x.d);
    const last = {};
    if (onDuty.length) {
      const pts = (await db('GET', 'hr_track_points?select=employee_id,at,lat,lng,acc,speed&site=eq.' + enc(s.site) + '&at=gte.' + enc(new Date(Math.min(...onDuty.map(x => x.d.from)) - 60000).toISOString()) + '&order=at.desc&limit=20000').catch(ready)) || [];
      pts.forEach(p => { if (!last[p.employee_id]) last[p.employee_id] = p; });
    }
    const people = onDuty.map(({ e, d }) => {
      const p = last[e.id], offToday = offOn(offBy[e.id], today);
      let state = 'nosignal', place = '';
      if (offToday) state = 'off';
      else if (p && now - Date.parse(p.at) <= NO_SIGNAL_MIN * 60000) {
        const n = places.length ? G.nearest(places, p.lat, p.lng) : null;
        if (n && n.inside) { state = 'place'; place = n.place.name; } else state = p.speed !== null && p.speed > MOVING_MS ? 'moving' : 'outside';
        if (state === 'moving' && n && !n.inside) place = n.place.name ? n.distance + ' m from ' + n.place.name : '';
        if (state === 'outside' && n) place = n.distance + ' m from ' + n.place.name;
      }
      return { id: e.id, code: e.code, name: e.name, category: e.category, in: hm(d.from), state: state, place: place, last: p ? { at: hm(Date.parse(p.at)), lat: p.lat, lng: p.lng, acc: p.acc } : null };
    });
    const offToday = (emps || []).filter(e => offOn(offBy[e.id], today)).length;
    const n = k => people.filter(p => p.state === k).length;
    return { now: hm(now), every_min: EVERY_MIN, no_signal_min: NO_SIGNAL_MIN, count: { duty: people.length, tracked: n('place') + n('moving') + n('outside'), outside: n('outside') + n('moving'), nosignal: n('nosignal'), off: offToday },
      people: people, places: places.map(forMap) };
  },
  // A PERSON'S DAY: his route of one day (the last 30 days), where he stayed and how long, the distance, the gaps
  async trackDay(s, x) {
    office(s); await power.need(s, 'track_see');
    const id = String(x && x.id || '').toLowerCase(); if (!UUID.test(id)) throw fail(400, 'Choose the employee.', 'id');
    const d = R.date(x && x.day) || day(Date.now()), now = Date.now(), first = day(now - (KEEP_DAYS - 1) * 86400000);
    if (d > day(now)) throw fail(400, 'Day: a day that is still to come has no route.', 'day'); if (d < first) throw fail(400, 'Day: only the last ' + KEEP_DAYS + ' days are kept (' + dmy(first) + ' → today).', 'old');
    const e = ((await db('GET', 'hr_employees?select=id,code,name,category,site&id=eq.' + id + '&site=eq.' + enc(s.site))) || [])[0]; if (!e) throw fail(404, 'This employee was not found on this site.', 'notfound');
    const from = dayStart(d), to = from + 86400000;
    const pts = ((await db('GET', 'hr_track_points?select=at,lat,lng,acc,speed,mock&employee_id=eq.' + e.id + '&at=gte.' + enc(new Date(from).toISOString()) + '&at=lt.' + enc(new Date(to).toISOString()) + '&order=at&limit=5000').catch(ready)) || [])
      .map(p => ({ t: Date.parse(p.at), lat: p.lat, lng: p.lng, acc: p.acc, speed: p.speed, mock: p.mock }));
    const punches = ((await db('GET', 'hr_punches?select=kind,at&employee_id=eq.' + e.id + '&at=gte.' + enc(new Date(from - 12 * 3600000).toISOString()) + '&at=lt.' + enc(new Date(to + 12 * 3600000).toISOString()) + '&order=at')) || []);
    const dutyTimes = duties(punches, Math.min(now, to + 12 * 3600000)).filter(w => w.to >= from && w.from < to);
    const places = await sitePlaces(e.site, d);
    const off = await offRows('employee_id=eq.' + e.id);
    const r = route(pts, places);
    await audit(s.site, s.email, 'Location route looked at', e.code + ' ' + d, null);
    return { employee: { id: e.id, code: e.code, name: e.name, category: e.category }, day: d, first_day: first, off: offOn(off, d),
      duty: dutyTimes.map(w => ({ in: hm(w.from), out: w.open ? '' : hm(w.to) })), points: pts.map(p => ({ at: hm(p.t), lat: p.lat, lng: p.lng, acc: p.acc })),
      parts: r.parts, sum: r.sum, places: places.map(forMap) };
  },
  // SETTINGS: everybody of the site – on / off, his dates off
  async trackSettings(s) {
    office(s); await power.need(s, 'track_see');
    const off = await soft(db('GET', 'hr_track_off?select=id,employee_id,from_day,to_day,reason,set_by,set_at,ended_at&ended_at=is.null&site=eq.' + enc(s.site) + '&order=from_day'));
    if (off === null) throw fail(400, NOT_READY20, 'notready');
    const today = day(Date.now()), emps = (await db('GET', 'hr_employees?select=id,code,name,category,status&site=eq.' + enc(s.site) + '&status=neq.left&order=name&limit=5000')) || [];
    const by = {}; off.filter(r => !r.to_day || r.to_day >= today).forEach(r => { (by[r.employee_id] = by[r.employee_id] || []).push(r); });
    return { today: today, every_min: EVERY_MIN, keep_days: KEEP_DAYS, can: power.has(s, 'track_set'),
      rows: emps.map(e => { const rs = by[e.id] || []; return { id: e.id, code: e.code, name: e.name, category: e.category, on: !offOn(rs, today), off: rs.map(r => ({ id: r.id, from: r.from_day, to: r.to_day, reason: r.reason, by: r.set_by, at: r.set_at })) }; }) };
  },
  // OFF for people: { ids, from?, to?, reason } – no "to": off until switched on again (the switch); with "to": only those dates
  async trackOff(s, x) {
    office(s); await power.need(s, 'track_set');
    const today = day(Date.now()), from = R.date(x && x.from) || today, to = x && x.to ? R.date(x.to) : null, why = R.str(x && x.reason, 200);
    if (x && x.to && !to) throw fail(400, 'To: a date.', 'to'); if (to && to < from) throw fail(400, 'To: it is before From.', 'to'); if (from < today) throw fail(400, 'From: today or a day to come (a day gone is not changed).', 'from');
    if (why.length < 3) throw fail(400, 'Reason: write why (at least 3 letters).', 'reason');
    const ids = [...new Set((Array.isArray(x && x.ids) ? x.ids : []).map(v => String(v).toLowerCase()).filter(v => UUID.test(v)))].slice(0, 2000); if (!ids.length) throw fail(400, 'Choose at least one employee.', 'ids');
    const emps = (await db('GET', 'hr_employees?select=id,code&site=eq.' + enc(s.site) + '&id=in.(' + ids.join(',') + ')')) || []; if (emps.length !== ids.length) throw fail(404, 'An employee was not found on this site.', 'notfound');
    await db('POST', 'hr_track_off', emps.map(e => ({ site: s.site, employee_id: e.id, from_day: from, to_day: to, reason: why, set_by: s.email })), 'return=minimal').catch(ready);
    await audit(s.site, s.email, 'Location tracking switched off', emps.map(e => e.code).join(', ').slice(0, 300), { from: from, to: to, reason: why });
    return ACT.trackSettings(s);
  },
  // ON again: { id } – one off row ended; { employee } – every off row of the person that covers today or later ended
  async trackOn(s, x) {
    office(s); await power.need(s, 'track_set');
    const now = new Date().toISOString(), today = day(Date.now()), rid = parseInt(x && x.id, 10) || 0, emp = String(x && x.employee || '').toLowerCase();
    let rows = rid ? await offRows('id=eq.' + rid + '&site=eq.' + enc(s.site)) : UUID.test(emp) ? (await offRows('employee_id=eq.' + emp + '&site=eq.' + enc(s.site))).filter(r => !r.to_day || r.to_day >= today) : [];
    if (!rows.length) throw fail(404, 'Nothing to switch on.', 'notfound');
    for (const r of rows) await db('PATCH', 'hr_track_off?id=eq.' + r.id + '&ended_at=is.null', { ended_by: s.email, ended_at: now }, 'return=minimal');
    await audit(s.site, s.email, 'Location tracking switched on again', rows.map(r => r.employee_id + ' ' + r.from_day + (r.to_day ? '→' + r.to_day : '')).join(', ').slice(0, 300), null);
    return ACT.trackSettings(s);
  },
};

// a work place for the map
const forMap = p => ({ id: p.id, name: p.name, shape: p.shape, lat: p.lat, lng: p.lng, radius_m: p.radius_m, points: p.points || [] });
/* THE DAY OF A PERSON from his points: parts in time order – at a work place (its name), moving, outside the work places (standing,
 * how far from the nearest), no signal (more than 15 minutes without a point); a part lasts until the next point says otherwise.
 * The distance leaves out the points the phone was not sure of (over 100 m) and the small jitter (under 15 m). */
function route(pts, places) {
  const parts = [], where = p => {
    const n = places.length ? G.nearest(places, p.lat, p.lng) : null;
    if (n && n.inside) return { kind: 'place', name: n.place.name };
    if (p.speed !== null && p.speed !== undefined && p.speed > MOVING_MS) return { kind: 'moving', name: '' };
    return { kind: 'outside', name: n ? n.distance + ' m from ' + n.place.name : '' };
  };
  pts.forEach((p, i) => {
    if (i && p.t - pts[i - 1].t > GAP_MIN * 60000) parts.push({ kind: 'nosignal', from: pts[i - 1].t, to: p.t, name: '' });
    const w = where(p), back = parts[parts.length - 1];
    if (back && back.kind === w.kind && back.name === w.name) back.to = p.t; else parts.push({ kind: w.kind, from: p.t, to: p.t, name: w.name });
  });
  for (let i = 0; i + 1 < parts.length; i++) if (parts[i].kind !== 'nosignal' && parts[i + 1].kind !== 'nosignal') parts[i].to = parts[i + 1].from;
  const good = pts.filter(p => !(p.acc > 100)); let km = 0;
  for (let i = 1; i < good.length; i++) { const dd = G.dist(good[i - 1].lat, good[i - 1].lng, good[i].lat, good[i].lng); if (dd > 15) km += dd / 1000; }
  const mins = k => Math.round(parts.filter(p => p.kind === k).reduce((a, p) => a + (p.to - p.from), 0) / 60000);
  return { parts: parts.map(p => ({ kind: p.kind, from: hm(p.from), to: hm(p.to), name: p.name, min: Math.round((p.to - p.from) / 60000) })),
    sum: { km: Math.round(km * 10) / 10, place_min: mins('place'), outside_min: mins('outside') + mins('moving'), nosignal_min: mins('nosignal'), points: pts.length, first: pts.length ? hm(pts[0].t) : '', last: pts.length ? hm(pts[pts.length - 1].t) : '' } };
}
// every work place of the site on a day (a work place is a work place – whoever it is for)
const PLACE = 'id,site,name,shape,lat,lng,radius_m,points,active,valid_from';
const sitePlaces = (site, d) => db('GET', 'hr_places?select=' + PLACE + '&site=eq.' + enc(site) + '&active=is.true&removed_at=is.null&valid_from=lte.' + d).then(r => r || [], () => []);
const SELF = ['myTrack', 'trackSend'];
module.exports = { ACT, SELF, NOT_READY20, EVERY_MIN, KEEP_DAYS, duties, route, offOn };
