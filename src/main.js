import { Sim } from './sim.js';
import { Camera, draw, hitTest, lodName } from './render.js';
import { CATS, MODALITY } from './config.js';

const $ = (id) => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
let sim = new Sim({ seed: (Math.random() * 1e9) | 0 });
const cam = new Camera();
let sel = null, playing = true, speed = 8, W = 0, H = 0, fitZ = 1, last = performance.now(), acc = 0, uiT = 0;

function resize() {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
  W = r.width; H = r.height; cv.width = W * d; cv.height = H * d;
  const first = !fitZ || cam.z === 1; cam.fit(W, H, sim.layout.W, sim.layout.H); fitZ = cam.z;
  void first;
}
addEventListener('resize', () => { const old = { ...cam }; resize(); Object.assign(cam, { x: old.x, y: old.y, z: Math.max(cam.min, old.z) }); });
resize();

// ---- Eingaben: Schwenken, Zoomen (Maus, Touch-Pinch), Auswahl ----
let drag = null; const ptrs = new Map(); let pinch = 0;
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); drag = { sx: e.offsetX, sy: e.offsetY, cx: cam.x, cy: cam.y, moved: false }; cv.classList.add('drag'); });
cv.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, W, H, d / pinch); pinch = d; if (drag) drag.moved = true; return; }
  if (!drag) return; const dx = e.offsetX - drag.sx, dy = e.offsetY - drag.sy;
  if (Math.hypot(dx, dy) > 4) drag.moved = true;
  if (drag.moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; }
});
cv.addEventListener('pointerup', (e) => {
  ptrs.delete(e.pointerId); pinch = 0; cv.classList.remove('drag');
  if (drag && !drag.moved && ptrs.size === 0) { const w = cam.toWorld(e.offsetX, e.offsetY, W, H); sel = hitTest(sim, w.x, w.y, cam.z); renderDetail(); }
  if (ptrs.size === 0) drag = null;
});
cv.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoomAt(e.offsetX, e.offsetY, W, H, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
cv.addEventListener('dblclick', (e) => {
  const w = cam.toWorld(e.offsetX, e.offsetY, W, H), h = hitTest(sim, w.x, w.y, cam.z);
  const room = h?.type === 'room' ? sim.rooms[h.id] : h?.type === 'patient' ? sim.rooms[sim.byId(h.id)?.at] : null;
  if (room) flyTo(room.x + room.w / 2, room.y + room.h / 2, Math.min(cam.max, Math.min(W / (room.w + 60), H / (room.h + 60))));
  else flyTo(w.x, w.y, cam.z * 2);
});
let fly = null;
function flyTo(x, y, z) { fly = { x, y, z, t: 0, x0: cam.x, y0: cam.y, z0: cam.z }; }
addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); $('play').click(); } });

// ---- Steuerung ----
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? '⏸' : '▶'; };
$('speed').onchange = (e) => { speed = +e.target.value; };
$('load').oninput = (e) => { sim.arrivalScale = +e.target.value; $('loadv').textContent = (+e.target.value).toFixed(1) + '×'; };
$('spawn').onclick = () => sim.spawn();
$('spawnRed').onclick = () => sim.spawn({ symptomKey: 'trauma', cat: 1 });
$('reset').onclick = () => { sim = new Sim({ seed: (Math.random() * 1e9) | 0, arrivalScale: +$('load').value }); sel = null; renderDetail(); };
$('fit').onclick = () => flyTo(sim.layout.W / 2, sim.layout.H / 2, fitZ);

// ---- UI-Panels ----
const fmt = (m) => { const h = Math.floor(m / 60), mm = Math.floor(m % 60); return h ? `${h}h ${mm}m` : `${mm} min`; };
const chip = (k) => `<span class="chip" style="background:${CATS[k].color}">${CATS[k].name}</span>`;

function renderKpi() {
  const m = sim.metrics(), c = sim.clock, tot = Object.values(m.byCat).reduce((a, b) => a + b, 0) || 1;
  $('clock').textContent = `Tag ${Math.floor((480 + sim.t) / 1440) + 1} · ${String(c.h).padStart(2, '0')}:${String(c.m).padStart(2, '0')}`;
  const n = (a) => a.filter(Boolean).length;
  $('kpi').innerHTML = `
    <div class="full"><div class="bar">${[1, 2, 3, 4, 5].map((k) => `<div style="width:${((m.byCat[k] || 0) / tot) * 100}%;background:${CATS[k].color}"></div>`).join('')}</div>
    Im Haus: <b>${m.inside}</b> ${[1, 2, 3, 4, 5].map((k) => `${chip(k)} ${m.byCat[k] || 0}`).join(' ')}</div>
    <div>Wartebereich: <b>${m.seatsUsed}/10</b>${m.overflow ? ` <span class="s2">+${m.overflow} Flur</span>` : ''}</div>
    <div>Untersuchung: <b>${n(m.exam)}/7</b></div>
    <div>Wundversorgung: <b>${n(m.wound)}/4</b></div>
    <div>Schockraum: <b>${n(m.shock)}/2</b></div>
    <div>CT: <b>${m.ct ? 'belegt' : 'frei'}</b> · Rö: <b>${m.xr ? 'belegt' : 'frei'}</b></div>
    <div>Befunde offen: <b>${m.reports}</b></div>
    <div>Ankünfte: <b>${m.arrived}</b></div>
    <div>Entlassen: <b>${m.discharged}</b></div>
    <div>Stationär: <b>${m.admitted}</b></div>
    <div>Ø Tür-zu-Arzt: <b>${m.dtdN ? fmt(m.doorToDoc) : '–'}</b></div>
    <div>Ø Verweildauer: <b>${m.los ? fmt(m.los) : '–'}</b></div>
    <div>Zielzeit verfehlt: <b>${m.breaches}</b></div>
    <div>Hochstufungen: <b>${m.escalations}</b> · LWBS: <b>${m.lwbs}</b></div>`;
}

