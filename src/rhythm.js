const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

export const RHYTHM_LEVELS = [
  {
    id: "r1", bpm: 84, beats: 4, slotsPerBeat: 1, questions: 8,
    names: { fr: "Temps pleins", en: "Quarter notes", es: "Negras", de: "Viertelnoten" },
    descriptions: {
      fr: "4 temps, un coup par temps.",
      en: "4 beats, one hit per beat.",
      es: "4 tiempos, un golpe por tiempo.",
      de: "4 Schläge, ein Ton pro Schlag.",
    },
    makePattern: () => [0, 1, 2, 3],
  },
  {
    id: "r2", bpm: 96, beats: 4, slotsPerBeat: 2, questions: 8,
    names: { fr: "Croches", en: "Eighth notes", es: "Corcheas", de: "Achtelnoten" },
    descriptions: {
      fr: "Deux coups par temps.",
      en: "Two hits per beat.",
      es: "Dos golpes por tiempo.",
      de: "Zwei Töne pro Schlag.",
    },
    makePattern: () => [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
  },
  {
    id: "r3", bpm: 104, beats: 4, slotsPerBeat: 2, questions: 8,
    names: { fr: "Syncope", en: "Syncopation", es: "Síncopa", de: "Synkope" },
    descriptions: {
      fr: "Des coups sur les contre-temps.",
      en: "Hits on the off-beats.",
      es: "Golpes en los contratiempos.",
      de: "Töne auf den Nebenzeiten.",
    },
    makePattern: () => {
      const pool = [
        [0, 0.5, 1.5, 2, 2.5, 3.5],
        [0, 1.5, 2, 3],
        [0, 0.5, 1, 2.5, 3],
        [0, 1, 1.5, 2, 3.5],
      ];
      return pool[randInt(0, pool.length - 1)];
    },
  },
  {
    id: "r4", bpm: 116, beats: 4, slotsPerBeat: 4, questions: 8,
    names: { fr: "Seizièmes", en: "Sixteenth notes", es: "Semicorcheas", de: "Sechzehntel" },
    descriptions: {
      fr: "Jusqu'à quatre coups par temps, tempo vif.",
      en: "Up to four hits per beat, brisk tempo.",
      es: "Hasta cuatro golpes por tiempo, tempo vivo.",
      de: "Bis zu vier Töne pro Schlag, flottes Tempo.",
    },
    makePattern: () => {
      const onsets = [0, 1, 2, 3];
      for (let s = 1; s < 16; s++) {
        if (s % 4 !== 0 && Math.random() < 0.45) onsets.push(s / 4);
      }
      return onsets.sort((a, b) => a - b);
    },
  },
];

export const scoreTaps = (expectedSec, tapsSec, tolSec = 0.12) => {
  const total = expectedSec.length;
  const n = Math.min(tapsSec.length, total);
  const diffs = [];
  for (let i = 0; i < n; i++) diffs.push(tapsSec[i] - expectedSec[i]);
  const sorted = diffs.slice().sort((a, b) => a - b);
  const offset = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  let correct = 0;
  for (let i = 0; i < total; i++) {
    if (i < tapsSec.length && Math.abs(tapsSec[i] - expectedSec[i] - offset) <= tolSec) correct++;
  }
  return { correct, total };
};
