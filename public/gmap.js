/* THE MAP (20-11-2026, his decision: "jithe jithe map ahe … app aso ki web aso tithe te google mapch disayla haway"): one helper for
 * every HR web map. When the Google Maps key is set (Vercel → GOOGLE_MAPS_KEY, sent in init as init.maps) it draws GOOGLE maps; when
 * it is empty, or Google fails to load, it falls back to the OpenStreetMap (Leaflet) map exactly as before – so a map never breaks.
 *   window.GMAP.setKey(init.maps)   – once, when the app's init arrives (starts loading the Google SDK)
 *   var m = GMAP.map(box);          – a map in `box`; the draw calls work at once (they wait for the map by themselves):
 *     m.place(o, opts)              – a work place (circle / polygon / line+radius). opts: color, weight, fillOpacity, tip, onClick
 *     m.pin(lat,lng,color,text,tip) – a round pin with a letter / word and a hover title
 *     m.line(points,color,weight)   – a route line; m.dot(lat,lng,color,tip) – a point on the route
 *     m.onClick(fn)                 – a click on the map → fn(lat, lng)  (the work-place editor)
 *     m.editDraw(o)                 – draw the shape being made (red) + its points; clears the last one (the editor's redraw)
 *     m.fit(pad,maxZoom)            – show everything added so far; m.fitTo(points,pad,maxZoom) – fit to given points; none = India
 *     m.destroy()                   – before drawing the box again
 * Only lat/lng numbers and plain text go in – never HTML. No API but the three Maps SDKs is used. */
