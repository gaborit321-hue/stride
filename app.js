/* ===================================================================
   STRIDE — logique de l'app (vanilla JS + Leaflet)
   Suivi GPS réel via navigator.geolocation ; mode démo en secours.
   =================================================================== */

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('stride_' + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('stride_' + k, JSON.stringify(v)); },
};

/* ---------- navigation entre écrans ---------- */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
  if (id === 'screen-history') renderHistory();
  if (id === 'screen-profile') renderProfile();
  if (id === 'screen-live' && liveMap) setTimeout(() => liveMap.invalidateSize(), 100);
}
document.querySelectorAll('[data-target]').forEach(el => {
  el.addEventListener('click', () => {
    if (el.dataset.target === 'screen-live' && !run.active) return; // n'ouvre la carte que pendant une course
    showScreen(el.dataset.target);
  });
});

/* ---------- date du jour ---------- */
const jours = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
$('today-date').textContent = jours[new Date().getDay()].toUpperCase() + ' ' +
  new Date().getDate() + ' ' + new Date().toLocaleDateString('fr-FR', { month: 'long' }).toUpperCase();

/* ---------- helpers format ---------- */
function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
              : `${m}:${String(s).padStart(2, '0')}`;
}
function fmtPace(secPerKm) {
  if (!isFinite(secPerKm) || secPerKm <= 0) return '--:--';
  const m = Math.floor(secPerKm / 60), s = Math.round(secPerKm % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
function haversine(a, b) {
  const R = 6371000, toR = x => x * Math.PI / 180;
  const dLat = toR(b[0] - a[0]), dLon = toR(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[0])) * Math.cos(toR(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '© OpenStreetMap';

/* ---------- carte d'aperçu (écran départ) ---------- */
let previewMap;
function initPreview(lat, lng) {
  if (previewMap) { previewMap.setView([lat, lng], 15); return; }
  previewMap = L.map('preview-map', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false }).setView([lat, lng], 15);
  L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(previewMap);
  L.circleMarker([lat, lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#1650FF', fillOpacity: 1 }).addTo(previewMap);
}

/* ---------- état de course ---------- */
const run = { active: false, paused: false, track: [], dist: 0, startTs: 0, elapsed: 0, kmSplits: [], lastKmDist: 0, lastKmTime: 0 };
let liveMap, liveLine, liveMarker, watchId = null, tick = null, demoTimer = null;
let defaultCenter = [48.8566, 2.3522]; // Paris par défaut

function initLiveMap(center) {
  if (!liveMap) {
    liveMap = L.map('live-map', { zoomControl: false, attributionControl: false }).setView(center, 16);
    L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(liveMap);
    liveLine = L.polyline([], { color: '#1650FF', weight: 6, lineCap: 'round', lineJoin: 'round' }).addTo(liveMap);
    liveMarker = L.circleMarker(center, { radius: 9, color: '#fff', weight: 3.5, fillColor: '#1650FF', fillOpacity: 1 }).addTo(liveMap);
  } else {
    liveMap.setView(center, 16);
  }
}

function startRun() {
  Object.assign(run, { active: true, paused: false, track: [], dist: 0, startTs: Date.now(), elapsed: 0, kmSplits: [], lastKmDist: 0, lastKmTime: 0 });
  showScreen('screen-live');
  initLiveMap(defaultCenter);
  setTimeout(() => liveMap.invalidateSize(), 150);

  if ('geolocation' in navigator) {
    watchId = navigator.geolocation.watchPosition(onPosition, () => startDemo(), { enableHighAccuracy: true, maximumAge: 1000, timeout: 8000 });
  } else {
    startDemo();
  }
  tick = setInterval(updateTimer, 1000);
}

function onPosition(pos) {
  if (!run.active || run.paused) return;
  const p = [pos.coords.latitude, pos.coords.longitude];
  addPoint(p);
}

/* mode démo : simule un parcours autour du centre par défaut */
function startDemo() {
  if (demoTimer) return;
  let lat = defaultCenter[0], lng = defaultCenter[1], hd = Math.random() * 6.28;
  addPoint([lat, lng]);
  demoTimer = setInterval(() => {
    if (!run.active || run.paused) return;
    hd += (Math.random() - 0.5) * 0.6;
    lat += Math.cos(hd) * 0.00022;
    lng += Math.sin(hd) * 0.00022;
    addPoint([lat, lng]);
  }, 1000);
}

function addPoint(p) {
  const t = run.track;
  if (t.length) run.dist += haversine(t[t.length - 1], p);
  t.push(p);
  liveLine.setLatLngs(t);
  liveMarker.setLatLng(p);
  liveMap.panTo(p, { animate: true, duration: 0.5 });
  // splits par km
  while (run.dist - run.lastKmDist >= 1000) {
    run.lastKmDist += 1000;
    run.kmSplits.push(run.elapsed - run.lastKmTime);
    run.lastKmTime = run.elapsed;
  }
  renderLive();
}

function updateTimer() {
  if (!run.active || run.paused) return;
  run.elapsed++;
  renderLive();
}

function renderLive() {
  const km = run.dist / 1000;
  $('live-distance').textContent = km.toFixed(2);
  $('live-time').textContent = fmtTime(run.elapsed);
  const pace = km > 0.02 ? run.elapsed / km : 0;
  $('live-pace').textContent = fmtPace(pace);
  $('live-speed').textContent = (run.elapsed > 0 ? (km / (run.elapsed / 3600)) : 0).toFixed(1);
}

/* pause / reprise */
$('pause-btn').addEventListener('click', () => {
  run.paused = !run.paused;
  $('rec-pill').classList.toggle('paused', run.paused);
  $('rec-pill').childNodes[1].textContent = run.paused ? ' EN PAUSE' : ' ENREGISTREMENT';
});

/* terminer */
$('stop-btn').addEventListener('click', finishRun);
function finishRun() {
  run.active = false;
  if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
  if (tick) { clearInterval(tick); tick = null; }
  if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }

  const km = run.dist / 1000;
  const pace = km > 0 ? run.elapsed / km : 0;
  const best = run.kmSplits.length ? Math.min(...run.kmSplits) : pace;
  const record = {
    id: Date.now(),
    name: nameForTime(),
    date: new Date().toISOString(),
    km, dur: run.elapsed,
    pace, best,
    elev: Math.round(km * 12 + Math.random() * 20),   // estimation (pas d'altimètre web fiable)
    cal: Math.round(km * 68),
    track: run.track,
  };
  const hist = store.get('history', []);
  hist.unshift(record);
  store.set('history', hist);
  renderSummary(record);
  showScreen('screen-summary');
}

function nameForTime() {
  const h = new Date().getHours();
  if (h < 11) return 'Sortie du matin';
  if (h < 17) return 'Sortie de midi';
  if (h < 21) return 'Sortie du soir';
  return 'Sortie de nuit';
}

/* ---------- écran résumé ---------- */
let sumMap;
function renderSummary(r) {
  $('sum-name').textContent = r.name;
  $('sum-date').textContent = fmtDate(r.date);
  $('sum-distance').textContent = r.km.toFixed(2);
  $('sum-pace').textContent = fmtPace(r.pace);
  $('sum-time').textContent = fmtTime(r.dur);
  $('sum-elev').innerHTML = r.elev + '<span class="sm"> m</span>';
  $('sum-cal').innerHTML = r.cal + '<span class="sm"> kcal</span>';
  $('sum-speed').innerHTML = (r.dur > 0 ? (r.km / (r.dur / 3600)) : 0).toFixed(1) + '<span class="sm"> km/h</span>';
  $('sum-best').textContent = fmtPace(r.best);
  drawTrace('summary-map', r.track, () => sumMap, m => sumMap = m);
}

function drawTrace(elId, track, get, setter) {
  let m = get();
  if (m) { m.remove(); setter(null); m = null; }
  const el = $(elId); el.innerHTML = '';
  m = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, keyboard: false });
  setter(m);
  L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(m);
  if (track && track.length > 1) {
    const line = L.polyline(track, { color: '#1650FF', weight: 4, lineCap: 'round', lineJoin: 'round' }).addTo(m);
    m.fitBounds(line.getBounds().pad(0.2));
    L.circleMarker(track[0], { radius: 5, color: '#fff', weight: 2.5, fillColor: '#1650FF', fillOpacity: 1 }).addTo(m);
  } else {
    m.setView(defaultCenter, 14);
  }
  setTimeout(() => m.invalidateSize(), 120);
}

function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' · ' +
         d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/* ---------- historique ---------- */
const miniMaps = [];
function renderHistory() {
  const hist = store.get('history', []);
  const list = $('history-list');
  miniMaps.forEach(m => m.remove()); miniMaps.length = 0;
  list.innerHTML = '';
  $('history-empty').style.display = hist.length ? 'none' : 'block';

  // stats de la semaine
  const weekAgo = Date.now() - 7 * 864e5;
  const wk = hist.filter(r => new Date(r.date).getTime() > weekAgo);
  const wkm = wk.reduce((a, r) => a + r.km, 0);
  const wdur = wk.reduce((a, r) => a + r.dur, 0);
  $('wk-km').textContent = wkm.toFixed(1);
  $('wk-runs').textContent = wk.length;
  $('wk-time').textContent = fmtTime(wdur);
  $('wk-pace').textContent = fmtPace(wkm > 0 ? wdur / wkm : 0);

  hist.forEach(r => {
    const item = document.createElement('div');
    item.className = 'run-item';
    item.innerHTML =
      `<div class="thumb" id="mini-${r.id}"></div>
       <div class="meta"><div class="rt">${r.name}</div><div class="rd">${fmtDate(r.date)}</div>
       <div class="rs">${r.km.toFixed(2)} km · ${fmtTime(r.dur)} · ${fmtPace(r.pace)} /km</div></div>
       <svg class="chev" viewBox="0 0 24 24"><path d="M9 5 L16 12 L9 19"/></svg>`;
    item.addEventListener('click', () => { renderSummary(r); showScreen('screen-summary'); });
    list.appendChild(item);
    // mini-carte
    const mm = L.map(`mini-${r.id}`, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, keyboard: false, tap: false });
    miniMaps.push(mm);
    L.tileLayer(TILES, { maxZoom: 19 }).addTo(mm);
    if (r.track && r.track.length > 1) {
      const ln = L.polyline(r.track, { color: '#1650FF', weight: 3, lineJoin: 'round' }).addTo(mm);
      mm.fitBounds(ln.getBounds().pad(0.25));
    } else { mm.setView(defaultCenter, 13); }
    setTimeout(() => mm.invalidateSize(), 150);
  });
}

/* ---------- profil / objectifs ---------- */
function renderProfile() {
  const hist = store.get('history', []);
  const name = store.get('name', 'Camille');
  const goal = store.get('goal', 40);
  $('profile-name').textContent = name;
  $('avatar').textContent = name.trim()[0]?.toUpperCase() || '?';

  const weekAgo = Date.now() - 7 * 864e5;
  const done = hist.filter(r => new Date(r.date).getTime() > weekAgo).reduce((a, r) => a + r.km, 0);
  const pct = Math.max(0, Math.min(100, Math.round(done / goal * 100)));
  const circ = 2 * Math.PI * 54;
  $('ring-arc').setAttribute('stroke-dashoffset', (circ * (1 - pct / 100)).toFixed(1));
  $('goal-pct').textContent = pct + '%';
  $('goal-done').textContent = done.toFixed(1);
  $('goal-total').textContent = goal;
  $('goal-remain').textContent = Math.max(0, goal - done).toFixed(1) + ' km';

  const totKm = hist.reduce((a, r) => a + r.km, 0);
  const totElev = hist.reduce((a, r) => a + (r.elev || 0), 0);
  $('tot-km').textContent = Math.round(totKm).toLocaleString('fr-FR');
  $('tot-runs').textContent = hist.length;
  $('tot-elev').textContent = totElev >= 1000 ? (totElev / 1000).toFixed(1) + 'k' : totElev;

  const streak = weekStreak(hist);
  $('streak-weeks').textContent = streak;
  $('streak-n').textContent = streak;
}

function weekStreak(hist) {
  if (!hist.length) return 0;
  const weeks = new Set(hist.map(r => {
    const d = new Date(r.date); const on = new Date(d); on.setDate(d.getDate() - (d.getDay() || 7) + 1);
    return on.toISOString().slice(0, 10);
  }));
  let n = 0; const cur = new Date(); cur.setDate(cur.getDate() - (cur.getDay() || 7) + 1);
  for (;;) {
    if (weeks.has(cur.toISOString().slice(0, 10))) { n++; cur.setDate(cur.getDate() - 7); } else break;
  }
  return n;
}

$('edit-goal').addEventListener('click', () => {
  const v = prompt('Objectif hebdomadaire (km) :', store.get('goal', 40));
  if (v && !isNaN(+v)) { store.set('goal', Math.max(1, Math.round(+v))); renderProfile(); }
});

/* ---------- démarrage ---------- */
$('start-btn').addEventListener('click', startRun);
document.querySelectorAll('.chip').forEach(c => c.addEventListener('click', () => {
  document.querySelectorAll('.chip').forEach(x => x.classList.remove('active'));
  c.classList.add('active');
}));

// localiser au chargement pour l'aperçu
if ('geolocation' in navigator) {
  navigator.geolocation.getCurrentPosition(
    p => { defaultCenter = [p.coords.latitude, p.coords.longitude]; initPreview(defaultCenter[0], defaultCenter[1]); },
    () => initPreview(defaultCenter[0], defaultCenter[1]),
    { enableHighAccuracy: true, timeout: 6000 }
  );
} else {
  initPreview(defaultCenter[0], defaultCenter[1]);
}

// service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
