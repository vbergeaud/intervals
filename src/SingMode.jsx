import React, { useCallback, useEffect, useRef, useState } from "react";
import { detectPitch, midiToFreq, freqToMidi, centsBetween } from "./pitch";
import { scoreMelody, TOLERANCE_CENTS } from "./singAnalysis";

export const VOICE_TYPES = [
  { id: "basse", min: 40, max: 62, names: { fr: "Basse", en: "Bass", es: "Bajo", de: "Bass" } },
  { id: "baryton", min: 43, max: 65, names: { fr: "Baryton", en: "Baritone", es: "Barítono", de: "Bariton" } },
  { id: "tenor", min: 46, max: 67, names: { fr: "Ténor", en: "Tenor", es: "Tenor", de: "Tenor" } },
  { id: "alto", min: 53, max: 72, names: { fr: "Alto", en: "Alto", es: "Alto", de: "Alt" } },
  { id: "soprano", min: 60, max: 79, names: { fr: "Soprano", en: "Soprano", es: "Soprano", de: "Sopran" } },
];

const SING_LEVELS = [
  {
    id: "s1", notes: 1, cue: false, maxStep: 0, questions: 8,
    names: { fr: "Note seule", en: "Single note", es: "Nota única", de: "Einzelner Ton" },
    descriptions: {
      fr: "L'appli joue une note, vous la chantez. La justesse est vérifiée à chaque essai.",
      en: "The app plays a note, you sing it back. Pitch accuracy is checked every time.",
      es: "La app toca una nota y tú la cantas. La afinación se comprueba en cada intento.",
      de: "Die App spielt einen Ton, du singst ihn nach. Die Treffsicherheit wird jedes Mal geprüft.",
    },
  },
  {
    id: "s2", notes: 3, cue: true, maxStep: 5, questions: 6,
    names: { fr: "Mélodie avec amorce", en: "Melody with cue", es: "Melodía con referencia", de: "Melodie mit Einsatz" },
    descriptions: {
      fr: "3 notes en une seule prise, avec la première jouée comme amorce. Notes et intervalles sont notés séparément.",
      en: "3 notes in one take, with the first played as a cue. Notes and intervals are scored separately.",
      es: "3 notas en una sola toma, con la primera como referencia. Notas e intervalos se puntúan por separado.",
      de: "3 Töne in einer einzigen Aufnahme, der erste als Einsatz. Töne und Intervalle werden getrennt bewertet.",
    },
  },
  {
    id: "s3", notes: 3, cue: false, maxStep: 5, questions: 6,
    names: { fr: "Mélodie sans amorce", en: "Melody without cue", es: "Melodía sin referencia", de: "Melodie ohne Einsatz" },
    descriptions: {
      fr: "3 notes affichées à chanter en une seule prise, sans amorce. Notes et intervalles sont notés séparément.",
      en: "3 displayed notes to sing in one take, without a cue. Notes and intervals are scored separately.",
      es: "3 notas en pantalla para cantar en una sola toma, sin referencia. Notas e intervalos se puntúan por separado.",
      de: "3 angezeigte Töne in einer einzigen Aufnahme ohne Einsatz. Töne und Intervalle werden getrennt bewertet.",
    },
  },
  {
    id: "s4", notes: 4, cue: true, maxStep: 12, questions: 6,
    names: { fr: "Intervalles difficiles", en: "Hard intervals", es: "Intervalos difíciles", de: "Schwierige Intervalle" },
    descriptions: {
      fr: "4 notes en une seule prise, avec de grands écarts et une amorce. Notes et intervalles sont notés séparément.",
      en: "4 notes in one take, with wide leaps and a cue. Notes and intervals are scored separately.",
      es: "4 notas en una sola toma, con saltos grandes y referencia. Notas e intervalos se puntúan por separado.",
      de: "4 Töne in einer einzigen Aufnahme mit großen Sprüngen und Einsatz. Töne und Intervalle werden getrennt bewertet.",
    },
  },
];

