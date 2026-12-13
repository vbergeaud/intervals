import React, { useCallback, useEffect, useRef, useState } from "react";
import { detectPitch, midiToFreq, freqToMidi, centsBetween } from "./pitch";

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
      fr: "3 notes à chanter ; l'appli joue la première comme amorce.",
      en: "3 notes to sing; the app plays the first one as a cue.",
      es: "3 notas que cantar; la app toca la primera como referencia.",
      de: "3 Töne zum Singen; die App spielt den ersten als Einsatz.",
    },
  },
  {
    id: "s3", notes: 3, cue: false, maxStep: 5, questions: 6,
    names: { fr: "Mélodie sans amorce", en: "Melody without cue", es: "Melodía sin referencia", de: "Melodie ohne Einsatz" },
    descriptions: {
      fr: "3 notes affichées, mais aucune amorce jouée : la mémoire fait le reste.",
      en: "3 notes shown, but no cue played: memory does the rest.",
      es: "3 notas en pantalla, pero sin referencia: la memoria hace el resto.",
      de: "3 Töne angezeigt, aber ohne Einsatz: das Gedächtnis ist gefragt.",
    },
  },
  {
    id: "s4", notes: 4, cue: true, maxStep: 12, questions: 6,
    names: { fr: "Intervalles difficiles", en: "Hard intervals", es: "Intervalos difíciles", de: "Schwierige Intervalle" },
    descriptions: {
      fr: "4 notes avec de grands écarts (jusqu'à l'octave), amorce jouée.",
      en: "4 notes with wide leaps (up to an octave), cue played.",
      es: "4 notas con saltos grandes (hasta la octava), con referencia.",
      de: "4 Töne mit großen Sprüngen (bis zur Oktave), Einsatz wird gespielt.",
    },
  },
];

const TOLERANCE_CENTS = 50;
const RING_SIZE = 8;
const LOCK_SPREAD_CENTS = 40;
const LOCK_MIN_SAMPLES = 5;

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function buildMelody(level) {
  const base = randInt(55, 67);
  const notes = [base];
  for (let i = 1; i < level.notes; i++) {
    const step = level.maxStep === 0 ? 0 : randInt(-level.maxStep, level.maxStep);
    notes.push(Math.min(79, Math.max(48, notes[i - 1] + step)));
  }
  return notes;
}

