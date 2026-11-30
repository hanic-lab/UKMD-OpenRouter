// NEWS2 (Royal College of Physicians, 2017), SpO2-Skala 1.
const inRange = (x, lo, hi) => x >= lo && x <= hi;

export function scoreRR(rr) { return rr <= 8 ? 3 : rr <= 11 ? 1 : rr <= 20 ? 0 : rr <= 24 ? 2 : 3; }
export function scoreSpO2(s) { return s <= 91 ? 3 : s <= 93 ? 2 : s <= 95 ? 1 : 0; }
export function scoreO2(onO2) { return onO2 ? 2 : 0; }
export function scoreSBP(s) { return s <= 90 ? 3 : s <= 100 ? 2 : s <= 110 ? 1 : s <= 219 ? 0 : 3; }
export function scoreHR(h) { return h <= 40 ? 3 : h <= 50 ? 1 : h <= 90 ? 0 : h <= 110 ? 1 : h <= 130 ? 2 : 3; }
export function scoreAVPU(a) { return a === 'A' ? 0 : 3; }
export function scoreTemp(t) { return t <= 35.0 ? 3 : t <= 36.0 ? 1 : t <= 38.0 ? 0 : t <= 39.0 ? 1 : 2; }

/** v: {rr, spo2, o2, sbp, hr, avpu, temp}. Werte werden wie auf dem Chart gerundet (Temp 1 Nachkommastelle). */
export function news2(v) {
  const parts = {
    rr: scoreRR(Math.round(v.rr)),
    spo2: scoreSpO2(Math.round(v.spo2)),
    o2: scoreO2(v.o2),
    sbp: scoreSBP(Math.round(v.sbp)),
    hr: scoreHR(Math.round(v.hr)),
    avpu: scoreAVPU(v.avpu),
    temp: scoreTemp(Math.round(v.temp * 10) / 10),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  const red = Object.values(parts).some((x) => x === 3);
  let risk = 'niedrig', level = 0;
  if (total >= 7) { risk = 'hoch'; level = 3; }
  else if (total >= 5) { risk = 'mittel'; level = 2; }
  else if (red) { risk = 'niedrig-mittel'; level = 1; }
  return { total, parts, red, risk, level };
}