const LOCK_SPREAD_CENTS = 40;
const LOCK_HOLD_MS = 900;
const MAX_LISTEN_MS = 6000;
const MAX_CONTINUOUS_NOTE_MS = 5000;
const MIN_CONTINUOUS_LISTEN_MS = 12000;
const TRACE_MAX = 150;

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const emptyScore = () => ({
  correct: 0,
  total: 0,
  notePoints: 0,
  intervalPoints: 0,
  noteCorrect: 0,
  noteTotal: 0,
  intervalCorrect: 0,
  intervalTotal: 0,
  rated: 0,
});

function buildMelody(level, voice) {
  const lo = voice.min;
  const hi = voice.max;
  const baseMax = level.maxStep > 0 ? Math.max(lo, hi - level.maxStep) : hi;
  const notes = [randInt(lo, baseMax)];
  for (let i = 1; i < level.notes; i++) {
    const step = level.maxStep === 0 ? 0 : randInt(-level.maxStep, level.maxStep);
    notes.push(Math.min(hi, Math.max(lo, notes[i - 1] + step)));
  }
  return notes;
}

export default function SingMode({ t, lang, noteNames, playSingle, onExit, voiceId }) {
  const voice = VOICE_TYPES.find((v) => v.id === voiceId) || VOICE_TYPES[2];
  const [phase, setPhase] = useState("levels");
  const [level, setLevel] = useState(null);
  const [qIndex, setQIndex] = useState(0);
  const [melody, setMelody] = useState([]);
  const [noteIndex, setNoteIndex] = useState(0);
  const [listening, setListening] = useState(false);
  const [live, setLive] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState(emptyScore);
  const [micError, setMicError] = useState(null);
  const [trace, setTrace] = useState([]);

  const streamRef = useRef(null);
  const micCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(0);
  const traceRef = useRef([]);
  const stableRef = useRef(null);
  const listenStartRef = useRef(0);
  const bufRef = useRef(null);
  const framesRef = useRef([]);
  const listeningRef = useRef(false);
  const continuousRef = useRef(false);
  const targetRef = useRef({ melody: [], noteIndex: 0 });
  const judgeRef = useRef(() => {});
  const finishRef = useRef(() => {});

  targetRef.current = { melody, noteIndex };
  continuousRef.current = !!level && level.notes > 1;

  const stopListening = useCallback(() => {
    listeningRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    analyserRef.current = null;
    traceRef.current = [];
    stableRef.current = null;
    setTrace([]);
    setListening(false);
    setLive(null);
  }, []);

  const judge = useCallback(
    (freq) => {
      const { melody: mel, noteIndex: idx } = targetRef.current || {};
      if (!mel || idx >= mel.length) return;
      const target = midiToFreq(mel[idx]);
      const cents = Math.round(centsBetween(freq, target));
      const ok = Math.abs(cents) <= TOLERANCE_CENTS;
      setFeedback({ ok, cents });
      setScore((s) => ({ ...s, correct: s.correct + (ok ? 1 : 0), total: s.total + 1 }));
      setNoteIndex(idx + 1);
      stopListening();
    },
    [stopListening]
  );

  judgeRef.current = judge;

  const finishContinuous = useCallback(() => {
    if (!listeningRef.current) return;
    const frames = [...framesRef.current];
    const mel = targetRef.current.melody;
    stopListening();
    if (!mel || mel.length < 2) return;
    setFeedback({ continuous: true, ...scoreMelody(frames, mel) });
  }, [stopListening]);

  finishRef.current = finishContinuous;

  const startListening = useCallback(async () => {
    stopListening();
    setMicError(null);
    setFeedback(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError("unsupported");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      if (ctx.state === "suspended") await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      streamRef.current = stream;
      micCtxRef.current = ctx;
      analyserRef.current = analyser;
      bufRef.current = new Float32Array(analyser.fftSize);
      framesRef.current = [];
      traceRef.current = [];
      stableRef.current = null;
      listenStartRef.current = performance.now();
      listeningRef.current = true;
      setTrace([]);
      setListening(true);

      const loop = () => {
        const an = analyserRef.current;
        const mctx = micCtxRef.current;
        if (!an || !mctx || !listeningRef.current) return;
        an.getFloatTimeDomainData(bufRef.current);
        const f = detectPitch(bufRef.current, mctx.sampleRate);
        const { melody: mel, noteIndex: idx } = targetRef.current || {};
        const now = performance.now();

        if (continuousRef.current) {
          framesRef.current.push({ time: now, freq: f });
          setLive(f ? { freq: f } : null);
          const maxListen = Math.max(MIN_CONTINUOUS_LISTEN_MS, (mel?.length || 3) * MAX_CONTINUOUS_NOTE_MS);
          if (now - listenStartRef.current >= maxListen) {
            finishRef.current();
            return;
          }
          rafRef.current = requestAnimationFrame(loop);
          return;
        }

        if (f && mel && idx < mel.length) {
          const cents = centsBetween(f, midiToFreq(mel[idx]));
          setLive({ freq: f, cents: Math.round(cents) });
          traceRef.current.push(Math.max(-150, Math.min(150, cents)));
          if (traceRef.current.length > TRACE_MAX) traceRef.current.shift();
          if (traceRef.current.length % 3 === 0) setTrace([...traceRef.current]);
          const st = stableRef.current;
          if (st && Math.abs(centsBetween(f, st.freq)) < LOCK_SPREAD_CENTS) {
            if (now - st.since >= LOCK_HOLD_MS) {
              judgeRef.current(st.freq);
              return;
            }
          } else {
            stableRef.current = { freq: f, since: now };
          }
          if (now - listenStartRef.current >= MAX_LISTEN_MS) {
            judgeRef.current(st ? st.freq : f);
            return;
          }
        } else {
          setLive(null);
          stableRef.current = null;
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      stopListening();
      setMicError("denied");
    }
  }, [stopListening]);

  const startLevel = (lvl) => {
    stopListening();
    framesRef.current = [];
    const m = buildMelody(lvl, voice);
    setLevel(lvl);
    setQIndex(0);
    setMelody(m);
    setNoteIndex(0);
    setFeedback(null);
    setScore(emptyScore());
    setPhase("play");
    if (lvl.cue) playSingle(m[0]);
  };

  const advanceQuestion = useCallback(() => {
    if (!level) return;
    stopListening();
    if (level.notes > 1 && feedback?.continuous) {
      setScore((s) => ({
        ...s,
        correct: s.correct + feedback.noteCorrect,
        total: s.total + feedback.noteTotal,
        notePoints: s.notePoints + feedback.noteScore,
        intervalPoints: s.intervalPoints + feedback.intervalScore,
        noteCorrect: s.noteCorrect + feedback.noteCorrect,
        noteTotal: s.noteTotal + feedback.noteTotal,
        intervalCorrect: s.intervalCorrect + feedback.intervalCorrect,
        intervalTotal: s.intervalTotal + feedback.intervalTotal,
        rated: s.rated + 1,
      }));
    }
    if (qIndex + 1 >= level.questions) {
      setPhase("done");
      return;
    }
    const m = buildMelody(level, voice);
    framesRef.current = [];
    setQIndex((i) => i + 1);
    setMelody(m);
    setNoteIndex(0);
    setFeedback(null);
    if (level.cue) playSingle(m[0]);
  }, [feedback, level, playSingle, qIndex, stopListening, voice]);

  const retryQuestion = () => {
    stopListening();
    framesRef.current = [];
    setFeedback(null);
    setNoteIndex(0);
  };

  useEffect(() => {
    if (phase !== "play" || !level || level.notes > 1 || melody.length === 0 || noteIndex < melody.length) return;
    const timer = setTimeout(advanceQuestion, 1400);
    return () => clearTimeout(timer);
  }, [advanceQuestion, level, melody.length, noteIndex, phase]);

  useEffect(() => () => stopListening(), [stopListening]);

  const noteName = (midi) => noteNames[((midi % 12) + 12) % 12];
  const noteLabel = (midi) => `${noteName(midi)}${Math.floor(midi / 12) - 1}`;
  const centsLabel = (cents) => `${cents > 0 ? "+" : ""}${cents} ${t.singCentsUnit}`;
  const semitonesLabel = (value) => `${value > 0 ? "+" : ""}${Number(value.toFixed(2))}`;
  const GW = 300;
  const GH = 90;
  const GMID = GH / 2;
  const yOf = (c) => Math.max(6, Math.min(GH - 6, GMID - c * 0.32));
  const isContinuous = !!level && level.notes > 1;
  const noteAverage = score.rated ? Math.round(score.notePoints / score.rated) : 0;
  const intervalAverage = score.rated ? Math.round(score.intervalPoints / score.rated) : 0;
  const p = isContinuous
    ? Math.round((noteAverage + intervalAverage) / 2)
    : score.total === 0 ? 0 : Math.round((score.correct / score.total) * 100);
  const verdict = p === 100 ? t.verdict100 : p >= 80 ? t.verdict80 : p >= 50 ? t.verdict50 : t.verdictElse;
  const currentTarget = melody[noteIndex] ?? melody[0] ?? 60;

  const header = (right) => (
    <div className="flex items-center justify-between pt-4">
      <button
        onClick={onExit}
        className="p-2.5 -ml-2.5 text-sm font-semibold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
      >
        {t.backHome}
      </button>
      {right}
    </div>
  );

  if (phase === "levels") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 p-6 text-white">
        <div className="max-w-2xl mx-auto">
          {header(<span className="text-4xl">🎤</span>)}
          <div className="text-center mb-8 mt-4">
            <h1 className="text-3xl font-bold mb-2">🎤 {t.singModeTitle}</h1>
            <p className="text-indigo-200">{t.singModeDesc}</p>
            <p className="text-sm text-indigo-300 mt-2">
              {t.voiceLabel} : <span className="font-semibold text-white">{voice.names[lang]}</span>
            </p>
          </div>
          {micError && (
            <div className="mb-4 bg-rose-400/10 border border-rose-300/20 rounded-2xl p-4 text-sm text-rose-200">
              {micError === "denied" ? t.singMicDenied : t.singMicUnsupported}
            </div>
          )}
          <div className="space-y-3">
            {SING_LEVELS.map((lvl) => (
              <button
                key={lvl.id}
                onClick={() => startLevel(lvl)}
                className="w-full text-left bg-white/10 hover:bg-white/20 backdrop-blur rounded-2xl px-5 py-4 transition-all duration-150 cursor-pointer active:scale-[0.99] border border-white/10"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{lvl.names[lang]}</span>
                  <span className="text-xs bg-white/20 rounded-full px-2.5 py-1">
                    {lvl.questions} {t.questionsWord}
                  </span>
                </div>
                <div className="text-sm text-indigo-200 mt-1">{lvl.descriptions[lang]}</div>
                <div className="flex flex-wrap gap-2 mt-2">
                  <span className="text-[10px] uppercase tracking-wide bg-indigo-500/30 text-indigo-200 rounded px-1.5 py-0.5">
                    {lvl.notes} {t.singNotesWord}
                  </span>
                  <span
                    className={`text-[10px] uppercase tracking-wide rounded px-1.5 py-0.5 ${
                      lvl.cue ? "bg-emerald-500/30 text-emerald-200" : "bg-amber-500/30 text-amber-200"
                    }`}
                  >
                    {lvl.cue ? t.singCueTag : t.singNoCueTag}
                  </span>
                  {lvl.notes > 1 && (
                    <span className="text-[10px] uppercase tracking-wide bg-cyan-500/30 text-cyan-200 rounded px-1.5 py-0.5">
                      {t.singContinuousTag}
                    </span>
                  )}
                  {lvl.maxStep > 5 && (
                    <span className="text-[10px] uppercase tracking-wide bg-rose-500/30 text-rose-200 rounded px-1.5 py-0.5">
                      {t.singHardTag}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
          <div className="mt-4 bg-white/5 rounded-2xl p-4 text-sm text-indigo-200">
            <p>{t.singListeningHint}</p>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-950 to-slate-900 p-6 text-white">
        <div className="max-w-2xl mx-auto pt-6">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold mb-4">🎤 {t.singDoneTitle}</h1>
            {isContinuous ? (
              <>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="bg-indigo-500/20 border border-indigo-300/20 rounded-2xl p-4">
                    <div className="text-sm text-indigo-200 mb-1">{t.singNotesScore}</div>
                    <div className="text-4xl font-bold">{noteAverage}<span className="text-lg text-indigo-300">/100</span></div>
                    <div className="text-xs text-indigo-300 mt-1">{score.noteCorrect}/{score.noteTotal} {t.singNotesWord}</div>
                  </div>
                  <div className="bg-cyan-500/20 border border-cyan-300/20 rounded-2xl p-4">
                    <div className="text-sm text-cyan-200 mb-1">{t.singIntervalsScore}</div>
                    <div className="text-4xl font-bold">{intervalAverage}<span className="text-lg text-cyan-300">/100</span></div>
                    <div className="text-xs text-cyan-300 mt-1">{score.intervalCorrect}/{score.intervalTotal} {t.singIntervalsWord}</div>
                  </div>
                </div>
                <div className="text-indigo-200">« {level.names[lang]} »</div>
              </>
            ) : (
              <>
                <div className="text-6xl font-bold mb-2">{p}%</div>
                <div className="text-indigo-200">
                  {score.correct}/{score.total} {t.onLabel} « {level.names[lang]} »
                </div>
              </>
            )}
            <div className="mt-2 text-lg font-semibold">{verdict}</div>
          </div>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => startLevel(level)}
              className="w-full bg-indigo-500 hover:bg-indigo-400 rounded-xl py-3 font-semibold cursor-pointer active:scale-[0.98] transition-all"
            >
              {t.singReplayBtn}
            </button>
            <button
              onClick={() => { stopListening(); setPhase("levels"); }}
              className="w-full bg-white/10 hover:bg-white/20 rounded-xl py-3 font-semibold cursor-pointer active:scale-[0.98] transition-all"
            >
              {t.singAllLevelsBtn}
            </button>
            <button
              onClick={onExit}
              className="w-full bg-white/10 hover:bg-white/20 rounded-xl py-3 font-semibold cursor-pointer active:scale-[0.98] transition-all"
            >
              {t.mainMenuBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 p-6 text-white">
      <div className="max-w-2xl mx-auto">
        {header(
          <div className="text-xs text-indigo-200 tabular-nums text-right">
            <div>{t.questionWord} {qIndex + 1}/{level.questions}</div>
            {isContinuous ? (
              score.rated > 0 && <div>{t.singNotesScore} {noteAverage} · {t.singIntervalsScore} {intervalAverage}</div>
            ) : (
              <div>{t.singScoreLabel} {score.correct}/{score.total}</div>
            )}
          </div>
        )}

        <div className="text-center mb-6 mt-4">
          <h1 className="text-2xl font-bold mb-1">🎤 {level.names[lang]}</h1>
        </div>

        {micError && (
          <div className="mb-4 bg-rose-400/10 border border-rose-300/20 rounded-2xl p-4 text-sm text-rose-200">
            {micError === "denied" ? t.singMicDenied : t.singMicUnsupported}
          </div>
        )}

        <div className="bg-white/5 rounded-2xl p-5 border border-white/10 mb-4">
          <div className="text-xs uppercase tracking-wide text-indigo-300 mb-2">{t.singMelodyLabel}</div>
          <div className="flex flex-wrap gap-2">
            {melody.map((m, i) => {
              const result = feedback?.continuous ? feedback.notes[i] : null;
              return (
                <span
                  key={i}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold border ${
                    result
                      ? result.correct
                        ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                        : "bg-rose-500/20 border-rose-400/40 text-rose-200"
                      : !isContinuous && i < noteIndex
                        ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                        : !isContinuous && i === noteIndex
                          ? "bg-indigo-500/40 border-indigo-300 text-white"
                          : "bg-white/5 border-white/10 text-indigo-200"
                  }`}
                >
                  {!isContinuous && i < noteIndex ? "✓ " : ""}
                  {noteLabel(m)}
                </span>
              );
            })}
          </div>
        </div>

        <div className="bg-white/5 rounded-2xl p-5 border border-white/10 mb-4 text-center">
          <div className="text-sm text-indigo-200 mb-1">{isContinuous ? t.singContinuousTitle : t.singTargetNote}</div>
          {!isContinuous && <div className="text-4xl font-bold mb-3">{noteLabel(currentTarget)}</div>}
          {level.cue && (
            <button
              onClick={() => playSingle(melody[0])}
              className="mb-3 text-sm bg-white/10 hover:bg-white/20 rounded-xl px-4 py-2 cursor-pointer transition-colors"
            >
              {t.singPlayCue}
            </button>
          )}
          {(!isContinuous || !feedback) && (
            <div>
              <button
                onClick={listening ? (isContinuous ? finishContinuous : stopListening) : startListening}
                disabled={!!micError}
                className={`rounded-2xl px-6 py-4 text-lg font-semibold cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50 ${
                  listening ? "bg-rose-500 hover:bg-rose-400" : "bg-indigo-500 hover:bg-indigo-400"
                }`}
              >
                {listening
                  ? isContinuous ? t.singFinishBtn : t.singStopBtn
                  : isContinuous ? t.singMelodyBtn : t.singListenBtn}
              </button>
            </div>
          )}
          {listening && (
            <div className="mt-3 text-sm text-indigo-200">
              {isContinuous ? t.singListeningMelody : t.singListening}
              {live && (
                <span className="ml-2 text-white font-semibold tabular-nums">
                  {t.singLiveLabel} : {noteLabel(Math.round(freqToMidi(live.freq)))}
                  {!isContinuous && ` (${live.cents > 0 ? "+" : ""}${live.cents} ${t.singCentsUnit})`}
                </span>
              )}
            </div>
          )}
          {isContinuous && !feedback && !listening && (
            <p className="mt-3 text-sm text-indigo-300">{t.singContinuousHint}</p>
          )}
          {!isContinuous && (
            <svg viewBox={`0 0 ${GW} ${GH}`} className="w-full h-24 mt-3" role="img" aria-label="graphique de hauteur">
              {[-100, -50, 50, 100].map((c) => (
                <line
                  key={c}
                  x1="0"
                  x2={GW}
                  y1={yOf(c)}
                  y2={yOf(c)}
                  stroke={Math.abs(c) === 50 ? "rgba(226,232,240,0.45)" : "rgba(148,163,184,0.2)"}
                  strokeWidth="1"
                  strokeDasharray={Math.abs(c) === 50 ? "4 3" : "2 4"}
                />
              ))}
              <line x1="0" x2={GW} y1={GMID} y2={GMID} stroke="#818cf8" strokeWidth="2" />
              <text x="4" y={GMID - 5} fontSize="10" fill="#a5b4fc" fontWeight="600">
                {noteLabel(currentTarget)}
              </text>
              {trace.length > 1 && (
                <polyline
                  points={trace
                    .map((c, i) => `${((i / (TRACE_MAX - 1)) * GW).toFixed(1)},${yOf(c).toFixed(1)}`)
                    .join(" ")}
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
            </svg>
          )}
        </div>

        {feedback && !feedback.continuous && (
          <div
            className={`rounded-2xl p-4 text-center font-semibold border ${
              feedback.ok
                ? "bg-emerald-400/10 border-emerald-300/30 text-emerald-200"
                : "bg-rose-400/10 border-rose-300/30 text-rose-200"
            }`}
          >
            {feedback.ok
              ? `✅ ${t.singCorrect}`
              : `${feedback.cents > 0 ? "⬆ " + t.singTooHigh : "⬇ " + t.singTooLow} (${centsLabel(feedback.cents)})`}
          </div>
        )}

        {feedback?.continuous && (
          <div className="bg-white/5 rounded-2xl p-5 border border-white/10">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="bg-indigo-500/20 rounded-xl p-3 text-center">
                <div className="text-xs text-indigo-200">{t.singNotesScore}</div>
                <div className="text-3xl font-bold">{feedback.noteScore}<span className="text-sm text-indigo-300">/100</span></div>
                <div className="text-xs text-indigo-300">{feedback.noteCorrect}/{feedback.noteTotal} {t.singNotesWord}</div>
              </div>
              <div className="bg-cyan-500/20 rounded-xl p-3 text-center">
                <div className="text-xs text-cyan-200">{t.singIntervalsScore}</div>
                <div className="text-3xl font-bold">{feedback.intervalScore}<span className="text-sm text-cyan-300">/100</span></div>
                <div className="text-xs text-cyan-300">{feedback.intervalCorrect}/{feedback.intervalTotal} {t.singIntervalsWord}</div>
              </div>
            </div>

            {feedback.detectedCount !== melody.length && (
              <div className="mb-4 bg-amber-400/10 border border-amber-300/20 rounded-xl p-3 text-sm text-amber-200">
                {t.singDetectedCount.replace("{expected}", melody.length).replace("{detected}", feedback.detectedCount)}
                {feedback.detectedCount === 0 && ` ${t.singNoNotesDetected}`}
              </div>
            )}

            <div className="text-xs uppercase tracking-wide text-indigo-300 mb-2">{t.singNotesScore}</div>
            <div className="space-y-2 mb-5">
              {feedback.notes.map((note, i) => (
                <div key={i} className="flex items-center justify-between gap-3 bg-white/5 rounded-xl px-3 py-2 text-sm">
                  <span className="font-semibold">{i + 1}. {noteLabel(note.target)}</span>
                  <span className={note.correct ? "text-emerald-300" : "text-rose-300"}>
                    {note.detectedMidi === null ? t.singMissingNote : noteLabel(Math.round(note.detectedMidi))}
                  </span>
                  <span className="tabular-nums text-indigo-200">{note.cents === null ? "—" : centsLabel(note.cents)}</span>
                </div>
              ))}
            </div>

            <div className="text-xs uppercase tracking-wide text-cyan-300 mb-2">{t.singIntervalsScore}</div>
            <div className="space-y-2 mb-5">
              {feedback.intervals.map((interval) => (
                <div key={interval.index} className="bg-white/5 rounded-xl px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold">{noteLabel(melody[interval.index])} → {noteLabel(melody[interval.index + 1])}</span>
                    <span className={interval.correct ? "text-emerald-300" : "text-rose-300"}>
                      {interval.cents === null ? "—" : centsLabel(interval.cents)}
                    </span>
                  </div>
                  <div className="text-xs text-indigo-300 mt-1">
                    {t.singExpected} {semitonesLabel(interval.expectedSemitones)} {t.singSemitonesWord}
                    {interval.detectedSemitones !== null && ` · ${t.singSung} ${semitonesLabel(interval.detectedSemitones)} ${t.singSemitonesWord}`}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={advanceQuestion}
                className="w-full bg-indigo-500 hover:bg-indigo-400 rounded-xl py-3 font-semibold cursor-pointer active:scale-[0.98] transition-all"
              >
                {qIndex + 1 >= level.questions ? t.resultsBtn : t.nextBtn}
              </button>
              <button
                onClick={retryQuestion}
                className="w-full bg-white/10 hover:bg-white/20 rounded-xl py-2.5 font-semibold cursor-pointer active:scale-[0.98] transition-all"
              >
                {t.singRetryBtn}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
