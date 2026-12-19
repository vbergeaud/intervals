import test from "node:test";
import assert from "node:assert/strict";
import { midiToFreq } from "../src/pitch.js";
import { scoreFromCents, scoreMelody, segmentNotes } from "../src/singAnalysis.js";

function framesForNotes(notes, { frameMs = 50, noteMs = 600, gapMs = 250 } = {}) {
  const frames = [];
  let time = 0;
  for (const note of notes) {
    const end = time + (note.duration ?? noteMs);
    while (time < end) {
      frames.push({ time, freq: midiToFreq(note.midi + (note.cents ?? 0) / 100) });
      time += frameMs;
    }
    const silenceEnd = time + (note.gap ?? gapMs);
    while (time < silenceEnd) {
      frames.push({ time, freq: null });
      time += frameMs;
    }
  }
  return frames;
}

test("segmente des notes séparées par des silences", () => {
  const frames = framesForNotes([{ midi: 60 }, { midi: 64 }, { midi: 67 }]);
  const segments = segmentNotes(frames);
  assert.equal(segments.length, 3);
  assert.deepEqual(segments.map((segment) => Math.round(segment.midi)), [60, 64, 67]);
});

test("segmente un changement de hauteur stable sans silence", () => {
  const frames = framesForNotes([{ midi: 60, gap: 0 }, { midi: 67, gap: 0 }], { frameMs: 20 });
  const segments = segmentNotes(frames);
  assert.equal(segments.length, 2);
  assert.deepEqual(segments.map((segment) => Math.round(segment.midi)), [60, 67]);
});

test("sépare deux répétitions de la même note", () => {
  const frames = framesForNotes([{ midi: 60 }, { midi: 60 }]);
  assert.equal(segmentNotes(frames).length, 2);
});

test("ignore les brèves parasites et les silences", () => {
  const frames = framesForNotes([
    { midi: 60 },
    { midi: 72, duration: 100 },
    { midi: 64 },
  ]);
  const segments = segmentNotes(frames);
  assert.equal(segments.length, 2);
  assert.deepEqual(segments.map((segment) => Math.round(segment.midi)), [60, 64]);
});

test("attribue 100 aux deux critères pour une mélodie juste", () => {
  const targets = [60, 64, 67];
  const result = scoreMelody(framesForNotes(targets.map((midi) => ({ midi }))), targets);
  assert.equal(result.detectedCount, 3);
  assert.equal(result.noteScore, 100);
  assert.equal(result.intervalScore, 100);
  assert.equal(result.noteCorrect, 3);
  assert.equal(result.intervalCorrect, 2);
});

test("distingue un décalage global des intervalles", () => {
  const targets = [60, 64, 67];
  const frames = framesForNotes(targets.map((midi) => ({ midi, cents: 100 })));
  const result = scoreMelody(frames, targets);
  assert.equal(result.noteScore, 75);
  assert.equal(result.intervalScore, 100);
  assert.deepEqual(result.intervals.map((interval) => interval.cents), [0, 0]);
});

test("évalue séparément une note fausse et les intervalles modifiés", () => {
  const targets = [60, 64, 67];
  const frames = framesForNotes([{ midi: 60 }, { midi: 65 }, { midi: 67 }]);
  const result = scoreMelody(frames, targets);
  assert.equal(result.noteScore, 92);
  assert.equal(result.intervalScore, 75);
  assert.deepEqual(result.intervals.map((interval) => interval.cents), [100, -100]);
});

test("pénalise une note manquante et les intervalles incomplets", () => {
  const targets = [60, 64, 67];
  const frames = framesForNotes([{ midi: 60 }, { midi: 64 }]);
  const result = scoreMelody(frames, targets);
  assert.equal(result.detectedCount, 2);
  assert.equal(result.notes[2].detectedMidi, null);
  assert.equal(result.noteScore, 67);
  assert.equal(result.intervalScore, 50);
  assert.equal(result.intervals[1].detectedSemitones, null);
});

test("repère une note en trop sans décaler les autres", () => {
  const targets = [60, 64, 67];
  const frames = framesForNotes([{ midi: 60 }, { midi: 62 }, { midi: 64 }, { midi: 67 }]);
  const result = scoreMelody(frames, targets);
  assert.equal(result.detectedCount, 4);
  assert.equal(result.extraCount, 1);
  assert.equal(result.noteScore, 90);
  assert.equal(result.intervalScore, 100);
});

test("borne le score de justesse selon l'écart en cents", () => {
  assert.equal(scoreFromCents(0), 100);
  assert.equal(scoreFromCents(-50), 100);
  assert.equal(scoreFromCents(100), 75);
  assert.equal(scoreFromCents(-250), 0);
  assert.equal(scoreFromCents(null), 0);
});