const PARAMS = [['rr', 'Atemfrequenz', '/min', 0], ['spo2', 'SpO₂', '%', 0], ['o2', 'O₂-Gabe', '', 0], ['sbp', 'RR systolisch', 'mmHg', 0], ['hr', 'Puls', '/min', 0], ['avpu', 'Bewusstsein', '', 0], ['temp', 'Temperatur', '°C', 1]];
function sparkline(h) {
  if (h.length < 2) return '';
  const w = 280, ht = 36, mx = Math.max(9, ...h.map((x) => x.news)), pts = h.map((x, i) => `${(i / (h.length - 1)) * w},${ht - (x.news / mx) * ht}`).join(' ');
  return `<svg width="${w}" height="${ht}" style="margin-top:6px"><polyline points="${pts}" fill="none" stroke="#7fd1ff" stroke-width="1.8"/></svg><div style="font-size:11px;color:#7a90a5">NEWS2-Verlauf (max. ${Math.max(...h.map((x) => x.news))})</div>`;
}
const STATE = { queue: 'Warteschlange Anmeldung', triage: 'Triage', waiting: 'Wartet', toRoom: 'Unterwegs', treat: 'In Behandlung', leaving: 'Verlässt Notaufnahme' };
const STEPNAME = { exam: 'Untersuchung', wound: 'Wundversorgung', ct: 'CT', xr: 'Röntgen' };

function renderDetail() {
  const el = $('sel');
  if (!sel) { el.textContent = 'Patient oder Raum anklicken.'; return; }
  if (sel.type === 'room') {
    const r = sim.rooms[sel.id], inRoom = sim.patients.filter((p) => p.at === r.id && p.state === 'treat');
    el.innerHTML = `<b>${r.name}</b> (${r.kind})<br>${inRoom.length ? inRoom.map((p) => `${chip(p.cat)} ${p.name} · NEWS2 ${p.news.total}`).join('<br>') : 'Keine Behandlung aktiv.'}`; return;
  }
  const p = sim.byId(sel.id); if (!p) { el.textContent = 'Patient hat die Notaufnahme verlassen.'; return; }
  const nw = p.news, v = p.vitals, parts = nw.parts;
  const rows = PARAMS.map(([k, name, unit, dec]) => {
    const val = k === 'o2' ? (v.o2 ? 'Ja' : 'Nein') : k === 'avpu' ? v.avpu : v[k].toFixed(dec);
    return `<tr><td>${name}</td><td>${val} ${unit}</td><td class="s${parts[k]}">+${parts[k]}</td></tr>`;
  }).join('');
  const path = p.path.map((s, i) => `<span style="${i === p.step ? 'color:#7fd1ff;font-weight:700' : i < p.step ? 'color:#5a6' : ''}">${STEPNAME[s.k]}</span>`).join(' → ');
  el.innerHTML = `<b>${p.name}</b>, ${p.age} J. ${p.triaged ? chip(p.cat) : '<span class="chip" style="background:#9aa7b3">nicht triagiert</span>'}${p.ambulance ? ' 🚑' : ''}<br>
    ${p.symptom.label} · ${STATE[p.state]}${p.state === 'waiting' ? ` seit ${fmt(sim.t - p.arrivedAt)}` : ''}<br>
    <small>Pfad: Anmeldung → Wartebereich → ${path} → ${'Entlassung/Aufnahme'}</small>
    <div style="margin-top:6px"><b>NEWS2 ${nw.total}</b> <span class="s${nw.level === 0 ? 0 : nw.level}">(Risiko ${nw.risk})</span></div>
    <table class="v">${rows}</table>${sparkline(p.history)}`;
}

function renderLog() {
  const f = (t) => { const m = Math.floor(480 + t) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  $('log').innerHTML = sim.log.slice(0, 60).map((l) => `<li class="${l.level}"><time>${f(l.t)}</time>${l.text}</li>`).join('');
}

// ---- Hauptschleife ----
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (playing) { acc += dt * speed; const step = 0.1; let n = 0; while (acc >= step * .1 && n++ < 400) { const s = Math.min(step, acc); sim.step(s); acc -= s; } if (acc > 5) acc = 0; }
  if (fly) { fly.t = Math.min(1, fly.t + dt / .6); const e = 1 - (1 - fly.t) ** 3; cam.x = fly.x0 + (fly.x - fly.x0) * e; cam.y = fly.y0 + (fly.y - fly.y0) * e; cam.z = fly.z0 * (fly.z / fly.z0) ** e; if (fly.t >= 1) fly = null; }
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.save(); ctx.scale(1, 1); draw(ctx, sim, cam, W, H, sel, fitZ); ctx.restore();
  uiT += dt; if (uiT > .25) { uiT = 0; renderKpi(); renderLog(); if (sel) renderDetail(); $('zoomlvl').textContent = `Zoom: ${lodName(cam.z, fitZ)} (${(cam.z / fitZ).toFixed(1)}×)`; }
  requestAnimationFrame(frame);
}
renderKpi(); requestAnimationFrame(frame);
window.__sim = () => sim;
