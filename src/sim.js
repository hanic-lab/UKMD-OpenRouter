// Simulationskern (UI-unabhängig, deterministisch über Seed testbar).
// Zeiteinheit: Simulationsminuten.
import { CATS, NORMAL, SYMPTOMS, MODALITY, FIRST_NAMES, LAST_NAMES, HOURLY } from './config.js';
import { news2 } from './news2.js';
import { createLayout } from './layout.js';

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const WALK = 250;              // Welteinheiten je Sim-Minute
const START_MIN = 8 * 60;      // Simulationsstart 08:00
const SEV0 = { 1: .9, 2: .6, 3: .35, 4: .15, 5: .05 };

export class Sim {
  constructor({ seed = 42, arrivalScale = 1 } = {}) {
    this.rng = mulberry32(seed);
    this.layout = createLayout();
    this.rooms = Object.fromEntries(this.layout.rooms.map((r) => [r.id, r]));
    this.t = 0; this.nextId = 1; this.arrivalScale = arrivalScale;
    this.patients = []; this.log = [];
    this.occ = {};                                 // Raum-/Slot-Belegung: key -> patientId
    this.seats = Array(10).fill(null);             // Sitzplatz -> patientId
    this.reports = [];                             // ausstehende Befunde {pid, label, readyAt}
    this.stats = { arrived: 0, discharged: 0, admitted: 0, lwbs: 0, escalations: 0, breaches: 0, doorToDoc: [], los: [], byCat: {} };
  }