(function () {
  'use strict';
  var KEY = '', loadP = null, WHY = '';

  function loadGoogle() {
    if (loadP) return loadP;
    if (!KEY) { loadP = Promise.resolve(null); return loadP; }
    /* (25-11-2026, the same day's second fix) with "loading=async" Google has not even made importLibrary at the script's load ("no
     * JavaScript code is triggered by the script's load event", Google's guide) – so the helper waits for GOOGLE's OWN signal: the
     * "callback" of the script's address, "called once the Maps JavaScript API loads completely". No callback within 20 s: what is there. */
    loadP = new Promise(function (res) {
      var g0 = window.google && window.google.maps;
      if (g0 && (typeof g0.importLibrary === 'function' || g0.Map)) return res(g0);      // already loaded on this page
      var cb = '__hrGmapReady', done = false, t = null;
      var fin = function (ok) { if (done) return; done = true; clearTimeout(t); res(ok ? ((window.google && window.google.maps) || null) : null); };
      window[cb] = function () { fin(true); };      // Google calls it when the API has loaded completely
      t = setTimeout(function () { WHY = 'no answer from Google in 20 s'; fin(true); }, 20000);
      var s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(KEY) + '&v=weekly&loading=async&callback=' + cb;
      s.async = true; s.defer = true;
      s.onerror = function () { fin(false); };      // no internet / blocked / bad key: fall back to OpenStreetMap
      document.head.appendChild(s);
    });
    return loadP;
  }
  /* (25-11-2026 – the fault "gm.InfoWindow is not a constructor" of Mechanical's Live Tracking, the same helper here) With
   * "loading=async" the script's load only means Google's small loader is there: google.maps.Map, InfoWindow, Marker, Circle … come
   * when they are asked for with importLibrary() (Google's documented way). The map was made at the script's load – when Google's own
   * files had not come yet, the first constructor was missing and the map never started. Now the classes the helper uses are asked
   * for first and taken from what importLibrary gives back (google.maps as the second place); the map is made only when every one is
   * there. If one is still missing, the OpenStreetMap map is drawn and the fault says so. */
  var NEED = { core: ['LatLngBounds', 'Point', 'Size', 'SymbolPath', 'event'], maps: ['Map', 'InfoWindow', 'Circle', 'Polygon', 'Polyline'], marker: ['Marker'] }, clsP = null;
  function loadClasses() {
    if (clsP) return clsP;
    clsP = loadGoogle().then(function (g) {
      if (!g) return null;
      var libs = Object.keys(NEED);
      var has = typeof g.importLibrary === 'function';
      var asked = has
        ? Promise.all(libs.map(function (n) { return Promise.resolve().then(function () { return g.importLibrary(n); }).then(null, function (e) { WHY = WHY || ('importLibrary(' + n + '): ' + String((e && e.message) || e).slice(0, 80)); return null; }); }))
        : Promise.resolve([]);
      return asked.then(function (got) {
        var ns = {}, miss = [];
        libs.forEach(function (n, i) { NEED[n].forEach(function (k) { var v = (got[i] && got[i][k]) || g[k]; if (v) ns[k] = v; else miss.push(k); }); });
        if (!miss.length) return ns;
        var why = WHY || (has ? 'importLibrary gave nothing' : 'no importLibrary');
        setTimeout(function () { throw new Error('Google Maps did not give ' + miss.join(', ') + ' (' + why + ') – the OpenStreetMap map is shown instead'); }, 0);      // a fault, the page goes on
        return null;
      });
    });
    return clsP;
  }

  // ───────── OpenStreetMap (Leaflet) ─────────
  var OSM = {
    make: function (box) {
      var L = window.L; if (!L) return null;
      var m = L.map(box, { zoomControl: true, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      return m;
    },
    _shape: function (o, st) {
      var L = window.L, g = null;
      if (o.shape === 'circle') { if (isFinite(o.lat) && isFinite(o.lng) && o.radius_m > 0) g = L.circle([o.lat, o.lng], Object.assign({ radius: o.radius_m }, st)); }
      else if (o.points && o.points.length) { if (o.shape === 'polygon' && o.points.length > 2) g = L.polygon(o.points, st); else { g = L.layerGroup(); L.polyline(o.points, st).addTo(g); if (o.radius_m > 0) o.points.forEach(function (q) { L.circle(q, Object.assign({ radius: o.radius_m }, st, { weight: 0 })).addTo(g); }); } }
      return g;
    },
    place: function (m, o, opts) {
      opts = opts || {}; var col = opts.color || '#12A150';
      var g = this._shape(o, { color: col, weight: opts.weight == null ? 2 : opts.weight, fillColor: col, fillOpacity: opts.fillOpacity == null ? 0.12 : opts.fillOpacity, dashArray: opts.solid ? null : '6 5' });
      if (!g) return; g.addTo(m); var tip = opts.tip || o.name;
      var each = function (l) { if (tip && l.bindTooltip) l.bindTooltip(String(tip)); if (opts.onClick && l.on) l.on('click', opts.onClick); };
      if (g.eachLayer && !g.getLatLng) g.eachLayer(each); else each(g);
    },
    pin: function (m, lat, lng, color, text, tip) {
      var L = window.L, ic = L.divIcon({ className: 'tk-pin', html: '', iconSize: [30, 30], iconAnchor: [15, 15] }), mk = L.marker([lat, lng], { icon: ic, keyboard: false });
      var paint = function () { var e = mk.getElement && mk.getElement(); if (e) { e.style.background = color; e.textContent = text; } };
      mk.on('add', paint); mk.addTo(m); paint(); if (tip) mk.bindTooltip(String(tip));
    },
    line: function (m, points, color, weight) { window.L.polyline(points, { color: color, weight: weight || 4 }).addTo(m); },
    dot: function (m, lat, lng, color, tip) { var c = window.L.circleMarker([lat, lng], { radius: 3, color: color, fillOpacity: 1 }); if (tip) c.bindTooltip(String(tip)); c.addTo(m); },
    onClick: function (m, fn) { m.on('click', function (e) { fn(e.latlng.lat, e.latlng.lng); }); },
    center: function (m, lat, lng, zoom) { m.setView([lat, lng], Math.max(m.getZoom(), zoom || 16)); },
    editInit: function (m) { return window.L.layerGroup().addTo(m); },
    editDraw: function (m, lg, o) {
      var L = window.L; lg.clearLayers(); var g = this._shape(o, { color: '#D2001A', weight: 2, fillColor: '#D2001A', fillOpacity: 0.18 }); if (g) g.addTo(lg);
      var vs = o.shape === 'circle' ? (isFinite(o.lat) && isFinite(o.lng) ? [[o.lat, o.lng]] : []) : (o.points || []);
      vs.forEach(function (q) { L.circleMarker(q, { radius: o.shape === 'circle' ? 5 : 4, color: '#0A1B44', fillOpacity: 1 }).addTo(lg); });
    },
    fit: function (m, pts, pad, maxZoom) { this.fitTo(m, pts, pad == null ? 0.25 : pad, maxZoom); },
    fitTo: function (m, pts, pad, maxZoom) {
      var L = window.L; if (pts.length) m.fitBounds(L.latLngBounds(pts).pad(pad == null ? 0.3 : pad), { maxZoom: maxZoom || 16 }); else m.setView([20.6, 78.9], 5);
      setTimeout(function () { try { m.invalidateSize(); } catch (e) { /* gone */ } }, 80);
    },
    destroy: function (m) { try { m.remove(); } catch (e) { /* gone */ } }
  };

  // ───────── Google Maps ─────────
  function svgPin(color, text) {
    var t = String(text == null ? '' : text).replace(/[<>&]/g, ''), fs = t.length > 2 ? 9 : 12;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><circle cx="15" cy="15" r="13" fill="' + color + '" stroke="#fff" stroke-width="2"/>' +
      '<text x="15" y="15" dy="0.35em" text-anchor="middle" font-family="Montserrat,Arial,sans-serif" font-size="' + fs + '" font-weight="700" fill="#fff">' + t + '</text></svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }
  function Goog(gm) { this.gm = gm; this.iw = new gm.InfoWindow(); }
  Goog.prototype.make = function (box) {
    return new this.gm.Map(box, { zoom: 5, center: { lat: 20.6, lng: 78.9 }, mapTypeControl: false, streetViewControl: false, fullscreenControl: true, gestureHandling: 'greedy', clickableIcons: false });
  };
  Goog.prototype._tip = function (m, obj, pos, name) {
    if (!name || !pos) return; var self = this, span = document.createElement('span'); span.textContent = String(name);      // a text node – never HTML
    obj.addListener('mouseover', function () { self.iw.setContent(span); self.iw.setPosition(pos); self.iw.open(m); });
    obj.addListener('mouseout', function () { self.iw.close(); });
  };
  // draw o onto m with style st = { strokeColor, strokeWeight, fillColor, fillOpacity }; returns the overlays, the clickable shape and a position
  Goog.prototype._draw = function (m, o, st) {
    var gm = this.gm, ov = [], main = null, pos = null;
    if (o.shape === 'circle') { if (isFinite(o.lat) && isFinite(o.lng) && o.radius_m > 0) { main = new gm.Circle(Object.assign({ map: m, center: { lat: o.lat, lng: o.lng }, radius: o.radius_m }, st)); ov.push(main); pos = { lat: o.lat, lng: o.lng }; } }
    else if (o.points && o.points.length) {
      var path = o.points.map(function (q) { return { lat: q[0], lng: q[1] }; }); pos = path[0];
      if (o.shape === 'polygon' && o.points.length > 2) { main = new gm.Polygon(Object.assign({ map: m, paths: path }, st)); ov.push(main); }
      else { main = new gm.Polyline({ map: m, path: path, strokeColor: st.strokeColor, strokeWeight: st.strokeWeight, strokeOpacity: 0.85 }); ov.push(main); if (o.radius_m > 0) o.points.forEach(function (q) { ov.push(new gm.Circle({ map: m, center: { lat: q[0], lng: q[1] }, radius: o.radius_m, strokeWeight: 0, fillColor: st.fillColor, fillOpacity: st.fillOpacity })); }); }
    }
    return { ov: ov, main: main, pos: pos };
  };
  Goog.prototype.place = function (m, o, opts) {
    opts = opts || {}; var col = opts.color || '#12A150';
    var r = this._draw(m, o, { strokeColor: col, strokeWeight: opts.weight == null ? 2 : opts.weight, fillColor: col, fillOpacity: opts.fillOpacity == null ? 0.12 : opts.fillOpacity });
    if (r.main) { this._tip(m, r.main, r.pos, opts.tip || o.name); if (opts.onClick) r.main.addListener('click', function () { opts.onClick(); }); }
  };
  Goog.prototype.pin = function (m, lat, lng, color, text, tip) {
    new this.gm.Marker({ map: m, position: { lat: lat, lng: lng }, title: tip ? String(tip) : '', icon: { url: svgPin(color, text), anchor: new this.gm.Point(15, 15), scaledSize: new this.gm.Size(30, 30) } });
  };
  Goog.prototype.line = function (m, points, color, weight) { new this.gm.Polyline({ map: m, path: points.map(function (p) { return { lat: p[0], lng: p[1] }; }), strokeColor: color, strokeWeight: weight || 4, strokeOpacity: 0.95 }); };
  Goog.prototype.dot = function (m, lat, lng, color, tip) { new this.gm.Marker({ map: m, position: { lat: lat, lng: lng }, title: tip ? String(tip) : '', icon: { path: this.gm.SymbolPath.CIRCLE, scale: 3.5, fillColor: color, fillOpacity: 1, strokeWeight: 0 } }); };
  Goog.prototype.onClick = function (m, fn) { m.addListener('click', function (e) { fn(e.latLng.lat(), e.latLng.lng()); }); };
  Goog.prototype.center = function (m, lat, lng, zoom) { m.panTo({ lat: lat, lng: lng }); if (m.getZoom() < (zoom || 16)) m.setZoom(zoom || 16); };
  Goog.prototype.editInit = function (m) { return []; };      // the array of the overlays being edited
  Goog.prototype.editDraw = function (m, arr, o) {
    var gm = this.gm; arr.forEach(function (x) { x.setMap(null); }); arr.length = 0;
    var r = this._draw(m, o, { strokeColor: '#D2001A', strokeWeight: 2, fillColor: '#D2001A', fillOpacity: 0.18 });
    r.ov.forEach(function (x) { arr.push(x); });
    var vs = o.shape === 'circle' ? (isFinite(o.lat) && isFinite(o.lng) ? [[o.lat, o.lng]] : []) : (o.points || []);
    vs.forEach(function (q) { arr.push(new gm.Marker({ map: m, position: { lat: q[0], lng: q[1] }, icon: { path: gm.SymbolPath.CIRCLE, scale: o.shape === 'circle' ? 5 : 4, fillColor: '#0A1B44', fillOpacity: 1, strokeWeight: 1, strokeColor: '#fff' } })); });
  };
  Goog.prototype.fit = function (m, pts, pad, maxZoom) { this.fitTo(m, pts, pad, maxZoom); };
  Goog.prototype.fitTo = function (m, pts, pad, maxZoom) {
    var gm = this.gm; if (pts.length) { var b = new gm.LatLngBounds(); pts.forEach(function (p) { b.extend({ lat: p[0], lng: p[1] }); }); var mz = maxZoom || 16;
      gm.event.addListenerOnce(m, 'idle', function () { if (m.getZoom() > mz) m.setZoom(mz); }); m.fitBounds(b, 40); }
    else { m.setCenter({ lat: 20.6, lng: 78.9 }); m.setZoom(5); }
  };
  Goog.prototype.destroy = function (m) { /* a Google map is dropped with its box (the screen clears it) */ };

  // ───────── the handle the screens use (buffers the draws until the map is ready) ─────────
  function Handle(box) {
    var self = this; this.box = box; this.pts = []; this.q = []; this.map = null; this.P = null; this.edit = null; this.dead = false;
    var start = function (P, map) { if (self.dead || !map) { self.P = OSM; self.map = null; return; } self.P = P; self.map = map; self.edit = P.editInit ? P.editInit(map) : null; self.q.forEach(function (fn) { try { fn(); } catch (e) { /* one draw must not stop the map */ } }); self.q = []; };
    if (KEY) {
      loadClasses().then(function (gm) {
        if (self.dead) return;
        if (gm) { var P = new Goog(gm); start(P, P.make(box)); }
        else if (window.L) { start(OSM, OSM.make(box)); } else { start(null, null); }
      });
    } else if (window.L) { start(OSM, OSM.make(box)); }
    else { box.className += ' none'; box.textContent = 'The map did not load – the list works as before.'; }
  }
  Handle.prototype._do = function (fn) { if (this.map) { try { fn(); } catch (e) { /* skip */ } } else this.q.push(fn); };
  Handle.prototype.place = function (o, opts) { var self = this; (o.shape === 'circle' ? [[o.lat, o.lng]] : (o.points || [])).forEach(function (q) { self.pts.push(q); }); this._do(function () { self.P.place(self.map, o, opts); }); return this; };
  Handle.prototype.pin = function (lat, lng, color, text, tip) { var self = this; this.pts.push([lat, lng]); this._do(function () { self.P.pin(self.map, lat, lng, color, text, tip); }); return this; };
  Handle.prototype.line = function (points, color, weight) { var self = this; (points || []).forEach(function (p) { self.pts.push(p); }); this._do(function () { self.P.line(self.map, points, color, weight); }); return this; };
  Handle.prototype.dot = function (lat, lng, color, tip) { var self = this; this._do(function () { self.P.dot(self.map, lat, lng, color, tip); }); return this; };
  Handle.prototype.onClick = function (fn) { var self = this; this._do(function () { self.P.onClick(self.map, fn); }); return this; };
  Handle.prototype.center = function (lat, lng, zoom) { var self = this; this._do(function () { self.P.center(self.map, lat, lng, zoom); }); return this; };
  Handle.prototype.editDraw = function (o) { var self = this; this._do(function () { self.P.editDraw(self.map, self.edit, o); }); return this; };
  Handle.prototype.add = function (lat, lng) { this.pts.push([lat, lng]); return this; };
  Handle.prototype.fit = function (pad, maxZoom) { var self = this; this._do(function () { self.P.fit(self.map, self.pts, pad, maxZoom); }); return this; };
  Handle.prototype.fitTo = function (pts, pad, maxZoom) { var self = this; this._do(function () { self.P.fitTo(self.map, pts || [], pad, maxZoom); }); return this; };
  Handle.prototype.destroy = function () { this.dead = true; if (this.map && this.P) { try { this.P.destroy(this.map); } catch (e) { /* gone */ } } this.map = null; };

  /* (21-11-2026, asked: "map madhe search option de – mi location search kru n direct ethun pn karu shakel") FIND A PLACE.
   * text → Promise of { lat, lng, name } or { error: 'empty' | 'none' | 'denied' | 'nomap' }.
   *   1. coordinates typed ("19.2813, 73.0483") or a Google Maps link pasted (…/@19.28,73.04,15z · ?q=19.28,73.04 · !3d19.28!4d73.04):
   *      read here – nothing is asked from anybody;
   *   2. a name ("Bhiwandi bypass"): Google's own geocoder of the Maps SDK that is already loaded. It answers only when the key's
   *      project has the Geocoding API switched on – that is HIS setting in Google Cloud (nothing of it is changed here); until then
   *      it says 'denied' and the page asks for a link or coordinates. */
  function coords(t) {
    var m = /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(t) || /[@=](-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(t) || /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(t);
    if (!m) return null; var la = parseFloat(m[1]), lo = parseFloat(m[2]); return la >= -90 && la <= 90 && lo >= -180 && lo <= 180 ? { lat: Math.round(la * 1e6) / 1e6, lng: Math.round(lo * 1e6) / 1e6, name: '' } : null;
  }
  function find(text) {
    var t = String(text || '').trim(); if (!t) return Promise.resolve({ error: 'empty' });
    var c = coords(t); if (c) return Promise.resolve(c);
    if (/^https?:\/\//i.test(t)) return Promise.resolve({ error: 'none' });      // a link without its place in it (a short link): open it and copy the long one
    /* (21-11-2026, his picture: the name search said "not switched on" after the Geocoding API was enabled) the Maps SDK is loaded
     * "async": its Geocoder is not there by itself – it is asked for with importLibrary('geocoding'). What Google answers is kept
     * (why) so the page can say it. */
    return loadGoogle().then(function (g) {
      if (!g) return { error: 'nomap' };
      var lib = g.importLibrary ? g.importLibrary('geocoding').then(function (x) { return (x && x.Geocoder) || g.Geocoder; }, function () { return g.Geocoder; }) : Promise.resolve(g.Geocoder);
      return lib.then(function (Geo) {
        if (!Geo) return { error: 'nomap' };
        return new Promise(function (res) {
          var done = false, say = function (list, st) {
            if (done) return; done = true;
            if (st === 'OK' && list && list[0] && list[0].geometry) { var q = list[0].geometry.location; res({ lat: Math.round(q.lat() * 1e6) / 1e6, lng: Math.round(q.lng() * 1e6) / 1e6, name: String(list[0].formatted_address || t).slice(0, 120) }); }
            else res({ error: st === 'ZERO_RESULTS' ? 'none' : 'denied', why: String(st || '').slice(0, 60) });
          };
          try { var pr = new Geo().geocode({ address: t, region: 'IN' }, say); if (pr && pr.catch) pr.catch(function (e) { say(null, (e && (e.code || e.message)) || 'ERROR'); }); }
          catch (e) { say(null, 'ERROR'); }
        });
      });
    });
  }

  window.GMAP = {
    find: find, coords: coords,
    setKey: function (k) { KEY = k || ''; if (KEY) loadGoogle(); },
    has: function () { return !!KEY; },
    map: function (box) { return new Handle(box); }
  };
})();
