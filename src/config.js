// Manchester-Triage-System: Kategorien, Zielzeiten bis Arztkontakt (min)
export const CATS = {
  1: { name: 'Rot', label: 'Sofort', color: '#e53935', target: 0 },
  2: { name: 'Orange', label: 'Sehr dringend', color: '#fb8c00', target: 10 },
  3: { name: 'Gelb', label: 'Dringend', color: '#fdd835', target: 60 },
  4: { name: 'Grün', label: 'Normal', color: '#43a047', target: 120 },
  5: { name: 'Blau', label: 'Nicht dringend', color: '#1e88e5', target: 240 },
};

export const NORMAL = { rr: 16, spo2: 97.5, sbp: 125, hr: 75, temp: 36.8 };
export const GENERIC_SICK = { rr: 30, spo2: 88, sbp: 85, hr: 130, temp: 38.5 };

// Bildgebung: Untersuchungsdauer und Befundungszeit (min)
export const MODALITY = {
  ct: { label: 'CT', d: [10, 18], rep: [20, 40] },
  xr: { label: 'Röntgen', d: [5, 10], rep: [10, 25] },
};

const S = (k, a, b) => ({ k, d: [a, b] });
const CT = () => ({ k: 'ct' }), XR = () => ({ k: 'xr' });

// mts = Verteilung der Triage-Kategorien [Rot, Orange, Gelb, Grün, Blau]
// path = Behandlungspfad nach Triage; sick = Vitalwerte bei maximaler Verschlechterung
export const SYMPTOMS = [
  { key: 'chest', label: 'Brustschmerz', freq: 12, mts: [.04, .3, .4, .2, .06], path: [S('exam', 20, 35), XR(), S('exam', 15, 30)], admit: .55, sick: { rr: 26, spo2: 92, sbp: 90, hr: 120, temp: 37.2 }, avpuThr: .75 },
  { key: 'dyspnea', label: 'Atemnot', freq: 9, mts: [.1, .3, .35, .2, .05], path: [S('exam', 20, 35), XR(), S('exam', 15, 30)], admit: .5, sick: { rr: 32, spo2: 86, sbp: 105, hr: 125, temp: 38.0 }, avpuThr: .7 },
  { key: 'stroke', label: 'Schlaganfall-Verdacht', freq: 4, mts: [.1, .45, .35, .1, 0], path: [S('exam', 15, 25), CT(), S('exam', 20, 35)], admit: .85, sick: { rr: 22, spo2: 93, sbp: 195, hr: 100, temp: 37.0 }, avpuThr: .35 },
  { key: 'trauma', label: 'Polytrauma', freq: 2, mts: [.5, .4, .1, 0, 0], path: [S('exam', 20, 30), CT(), S('exam', 30, 50)], admit: .9, sick: { rr: 30, spo2: 88, sbp: 80, hr: 135, temp: 35.3 }, avpuThr: .5 },
  { key: 'arrest', label: 'Kreislaufstillstand (ROSC)', freq: 1, mts: [1, 0, 0, 0, 0], path: [S('exam', 40, 70)], admit: .85, sick: { rr: 8, spo2: 82, sbp: 75, hr: 140, temp: 35.2 }, avpuThr: .3 },
  { key: 'sepsis', label: 'Fieber / Sepsisverdacht', freq: 8, mts: [.05, .25, .4, .25, .05], path: [S('exam', 25, 40), XR(), S('exam', 15, 30)], admit: .7, sick: { rr: 26, spo2: 91, sbp: 85, hr: 125, temp: 39.6 }, avpuThr: .55 },
  { key: 'fracture', label: 'Sturz / Fraktur-Verdacht', freq: 16, mts: [0, .05, .35, .45, .15], path: [S('exam', 10, 20), XR(), S('wound', 20, 40)], admit: .15, sick: { rr: 20, spo2: 95, sbp: 105, hr: 105, temp: 36.5 }, avpuThr: .9 },
  { key: 'laceration', label: 'Platzwunde', freq: 14, mts: [0, .05, .25, .5, .2], path: [S('wound', 20, 35)], admit: 0, sick: { rr: 20, spo2: 96, sbp: 100, hr: 110, temp: 36.8 }, avpuThr: .95 },
  { key: 'abdomen', label: 'Bauchschmerzen', freq: 12, mts: [0, .1, .35, .4, .15], path: [S('exam', 15, 30), CT(), S('exam', 10, 25)], admit: .4, sick: { rr: 24, spo2: 94, sbp: 95, hr: 118, temp: 38.4 }, avpuThr: .8 },
  { key: 'head', label: 'Kopfverletzung', freq: 7, mts: [.02, .18, .4, .3, .1], path: [S('exam', 10, 20), CT(), S('exam', 10, 20)], admit: .15, sick: { rr: 22, spo2: 94, sbp: 160, hr: 55, temp: 36.6 }, avpuThr: .45 },
  { key: 'burn', label: 'Verbrennung', freq: 3, mts: [.02, .15, .3, .4, .13], path: [S('wound', 25, 45)], admit: .15, sick: { rr: 24, spo2: 94, sbp: 100, hr: 115, temp: 37.0 }, avpuThr: .85 },
  { key: 'infect', label: 'Infekt / Rückenschmerz', freq: 18, mts: [0, 0, .1, .5, .4], path: [S('exam', 10, 25)], admit: .02, sick: { rr: 22, spo2: 94, sbp: 105, hr: 105, temp: 38.8 }, avpuThr: .95 },
  { key: 'allergy', label: 'Allergische Reaktion', freq: 3, mts: [.1, .4, .3, .15, .05], path: [S('exam', 15, 30)], admit: .2, sick: { rr: 28, spo2: 90, sbp: 80, hr: 130, temp: 37.0 }, avpuThr: .75 },
  { key: 'intox', label: 'Intoxikation', freq: 5, mts: [.05, .25, .4, .25, .05], path: [S('exam', 20, 40), S('exam', 20, 40)], admit: .35, sick: { rr: 10, spo2: 91, sbp: 90, hr: 55, temp: 35.5 }, avpuThr: .4 },
];

export const FIRST_NAMES = ['Anna', 'Lukas', 'Maria', 'Jan', 'Sophie', 'Tim', 'Laura', 'Paul', 'Emma', 'Felix', 'Hannah', 'Jonas', 'Lena', 'Max', 'Greta', 'Karl', 'Ingrid', 'Hans', 'Elke', 'Jürgen', 'Fatma', 'Murat', 'Olga', 'Piotr', 'Mia', 'Noah'];
export const LAST_NAMES = ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Hoffmann', 'Schulz', 'Koch', 'Richter', 'Klein', 'Wolf', 'Neumann', 'Yilmaz', 'Kowalski', 'Braun', 'Krüger', 'Lange'];

// Tageszeit-Faktor für die Ankunftsrate (Index = Stunde)
export const HOURLY = [.35, .3, .3, .3, .3, .4, .6, .8, 1, 1.3, 1.4, 1.3, 1.2, 1.1, 1.1, 1.1, 1.2, 1.4, 1.5, 1.4, 1.2, 1, .7, .5];