  // ---------- Hilfsfunktionen ----------
  r() { return this.rng(); }
  between(a, b) { return a + (b - a) * this.r(); }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.r())) * Math.cos(2 * Math.PI * this.r()); }
  pick(arr) { return arr[Math.floor(this.r() * arr.length)]; }
  weighted(items, w) { let x = this.r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < items.length; i++) { x -= w[i]; if (x < 0) return items[i]; } return items.at(-1); }
  get clock() { const m = Math.floor(START_MIN + this.t) % 1440; return { h: Math.floor(m / 60), m: m % 60 }; }
  say(text, level = 'info') { this.log.unshift({ t: this.t, text, level }); if (this.log.length > 250) this.log.pop(); }
  byId(id) { return this.patients.find((p) => p.id === id); }
  label(p) { return `${p.name} (${CATS[p.cat].name}, ${p.symptom.label})`; }

  // ---------- Patientengenerator ----------
  spawn({ symptomKey, cat } = {}) {
    const sym = symptomKey ? SYMPTOMS.find((s) => s.key === symptomKey) : this.weighted(SYMPTOMS, SYMPTOMS.map((s) => s.freq));
    const trueCat = cat || this.weighted([1, 2, 3, 4, 5], sym.mts);
    const age = Math.round(Math.min(98, Math.max(1, sym.key === 'fracture' || sym.key === 'stroke' ? this.between(50, 92) : this.between(4, 90))));
    const frail = age > 70 ? 1 : 0;
    const base = {
      rr: NORMAL.rr + this.gauss() * 1.5, spo2: NORMAL.spo2 - frail * 1.5 + this.gauss() * .6,
      sbp: NORMAL.sbp + frail * 12 + this.gauss() * 10, hr: NORMAL.hr + this.gauss() * 7, temp: NORMAL.temp + this.gauss() * .2,
    };
    const p = {
      id: this.nextId++, name: `${this.pick(FIRST_NAMES)} ${this.pick(LAST_NAMES)}`, age, symptom: sym, trueCat, cat: trueCat,
      ambulance: trueCat === 1, arrivedAt: this.t, firstDocAt: null, step: 0, path: sym.path.map((s) => ({ ...s })),
      sev: Math.min(1, Math.max(0, SEV0[trueCat] + this.between(-.05, .08))), det: .0008 + this.r() ** 2 * .003,
      base, noise: { rr: 0, spo2: 0, sbp: 0, hr: 0, temp: 0 }, o2: false, avpu: 'A',
      x: this.layout.entrance.x, y: this.layout.entrance.y, at: null, route: [], state: 'queue', timer: 0, room: null, seat: null,
      reportAt: 0, afterImaging: false, shockDone: false, triaged: false, maxNews: 0, history: [], histT: -99, outcome: null,
    };
    this.updateVitals(p, 0);
    this.patients.push(p);
    this.stats.arrived++;
    if (trueCat === 1) { p.triaged = true; this.say(`🚑 Rettungsdienst: ${this.label(p)} – Schockraum angefordert`, 'crit'); p.state = 'waiting'; this.goTo(p, { kind: 'corr', x: 60, y: 440 }); }
    else this.say(`Ankunft: ${p.name}, ${age} J., ${sym.label}`);
    return p;
  }

  // ---------- Vitalparameter ----------
  updateVitals(p, dt) {
    const s = p.symptom.sick, treat = p.state === 'treat';
    if (dt > 0) {
      const inShock = p.room && p.room.startsWith('SR');
      if (treat) p.sev = Math.max(.04, p.sev - (inShock ? .02 : .01) * dt);
      else p.sev = Math.min(1, p.sev + p.det * dt * (p.sev > .5 ? 1.4 : 1));
      for (const k of Object.keys(p.noise)) {
        const sigma = { rr: .5, spo2: .35, sbp: 2.2, hr: 1.6, temp: .02 }[k];
        p.noise[k] += (-p.noise[k] / 4) * dt + sigma * Math.sqrt(dt) * this.gauss();
      }
    }
    const lerp = (k) => p.base[k] + (s[k] - p.base[k]) * p.sev + p.noise[k];
    const spo2raw = Math.min(100, lerp('spo2'));
    if (treat && spo2raw < 93) p.o2 = true; else if (p.o2 && p.sev < .3) p.o2 = false;
    const thr = p.symptom.avpuThr;
    p.avpu = p.sev > thr + .25 ? 'U' : p.sev > thr + .15 ? 'P' : p.sev > thr ? 'V' : 'A';
    p.vitals = {
      rr: Math.max(4, lerp('rr')), spo2: Math.min(100, spo2raw + (p.o2 ? 4 : 0)), o2: p.o2,
      sbp: Math.max(50, lerp('sbp')), hr: Math.max(25, lerp('hr')), avpu: p.avpu, temp: lerp('temp'),
    };
    p.news = news2(p.vitals);
    p.maxNews = Math.max(p.maxNews, p.news.total);
    if (this.t - p.histT >= 5) { p.histT = this.t; p.history.push({ t: this.t, news: p.news.total, hr: p.vitals.hr, spo2: p.vitals.spo2 }); if (p.history.length > 60) p.history.shift(); }
  }

  // ---------- Bewegung ----------
  // Route: aus aktuellem Raum zur Tür, in den Flur, zur Zieltür, zum Zielpunkt.
  goTo(p, dest) {
    const L = this.layout, cy = L.corridorY, pts = [];
    const from = p.at ? this.rooms[p.at] : null;
    if (from) { pts.push({ ...from.door }); pts.push({ x: from.door.x, y: cy }); } else if (Math.abs(p.y - cy) > 1) pts.push({ x: p.x, y: cy });
    if (dest.kind === 'room') {
      const r = this.rooms[dest.room];
      pts.push({ x: r.door.x, y: cy }, { ...r.door }, { x: dest.x, y: dest.y }); p.at = r.id;
    } else if (dest.kind === 'exit') { pts.push({ x: dest.x, y: cy }); p.at = null; }
    else { pts.push({ x: dest.x, y: cy }, { x: dest.x, y: dest.y }); p.at = null; }
    p.route = pts;
  }

  move(p, dt) {
    let d = WALK * dt;
    while (d > 0 && p.route.length) {
      const n = p.route[0], dx = n.x - p.x, dy = n.y - p.y, dist = Math.hypot(dx, dy);
      if (dist <= d) { p.x = n.x; p.y = n.y; d -= dist; p.route.shift(); }
      else { p.x += (dx / dist) * d; p.y += (dy / dist) * d; d = 0; }
    }
  }

  // ---------- Ressourcen ----------
  freeKeys(kind) { return kind === 'exam' ? this.layout.rooms.filter((r) => r.kind === 'exam').map((r) => r.id).filter((id) => !this.occ[id]) : []; }
  freeRoomOfKind(kind) { return this.layout.rooms.find((r) => r.kind === kind && !this.occ[r.id]); }
  release(p) {
    if (p.key) { delete this.occ[p.key]; p.key = null; }
    if (p.seat !== null) { this.seats[p.seat] = null; p.seat = null; }
    p.room = null;
  }

  seatOrOverflow(p) {
    const wb = this.rooms.WB, i = this.seats.indexOf(null);
    if (i >= 0) { this.seats[i] = p.id; p.seat = i; p.overflow = null; this.goTo(p, { kind: 'room', room: 'WB', ...wb.seats[i] }); }
    else {
      const used = new Set(this.patients.filter((q) => q.overflow != null).map((q) => q.overflow));
      let k = 0; while (used.has(k)) k++;
      p.overflow = k; const s = this.layout.overflowSpot(k); this.goTo(p, { kind: 'corr', ...s });
    }
    p.state = 'waiting';
  }

  startTreatment(p, key, room, minutes) { p.state = 'treat'; p.timer = minutes; p.key = key; p.room = room; }

  // ---------- Hauptschritt ----------
  step(dt) {
    this.t += dt;
    const lam = (9 * this.arrivalScale * HOURLY[this.clock.h]) / 60;
    if (this.r() < 1 - Math.exp(-lam * dt)) this.spawn();
    for (const p of this.patients) { this.updateVitals(p, dt); this.move(p, dt); this.advance(p, dt); }
    this.manageTriageQueue();
    this.reevaluate();
    this.dispatch();
    this.reports = this.reports.filter((x) => x.readyAt > this.t);
    this.patients = this.patients.filter((p) => !p.gone);
  }

  advance(p, dt) {
    const arrived = p.route.length === 0;
    if (p.state === 'treat' && arrived) {
      p.timer -= dt;
      if (p.timer <= 0) this.finishTreatment(p);
    } else if (p.state === 'triage') {
      p.timer -= dt; if (p.timer <= 0) this.finishTriage(p);
    } else if (p.state === 'toRoom' && arrived) {
      const k = p.target;
      if (k.kind === 'triage') { this.startTreatment(p, k.key, 'TR', k.minutes); p.state = 'triage'; p.timer = k.minutes; }
      else {
        this.startTreatment(p, k.key, k.room, k.minutes);
        if (!p.firstDocAt && k.counts) { p.firstDocAt = this.t; const w = this.t - p.arrivedAt; this.stats.doorToDoc.push({ cat: p.cat, w }); if (w > CATS[p.cat].target) { this.stats.breaches++; } }
      }
    } else if (p.state === 'leaving' && arrived) { p.gone = true; }
    else if (p.state === 'waiting' && !p.firstDocAt && p.cat >= 4 && this.t - p.arrivedAt > CATS[p.cat].target * 2 && this.r() < .0015 * dt) {
      this.say(`${p.name} hat die Notaufnahme ohne Behandlung verlassen (LWBS)`, 'warn');
      this.stats.lwbs++; this.release(p); p.outcome = 'lwbs'; p.state = 'leaving'; this.goTo(p, { kind: 'exit', ...this.layout.entrance });
    }
  }

  manageTriageQueue() {
    const queue = this.patients.filter((p) => p.state === 'queue').sort((a, b) => a.arrivedAt - b.arrivedAt);
    queue.forEach((p, i) => { const s = this.layout.triageQueueSpot(i); if (p.qi !== i) { p.qi = i; this.goTo(p, { kind: 'room', room: 'TR', ...s }); } });
    // Schalter vergeben
    this.rooms.TR.desks.forEach((d, i) => {
      const key = 'TR:' + i; if (this.occ[key]) return;
      const p = queue.find((q) => q.route.length === 0 && !q.target?.key);
      if (!p) return;
      this.occ[key] = p.id; p.qi = null; p.state = 'toRoom';
      p.target = { kind: 'triage', key, minutes: this.between(3, 6) };
      this.goTo(p, { kind: 'room', room: 'TR', ...d });
    });
  }

  finishTriage(p) {
    delete this.occ[p.key]; p.key = null; p.room = null; p.target = null;
    // Ersteinschätzung: ~12 % Fehleinschätzung um eine Stufe, NEWS2 korrigiert nach oben
    let c = p.trueCat;
    if (this.r() < .12) c = Math.min(5, Math.max(1, c + (this.r() < .6 ? 1 : -1)));
    if (p.news.total >= 7) c = 1; else if (p.news.total >= 5) c = Math.min(c, 2);
    p.cat = c; p.triaged = true;
    this.say(`Triage: ${p.name} → ${CATS[c].name} (NEWS2 ${p.news.total})`, c <= 2 ? 'warn' : 'info');
    this.seatOrOverflow(p);
  }

  finishTreatment(p) {
    const key = p.key, room = p.room; this.release(p);
    if (room && room.startsWith('SR')) { p.shockDone = true; p.cat = Math.max(p.cat, 2); this.say(`${p.name} im Schockraum stabilisiert`, 'ok'); if (p.path[p.step]?.k === 'exam') p.step++; }
    else if (key?.startsWith('RAD')) {
      const kind = key.split(':')[1], m = MODALITY[kind], rep = this.between(...m.rep);
      p.reportAt = this.t + rep; p.afterImaging = true;
      this.reports.push({ pid: p.id, name: p.name, label: m.label, readyAt: p.reportAt });
      p.step++;
    } else if (room && room !== 'TR') { p.step++; p.afterImaging = false; }
    if (p.step >= p.path.length) return this.discharge(p);
    this.seatOrOverflow(p);
  }

  discharge(p) {
    const admit = this.r() < p.symptom.admit + (p.shockDone ? .1 : 0);
    p.outcome = admit ? 'admit' : 'discharge';
    admit ? this.stats.admitted++ : this.stats.discharged++;
    this.stats.los.push(this.t - p.arrivedAt);
    this.say(`${p.name}: ${admit ? 'stationäre Aufnahme' : 'Entlassung'} (${Math.round(this.t - p.arrivedAt)} min)`, 'ok');
    p.state = 'leaving'; this.goTo(p, { kind: 'exit', ...(admit ? this.layout.wardExit : this.layout.entrance) });
  }

  // Re-Triage anhand NEWS2 für wartende Patienten
  reevaluate() {
    for (const p of this.patients) {
      if (p.state !== 'waiting' || !p.triaged) continue;
      const want = p.news.total >= 7 ? 1 : p.news.total >= 5 ? 2 : p.cat;
      if (want < p.cat) {
        this.say(`⚠ ${p.name}: NEWS2 ${p.news.total} – Hochstufung ${CATS[p.cat].name} → ${CATS[want].name}`, 'crit');
        p.cat = want; this.stats.escalations++;
      }
    }
  }

  // Zuteilung freier Räume nach Priorität (Triage-Kategorie, dann Wartezeit relativ zur Zielzeit)
  dispatch() {
    const ready = this.patients.filter((p) => p.state === 'waiting' && p.route.length === 0)
      .sort((a, b) => a.cat - b.cat || ((this.t - b.arrivedAt) / (CATS[b.cat].target + 5)) - ((this.t - a.arrivedAt) / (CATS[a.cat].target + 5)));
    for (const p of ready) {
      const step = p.path[p.step];
      const needsShock = (p.cat === 1 && !p.shockDone) || (p.news.total >= 7 && !p.shockDone);
      if (needsShock) {
        const sr = this.freeRoomOfKind('shock');
        if (sr) { this.assign(p, sr.id, sr.id, sr, this.between(30, 60), true); continue; }
        if (p.cat === 1 || !step) continue;
      }
      if (!step) continue;
      if (step.k === 'exam' || step.k === 'wound') {
        if (p.afterImaging && this.t < p.reportAt) continue;           // Befund steht noch aus
        const r = this.freeRoomOfKind(step.k);
        if (r) this.assign(p, r.id, r.id, r, this.between(...step.d), true);
      } else {
        const slotKey = 'RAD:' + step.k; if (this.occ[slotKey]) continue;
        const m = MODALITY[step.k]; this.assign(p, slotKey, 'RAD', this.rooms.RAD.slots[step.k], this.between(...m.d), false);
      }
    }
  }

  assign(p, key, roomId, spot, minutes, counts) {
    this.occ[key] = p.id;
    if (p.seat !== null) { this.seats[p.seat] = null; p.seat = null; }
    p.overflow = null; p.key = key; p.state = 'toRoom'; p.target = { kind: 'room', key, room: roomId, minutes, counts };
    p.room = roomId;
    this.goTo(p, { kind: 'room', room: roomId, x: spot.x ?? spot.spot?.x, y: spot.y ?? spot.spot?.y });
  }

  // ---------- Kennzahlen ----------
  metrics() {
    const L = this.layout.rooms, occ = (kind) => L.filter((r) => r.kind === kind).map((r) => !!this.occ[r.id]);
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const inside = this.patients.filter((p) => !p.gone && p.state !== 'leaving');
    const byCat = {}; for (const p of inside) byCat[p.cat] = (byCat[p.cat] || 0) + 1;
    return {
      ...this.stats,
      inside: inside.length, byCat, seatsUsed: this.seats.filter(Boolean).length, overflow: this.patients.filter((p) => p.overflow != null && p.state === 'waiting').length,
      exam: occ('exam'), wound: occ('wound'), shock: occ('shock'),
      ct: !!this.occ['RAD:ct'], xr: !!this.occ['RAD:xr'], reports: this.reports.length,
      doorToDoc: avg(this.stats.doorToDoc.map((x) => x.w)), dtdN: this.stats.doorToDoc.length, los: avg(this.stats.los),
    };
  }

  fastForward(minutes, step = 0.25) { for (let i = 0; i < minutes / step; i++) this.step(step); }
}