export default function SingMode({ t, lang, noteNames, playSingle, onExit }) {
  const [phase, setPhase] = useState("levels");
  const [level, setLevel] = useState(null);
  const [qIndex, setQIndex] = useState(0);
  const [melody, setMelody] = useState([]);
  const [noteIndex, setNoteIndex] = useState(0);
  const [listening, setListening] = useState(false);
  const [live, setLive] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [micError, setMicError] = useState(null);

  const streamRef = useRef(null);
  const micCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(0);
  const ringRef = useRef([]);
  const bufRef = useRef(null);
  const targetRef = useRef({ melody: [], noteIndex: 0 });
  const judgeRef = useRef(() => {});

  targetRef.current = { melody, noteIndex };

  const stopListening = useCallback(() => {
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
    ringRef.current = [];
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
      setScore((s) => ({ correct: s.correct + (ok ? 1 : 0), total: s.total + 1 }));
      setNoteIndex(idx + 1);
      stopListening();
    },
    [stopListening]
  );

  judgeRef.current = judge;

  const startListening = useCallback(async () => {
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
      ringRef.current = [];
      setListening(true);

      const loop = () => {
        const an = analyserRef.current;
        const mctx = micCtxRef.current;
        if (!an || !mctx) return;
        an.getFloatTimeDomainData(bufRef.current);
        const f = detectPitch(bufRef.current, mctx.sampleRate);
        const { melody: mel, noteIndex: idx } = targetRef.current || {};
        if (f && mel && idx < mel.length) {
          const cents = centsBetween(f, midiToFreq(mel[idx]));
          setLive({ freq: f, cents: Math.round(cents) });
          ringRef.current.push(f);
          if (ringRef.current.length > RING_SIZE) ringRef.current.shift();
          if (ringRef.current.length >= LOCK_MIN_SAMPLES) {
            const sorted = [...ringRef.current].sort((a, b) => a - b);
            const med = sorted[Math.floor(sorted.length / 2)];
            const spread = centsBetween(sorted[sorted.length - 1], sorted[0]);
            if (spread < LOCK_SPREAD_CENTS) {
              judgeRef.current(med);
              return;
            }
          }
        } else {
          setLive(null);
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setMicError("denied");
    }
  }, []);

  const startLevel = (lvl) => {
    stopListening();
    const m = buildMelody(lvl);
    setLevel(lvl);
    setQIndex(0);
    setMelody(m);
    setNoteIndex(0);
    setFeedback(null);
    setScore({ correct: 0, total: 0 });
    setPhase("play");
    if (lvl.cue) playSingle(m[0]);
  };

  useEffect(() => {
    if (phase !== "play" || melody.length === 0 || noteIndex < melody.length) return;
    const timer = setTimeout(() => {
      if (qIndex + 1 >= level.questions) {
        stopListening();
        setPhase("done");
      } else {
        const m = buildMelody(level);
        setQIndex((i) => i + 1);
        setMelody(m);
        setNoteIndex(0);
        setFeedback(null);
        if (level.cue) playSingle(m[0]);
      }
    }, 1400);
    return () => clearTimeout(timer);
  }, [phase, noteIndex, melody, qIndex, level, stopListening, playSingle]);

  useEffect(() => () => stopListening(), [stopListening]);

  const noteName = (midi) => noteNames[((midi % 12) + 12) % 12];
  const p = score.total === 0 ? 0 : Math.round((score.correct / score.total) * 100);
  const verdict = p === 100 ? t.verdict100 : p >= 80 ? t.verdict80 : p >= 50 ? t.verdict50 : t.verdictElse;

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
                <div className="flex gap-2 mt-2">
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
            <div className="text-6xl font-bold mb-2">{p}%</div>
            <div className="text-indigo-200">
              {score.correct}/{score.total} {t.onLabel} « {level.names[lang]} »
            </div>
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

  const currentTarget = melody[noteIndex];

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 p-6 text-white">
      <div className="max-w-2xl mx-auto">
        {header(
          <div className="text-sm text-indigo-200 tabular-nums">
            {t.questionWord} {qIndex + 1}/{level.questions} · {t.singScoreLabel} {score.correct}/{score.total}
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
            {melody.map((m, i) => (
              <span
                key={i}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold border ${
                  i < noteIndex
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                    : i === noteIndex
                      ? "bg-indigo-500/40 border-indigo-300 text-white"
                      : "bg-white/5 border-white/10 text-indigo-200"
                }`}
              >
                {i < noteIndex ? "✓ " : ""}
                {noteName(m)}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white/5 rounded-2xl p-5 border border-white/10 mb-4 text-center">
          <div className="text-sm text-indigo-200 mb-1">{t.singTargetNote}</div>
          <div className="text-4xl font-bold mb-3">{noteName(currentTarget)}</div>
          {level.cue && (
            <button
              onClick={() => playSingle(melody[0])}
              className="mb-3 text-sm bg-white/10 hover:bg-white/20 rounded-xl px-4 py-2 cursor-pointer transition-colors"
            >
              {t.singPlayCue}
            </button>
          )}
          <div>
            <button
              onClick={listening ? stopListening : startListening}
              disabled={!!micError}
              className={`rounded-2xl px-6 py-4 text-lg font-semibold cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50 ${
                listening ? "bg-rose-500 hover:bg-rose-400" : "bg-indigo-500 hover:bg-indigo-400"
              }`}
            >
              {listening ? t.singStopBtn : t.singListenBtn}
            </button>
          </div>
          {listening && (
            <div className="mt-3 text-sm text-indigo-200">
              {t.singListening}
              {live && (
                <span className="ml-2 text-white font-semibold tabular-nums">
                  {t.singLiveLabel} : {noteName(Math.round(freqToMidi(live.freq)))} ({live.cents > 0 ? "+" : ""}
                  {live.cents} {t.singCentsUnit})
                </span>
              )}
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`rounded-2xl p-4 text-center font-semibold border ${
              feedback.ok
                ? "bg-emerald-400/10 border-emerald-300/30 text-emerald-200"
                : "bg-rose-400/10 border-rose-300/30 text-rose-200"
            }`}
          >
            {feedback.ok
              ? `✅ ${t.singCorrect}`
              : `${feedback.cents > 0 ? "⬆ " + t.singTooHigh : "⬇ " + t.singTooLow} (${feedback.cents > 0 ? "+" : ""}${feedback.cents} ${t.singCentsUnit})`}
          </div>
        )}
      </div>
    </div>
  );
}
