// Canvas-2D-Renderer mit Kamera (Pan/Zoom) und Level-of-Detail.
import { CATS, MODALITY } from './config.js';

const KIND_COLOR = { waiting: '#1d2a38', exam: '#1b2f33', wound: '#32261f', radiology: '#241f3a', shock: '#3a1f24', triage: '#1f3328' };

export class Camera {
  constructor() { this.x = 800; this.y = 500; this.z = 1; this.min = .35; this.max = 6; }
  fit(w, h, W, H) { this.z = Math.min(w / (W + 60), h / (H + 60)); this.min = this.z * .8; this.x = W / 2 - 0; this.y = H / 2; }
  toWorld(sx, sy, w, h) { return { x: (sx - w / 2) / this.z + this.x, y: (sy - h / 2) / this.z + this.y }; }
  zoomAt(sx, sy, w, h, f) { const b = this.toWorld(sx, sy, w, h); this.z = Math.min(this.max, Math.max(this.min, this.z * f)); const a = this.toWorld(sx, sy, w, h); this.x += b.x - a.x; this.y += b.y - a.y; }
}

const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

export function lodName(z, fitZ) { const r = z / fitZ; return r < 1.8 ? 'Übersicht' : r < 3.8 ? 'Bereich' : 'Detail'; }

export function draw(ctx, sim, cam, w, h, sel, fitZ) {
  const L = sim.layout, lod = lodName(cam.z, fitZ);
  const d = globalThis.devicePixelRatio || 1;
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);

  // Flur
  ctx.fillStyle = '#141b22'; ctx.fillRect(-60, L.corridorY - 100, L.W + 120, 200);
  ctx.strokeStyle = '#1e2a35'; ctx.setLineDash([14, 14]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-60, L.corridorY); ctx.lineTo(L.W + 60, L.corridorY); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#4b6075'; ctx.font = '600 16px system-ui'; ctx.textAlign = 'left'; ctx.fillText('▶ EINGANG / RTW', -55, L.corridorY - 12);
  ctx.textAlign = 'right'; ctx.fillText('STATION / AUSGANG ▶', L.W + 55, L.corridorY - 12);

  for (const r of L.rooms) drawRoom(ctx, sim, r, lod, sel);

  // Patienten
  const waitingOvf = sim.patients.filter((p) => p.overflow != null);
  if (waitingOvf.length) { ctx.fillStyle = '#c9a23a'; ctx.font = '12px system-ui'; ctx.textAlign = 'left'; ctx.fillText('Flur-Warteplätze (Wartebereich voll)', 60, 418); }
  for (const p of sim.patients) drawPatient(ctx, sim, p, lod, cam.z, sel);
}

function drawRoom(ctx, sim, r, lod, sel) {
  const occ = sim.occ[r.id], selected = sel?.type === 'room' && sel.id === r.id;
  ctx.fillStyle = KIND_COLOR[r.kind]; rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
  ctx.lineWidth = selected ? 4 : 2.5; ctx.strokeStyle = selected ? '#7fd1ff' : '#3a4b5d'; ctx.stroke();
  // Tür
  ctx.fillStyle = '#0b1015'; ctx.fillRect(r.door.x - 18, r.door.y - 4, 36, 8);
  // Titel
  ctx.fillStyle = '#c5d3e0'; ctx.textAlign = 'left'; ctx.font = `700 ${r.kind === 'exam' || r.kind === 'wound' || r.kind === 'shock' ? 22 : 24}px system-ui`;
  ctx.fillText(r.name, r.x + 10, r.y + 30);
  if (['exam', 'wound', 'shock'].includes(r.kind)) {
    const free = !occ; ctx.fillStyle = free ? '#43a047' : '#e53935'; ctx.beginPath(); ctx.arc(r.x + r.w - 18, r.y + 22, 7, 0, 7); ctx.fill();
    drawFurniture(ctx, r, lod);
    const p = occ && sim.byId(occ);
    if (p && lod !== 'Übersicht') { ctx.fillStyle = '#9fb3c6'; ctx.font = '13px system-ui'; ctx.fillText(`Noch ~${Math.max(0, Math.ceil(p.timer))} min`, r.x + 10, r.y + r.h - 12); }
  }
  if (r.kind === 'waiting') drawWaiting(ctx, sim, r, lod);
  if (r.kind === 'triage') drawTriage(ctx, sim, r, lod);
  if (r.kind === 'radiology') drawRadiology(ctx, sim, r, lod);
}

