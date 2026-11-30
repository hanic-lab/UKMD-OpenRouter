// Statischer Grundriss in Weltkoordinaten (1600 x 1000). Top-down, Flur in der Mitte.
export const W = 1600, H = 1000, CORRIDOR_Y = 500;

export function createLayout() {
  const rooms = [];
  const add = (r) => { rooms.push(r); return r; };

  // Wartebereich: 10 Sitzplätze (2 Reihen à 5)
  const seats = [];
  for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) seats.push({ x: 70 + i * 80, y: row ? 290 : 150 });
  add({ id: 'WB', kind: 'waiting', name: 'Wartebereich', x: 20, y: 40, w: 420, h: 360, door: { x: 230, y: 400 }, seats });

  // Untersuchungsräume U1–U7
  for (let i = 0; i < 7; i++) {
    const x = 460 + i * 160;
    add({ id: 'U' + (i + 1), kind: 'exam', name: 'U' + (i + 1), x, y: 40, w: 150, h: 360, door: { x: x + 75, y: 400 }, spot: { x: x + 75, y: 210 } });
  }

  // Anmeldung / Triage mit 2 Schaltern
  add({ id: 'TR', kind: 'triage', name: 'Anmeldung / Triage', x: 20, y: 600, w: 330, h: 360, door: { x: 185, y: 600 }, desks: [{ x: 100, y: 760 }, { x: 270, y: 760 }] });

  // Wundversorgung W1–W4
  for (let i = 0; i < 4; i++) {
    const x = 370 + i * 160;
    add({ id: 'W' + (i + 1), kind: 'wound', name: 'W' + (i + 1), x, y: 600, w: 150, h: 360, door: { x: x + 75, y: 600 }, spot: { x: x + 75, y: 780 } });
  }

  // Radiologie: CT links, Röntgen rechts
  add({ id: 'RAD', kind: 'radiology', name: 'Radiologie', x: 1020, y: 600, w: 300, h: 360, door: { x: 1170, y: 600 }, slots: { ct: { x: 1095, y: 780 }, xr: { x: 1245, y: 780 } } });

  // Schockräume SR1–SR2
  for (let i = 0; i < 2; i++) {
    const x = 1340 + i * 130;
    add({ id: 'SR' + (i + 1), kind: 'shock', name: 'SR' + (i + 1), x, y: 600, w: 120, h: 360, door: { x: x + 60, y: 600 }, spot: { x: x + 60, y: 780 } });
  }

  return {
    W, H, corridorY: CORRIDOR_Y, rooms,
    entrance: { x: -30, y: CORRIDOR_Y },
    wardExit: { x: W + 30, y: CORRIDOR_Y },
    triageQueueSpot: (i) => ({ x: 50 + (i % 12) * 26, y: 560 + Math.floor(i / 12) * 22 }),
    overflowSpot: (i) => ({ x: 60 + (i % 14) * 26, y: 425 + Math.floor(i / 14) * 22 }),
    radQueueSpot: (i) => ({ x: 1040 + (i % 10) * 26, y: 560 + Math.floor(i / 10) * 22 }),
  };
}
