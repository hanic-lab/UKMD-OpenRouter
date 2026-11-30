# ZNA-Simulator – Notaufnahme (Top-Down)

Browser-Simulation einer Notaufnahme. Keine Abhängigkeiten, kein Build-Schritt.

```bash
npm start        # http://localhost:8080  (PORT=... möglich)
npm test         # NEWS2, Layout-Kapazitäten, Simulations-Invarianten
```
Hinweis: Node-ESM-Tests laufen nicht, wenn der Projektpfad `\` enthält (wie der aktuelle WSL-Workspace-Pfad). Dann das Projekt in einen normalen Pfad kopieren.

## Architektur
- `src/sim.js` – Simulationskern (UI-frei, seedbar, Zeit in Sim-Minuten): Generator, Pfade, Ressourcen, Re-Triage
- `src/news2.js` – NEWS2-Engine (RCP 2017, SpO₂-Skala 1)
- `src/config.js` – Manchester-Triage-Kategorien/Zielzeiten, Leitsymptome & Behandlungspfade
- `src/layout.js` – Grundriss: U1–U7, W1–W4, SR1–SR2, Radiologie (CT + Röntgen), Triage (2 Schalter), Wartebereich (10 Plätze)
- `src/render.js` – Canvas 2D, Kamera (Pan/Zoom), 3 Detailstufen (Übersicht/Bereich/Detail)
- `src/main.js` – Eingaben, Panels, Spielschleife

## Logik
- Ankünfte: Poisson-Prozess mit Tageszeitprofil; Rot kommt per Rettungsdienst direkt in den Schockraum
- Pfad: Anmeldung/Triage → Wartebereich → Untersuchung/Wunde → Radiologie (Untersuchung + Befundungszeit) → Rückkehr → Entlassung oder stationäre Aufnahme
- Vitalwerte driften zwischen Basis- und Krankheitswerten (Schweregrad), Ornstein-Uhlenbeck-Rauschen; Behandlung stabilisiert, Warten verschlechtert
- NEWS2 laufend; ≥5 → mindestens Orange, ≥7 → Rot + Schockraum; Triage-Fehleinschätzung ~12 %
- Priorisierung: Kategorie, dann Wartezeit relativ zur MTS-Zielzeit; LWBS bei Grün/Blau