function drawFurniture(ctx, r, lod) {
  ctx.save(); ctx.globalAlpha = .55; ctx.strokeStyle = '#5a7088'; ctx.fillStyle = '#26323f'; ctx.lineWidth = 2;
  const cx = r.x + r.w / 2;
  if (r.kind === 'exam') { rr(ctx, cx - 24, r.y + 120, 48, 100, 6); ctx.fill(); ctx.stroke(); rr(ctx, r.x + 12, r.y + 60, 30, 30, 4); ctx.stroke(); }
  if (r.kind === 'wound') { rr(ctx, cx - 28, r.y + 150, 56, 110, 6); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, r.y + 120, 14, 0, 7); ctx.stroke(); }
  if (r.kind === 'shock') { rr(ctx, cx - 30, r.y + 130, 60, 130, 6); ctx.fill(); ctx.stroke(); ctx.strokeRect(r.x + 10, r.y + 60, 30, 40); if (lod !== 'Übersicht') { ctx.fillStyle = '#c55'; ctx.font = '700 22px system-ui'; ctx.fillText('✚', r.x + r.w - 38, r.y + 330); } }
  ctx.restore();
}

function drawWaiting(ctx, sim, r, lod) {
  r.seats.forEach((s, i) => {
    const pid = sim.seats[i], p = pid && sim.byId(pid);
    ctx.fillStyle = p ? '#2c3b4c' : '#243140'; rr(ctx, s.x - 22, s.y - 22, 44, 44, 7); ctx.fill(); ctx.strokeStyle = '#4a6078'; ctx.lineWidth = 1.5; ctx.stroke();
    if (lod !== 'Übersicht') { ctx.fillStyle = '#6b8197'; ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), s.x, s.y + 38); }
    if (p && p.state === 'waiting' && !p.route.length) {
      // Wartezeit-Indikator: Balken relativ zur Zielzeit der Triage-Kategorie
      const tgt = Math.max(10, CATS[p.cat].target), ratio = (sim.t - p.arrivedAt) / tgt, c = ratio < .6 ? '#43a047' : ratio < 1 ? '#fdd835' : '#e53935';
      ctx.fillStyle = '#000a'; ctx.fillRect(s.x - 22, s.y + 24, 44, 5); ctx.fillStyle = c; ctx.fillRect(s.x - 22, s.y + 24, 44 * Math.min(1, ratio), 5);
      if (lod !== 'Übersicht') { ctx.fillStyle = c; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(`${Math.round(sim.t - p.arrivedAt)}′`, s.x, s.y - 28); }
    }
  });
  ctx.textAlign = 'left'; ctx.fillStyle = '#9fb3c6'; ctx.font = '13px system-ui';
  ctx.fillText(`${sim.seats.filter(Boolean).length}/10 Plätze belegt`, r.x + 10, r.y + 52);
}

function drawTriage(ctx, sim, r, lod) {
  r.desks.forEach((d, i) => {
    ctx.fillStyle = '#2a4033'; rr(ctx, d.x - 40, d.y + 30, 80, 26, 5); ctx.fill(); ctx.strokeStyle = '#4c7a5a'; ctx.stroke();
    ctx.fillStyle = sim.occ['TR:' + i] ? '#e53935' : '#43a047'; ctx.beginPath(); ctx.arc(d.x + 32, d.y + 43, 5, 0, 7); ctx.fill();
  });
  ctx.fillStyle = '#9fb3c6'; ctx.font = '13px system-ui'; ctx.textAlign = 'left';
  ctx.fillText(`Ersteinschätzung (MTS) · Schlange: ${sim.patients.filter((p) => p.state === 'queue').length}`, r.x + 10, r.y + 52);
  if (lod === 'Detail') { let x = r.x + 12; for (const k of [1, 2, 3, 4, 5]) { ctx.fillStyle = CATS[k].color; ctx.fillRect(x, r.y + r.h - 26, 22, 12); x += 26; } }
}

