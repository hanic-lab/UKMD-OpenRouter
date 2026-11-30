import test from 'node:test';
import assert from 'node:assert/strict';
import { news2 } from '../src/news2.js';
import { Sim } from '../src/sim.js';
import { createLayout } from '../src/layout.js';

const normal = { rr: 16, spo2: 97, o2: false, sbp: 125, hr: 70, avpu: 'A', temp: 36.8 };

test('NEWS2 Normalwerte = 0', () => assert.equal(news2(normal).total, 0));
test('NEWS2 Maximalfall', () => {
  const r = news2({ rr: 30, spo2: 88, o2: true, sbp: 85, hr: 135, avpu: 'U', temp: 34.5 });
  assert.equal(r.total, 3 + 3 + 2 + 3 + 3 + 3 + 3); assert.equal(r.risk, 'hoch');
});
test('NEWS2 Einzelparameter 3 => niedrig-mittel', () => {
  const r = news2({ ...normal, rr: 7 }); assert.equal(r.total, 3); assert.equal(r.level, 1);
});
test('NEWS2 Grenzwerte', () => {
  assert.equal(news2({ ...normal, spo2: 95 }).parts.spo2, 1);
  assert.equal(news2({ ...normal, sbp: 220 }).parts.sbp, 3);
  assert.equal(news2({ ...normal, temp: 38.1 }).parts.temp, 1);
  assert.equal(news2({ ...normal, hr: 111 }).parts.hr, 2);
});
test('Layout: exakte Kapazitäten', () => {
  const L = createLayout(), n = (k) => L.rooms.filter((r) => r.kind === k).length;
  assert.equal(n('exam'), 7); assert.equal(n('wound'), 4); assert.equal(n('shock'), 2);
  assert.equal(n('radiology'), 1); assert.equal(n('triage'), 1);
  assert.equal(L.rooms.find((r) => r.kind === 'waiting').seats.length, 10);
});
test('Simulation läuft stabil, Invarianten gelten', () => {
  const s = new Sim({ seed: 7, arrivalScale: 1.5 });
  for (let i = 0; i < 24 * 60 * 4; i++) {
    s.step(0.25);
    const keys = Object.values(s.occ);
    assert.equal(new Set(keys).size, keys.length, 'Raum doppelt belegt');
    const seats = s.seats.filter(Boolean); assert.equal(new Set(seats).size, seats.length);
    for (const p of s.patients) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.news.total));
  }
  const m = s.metrics();
  assert.ok(m.arrived > 50); assert.ok(m.discharged + m.admitted > 20);
});
test('Reproduzierbar mit Seed', () => {
  const a = new Sim({ seed: 3 }), b = new Sim({ seed: 3 }); a.fastForward(300); b.fastForward(300);
  assert.equal(a.stats.arrived, b.stats.arrived);
});
test('Rot-Patient geht in Schockraum', () => {
  const s = new Sim({ seed: 1 }); const p = s.spawn({ symptomKey: 'trauma', cat: 1 });
  s.fastForward(8); assert.ok(p.room?.startsWith('SR') || p.state === 'treat');
});
