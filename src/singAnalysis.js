import { freqToMidi } from "./pitch.js";

export const TOLERANCE_CENTS = 50;

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const appendFrame = (segment, time, freq, midi) => {
  segment.end = time;
  segment.freqs.push(freq);
  segment.midis.push(midi);
};

export function segmentNotes(frames, options = {}) {
  const silenceMs = options.silenceMs ?? 140;
  const transitionMs = options.transitionMs ?? 100;
  const minNoteMs = options.minNoteMs ?? 180;
  const pitchChangeCents = options.pitchChangeCents ?? 70;
  const segments = [];
  let current = null;
  let candidate = null;

  const finishCurrent = () => {
    if (current && current.midis.length >= 3 && current.end - current.start >= minNoteMs) {
      segments.push({
        start: current.start,
        end: current.end,
        midi: median(current.midis),
        freq: median(current.freqs),
      });
    }
    current = null;
    candidate = null;
  };

  for (const frame of frames) {
    const { time, freq } = frame;
    if (!Number.isFinite(freq) || freq <= 0) {
      candidate = null;
      if (current && time - current.end > silenceMs) finishCurrent();
      continue;
    }

    const midi = freqToMidi(freq);
    if (!current) {
      current = { start: time, end: time, freqs: [], midis: [] };
      appendFrame(current, time, freq, midi);
      continue;
    }

    if (time - current.end > silenceMs) {
      finishCurrent();
      current = { start: time, end: time, freqs: [], midis: [] };
      appendFrame(current, time, freq, midi);
      continue;
    }

    if (Math.abs(midi - median(current.midis)) * 100 <= pitchChangeCents) {
      appendFrame(current, time, freq, midi);
      candidate = null;
      continue;
    }

    if (!candidate || Math.abs(midi - median(candidate.midis)) * 100 > pitchChangeCents) {
      candidate = { start: time, end: time, freqs: [], midis: [] };
    }
    appendFrame(candidate, time, freq, midi);

    if (time - candidate.start >= transitionMs && candidate.midis.length >= 3) {
      const next = candidate;
      finishCurrent();
      current = next;
      candidate = null;
    }
  }

  finishCurrent();
  return segments;
}

export const scoreFromCents = (cents) => {
  if (!Number.isFinite(cents)) return 0;
  const error = Math.abs(cents);
  if (error <= TOLERANCE_CENTS) return 100;
  return Math.max(0, Math.round(100 - (error - TOLERANCE_CENTS) / 2));
};

function alignNotes(detected, targets) {
  const missingPenalty = 1000;
  const extraPenalty = 200;
  const dp = Array.from({ length: targets.length + 1 }, () => Array(detected.length + 1).fill(0));
  const operations = Array.from({ length: targets.length + 1 }, () => Array(detected.length + 1).fill(null));

  for (let i = 1; i <= targets.length; i++) {
    dp[i][0] = i * missingPenalty;
    operations[i][0] = "target";
  }
  for (let j = 1; j <= detected.length; j++) {
    dp[0][j] = j * extraPenalty;
    operations[0][j] = "detected";
  }

  for (let i = 1; i <= targets.length; i++) {
    for (let j = 1; j <= detected.length; j++) {
      const match = dp[i - 1][j - 1] + Math.min(1000, Math.abs(detected[j - 1].midi - targets[i - 1]) * 100);
      const missing = dp[i - 1][j] + missingPenalty;
      const extra = dp[i][j - 1] + extraPenalty;
      let best = match;
      let operation = "match";
      if (missing < best) {
        best = missing;
        operation = "target";
      }
      if (extra < best) {
        best = extra;
        operation = "detected";
      }
      dp[i][j] = best;
      operations[i][j] = operation;
    }
  }

  const matches = Array(targets.length).fill(null);
  let extraCount = 0;
  let i = targets.length;
  let j = detected.length;
  while (i > 0 || j > 0) {
    const operation = operations[i][j];
    if (operation === "match") {
      matches[i - 1] = detected[j - 1];
      i--;
      j--;
    } else if (operation === "target") {
      i--;
    } else {
      extraCount++;
      j--;
    }
  }
  return { matches, extraCount };
}

const average = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

export function scoreMelody(frames, targets) {
  const detected = segmentNotes(frames);
  const { matches, extraCount } = alignNotes(detected, targets);
  const notes = targets.map((target, index) => {
    const match = matches[index];
    const cents = match ? Math.round((match.midi - target) * 100) : null;
    return {
      target,
      detectedMidi: match ? match.midi : null,
      cents,
      score: scoreFromCents(cents),
      correct: cents !== null && Math.abs(cents) <= TOLERANCE_CENTS,
    };
  });
  const intervals = targets.slice(0, -1).map((target, index) => {
    const first = matches[index];
    const second = matches[index + 1];
    const expectedSemitones = targets[index + 1] - target;
    const detectedSemitones = first && second ? second.midi - first.midi : null;
    const cents = detectedSemitones === null ? null : Math.round((detectedSemitones - expectedSemitones) * 100);
    return {
      index,
      expectedSemitones,
      detectedSemitones,
      cents,
      score: scoreFromCents(cents),
      correct: cents !== null && Math.abs(cents) <= TOLERANCE_CENTS,
    };
  });
  const noteScore = Math.max(0, Math.round(average(notes.map((note) => note.score)) - extraCount * 10));
  const intervalScore = Math.round(average(intervals.map((interval) => interval.score)));

  return {
    notes,
    intervals,
    noteScore,
    intervalScore,
    noteCorrect: notes.filter((note) => note.correct).length,
    noteTotal: notes.length,
    intervalCorrect: intervals.filter((interval) => interval.correct).length,
    intervalTotal: intervals.length,
    detectedCount: detected.length,
    extraCount,
  };
}