function drawRadiology(ctx, sim, r, lod) {
  const { ct, xr } = r.slots;
  // CT-Gantry
  ctx.strokeStyle = '#6b5fb0'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(ct.x, ct.y - 20, 42, 0, 7); ctx.stroke();
  ctx.fillStyle = '#2d2850'; rr(ctx, ct.x - 18, ct.y - 20, 36, 110, 5); ctx.fill();
  // Röntgen
  ctx.fillStyle = '#2d2850'; rr(ctx, xr.x - 30, xr.y - 10, 60, 90, 5); ctx.fill(); ctx.strokeStyle = '#6b5fb0'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#c5d3e0'; ctx.font = '700 16px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('CT', ct.x, r.y + 70); ctx.fillText('Röntgen', xr.x, r.y + 70);
  for (const [k, s] of [['ct', ct], ['xr', xr]]) { ctx.fillStyle = sim.occ['RAD:' + k] ? '#e53935' : '#43a047'; ctx.beginPath(); ctx.arc(s.x, r.y + 88, 7, 0, 7); ctx.fill(); }
  ctx.textAlign = 'left'; ctx.fillStyle = '#9fb3c6'; ctx.font = '13px system-ui';
  ctx.fillText(`Befundung ausstehend: ${sim.reports.length}`, r.x + 10, r.y + r.h - 12);
  if (lod !== 'Übersicht') sim.reports.slice(0, 5).forEach((b, i) => { ctx.fillStyle = '#b6a8ff'; ctx.font = '12px system-ui'; ctx.fillText(`${b.label} · ${b.name} · ${Math.max(0, Math.ceil(b.readyAt - sim.t))}′`, r.x + 10, r.y + r.h - 32 - (4 - i) * 0 - i * 15); });
}

export function drawPatient(ctx, sim, p, lod, z, sel) {
  const c = CATS[p.cat], R = 11;
  if (sel?.type === 'patient' && sel.id === p.id) { ctx.strokeStyle = '#7fd1ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, R + 7, 0, 7); ctx.stroke(); }
  // NEWS2-Warnring
  if (p.news.level >= 2) { ctx.strokeStyle = p.news.level === 3 ? '#ff2d20' : '#ff9a1f'; ctx.lineWidth = 3; ctx.globalAlpha = .55 + .45 * Math.sin(performance.now() / 150); ctx.beginPath(); ctx.arc(p.x, p.y, R + 3, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
  ctx.fillStyle = p.triaged ? c.color : '#9aa7b3'; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, 7); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#000b'; ctx.stroke();
  if (p.ambulance) { ctx.fillStyle = '#fff'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✚', p.x, p.y + 4); }
  if (lod !== 'Übersicht') {
    ctx.textAlign = 'center'; ctx.font = '600 11px system-ui'; ctx.fillStyle = '#e8eef4';
    ctx.fillText(`${p.news.total}`, p.x, p.y - R - 4);
  }
  if (lod === 'Detail') {
    ctx.font = '10px system-ui'; ctx.fillStyle = '#c5d3e0'; ctx.fillText(p.name, p.x, p.y + R + 12);
  }
}

export function hitTest(sim, wx, wy, zoom) {
  let best = null, bd = (14 + 6 / zoom) ** 2;
  for (const p of sim.patients) { const d = (p.x - wx) ** 2 + (p.y - wy) ** 2; if (d < bd) { bd = d; best = { type: 'patient', id: p.id }; } }
  if (best) return best;
  const r = sim.layout.rooms.find((r) => wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h);
  return r ? { type: 'room', id: r.id } : null;
}
