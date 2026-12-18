import React, { useCallback, useEffect, useRef, useState } from "react";
import { RHYTHM_LEVELS, scoreTaps } from "./rhythm";

const ONSET_RMS = 0.045;
const ONSET_REFRACTORY_MS = 90;

// Portée rythmique : une mesure, têtes de notes sur la ligne du milieu,
// ligatures (beams) par temps pour croches (1 beam) et seizièmes (2 beams)
function RhythmStaff({ pattern, beats, slotsPerBeat }) {
  const W = 300;
  const H = 96;
  const top = 24;
  const gap = 10;
  const mid = top + 2 * gap;
  const x0 = 36;
  const x1 = W - 20;
  const xOf = (o) => x0 + (o / beats) * (x1 - x0);
  const groups = [];
  pattern.forEach((o) => {
    const b = Math.floor(o + 1e-6);
    (groups[b] = groups[b] || []).push(o);
  });
  const beamCount = slotsPerBeat >= 4 ? 2 : 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[300px] mx-auto bg-white rounded-2xl py-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1={14} x2={W - 14} y1={top + i * gap} y2={top + i * gap} stroke="#64748b" strokeWidth="1" />
      ))}
      {Array.from({ length: beats + 1 }, (_, b) => (
        <line
          key={b}
          x1={xOf(b)}
          x2={xOf(b)}
          y1={top}
          y2={top + 4 * gap}
          stroke="#475569"
          strokeWidth={b === 0 ? 2 : 1}
        />
      ))}
      {pattern.map((o, i) => {
        const x = xOf(o);
        return (
          <g key={i}>
            <ellipse cx={x} cy={mid} rx={6.5} ry={4.8} fill="#1e293b" transform={`rotate(-20 ${x} ${mid})`} />
            <line x1={x + 5.5} y1={mid} x2={x + 5.5} y2={mid - 26} stroke="#1e293b" strokeWidth="1.6" />
          </g>
        );
      })}
      {slotsPerBeat >= 2 &&
        groups.map((g, b) =>
          g && g.length > 1 ? (
            <g key={`beam-${b}`}>
              {Array.from({ length: beamCount }, (_, k) => (
                <line
                  key={k}
                  x1={xOf(g[0]) + 5.5}
                  x2={xOf(g[g.length - 1]) + 5.5}
                  y1={mid - 26 - k * 4}
                  y2={mid - 26 - k * 4}
                  stroke="#1e293b"
                  strokeWidth="3"
                />
              ))}
            </g>
          ) : null
        )}
    </svg>
  );
}

export default function RhythmMode({ t, lang, onExit, playRhythm, playClick, volume }) {
  const [phase, setPhase] = useState("levels");
  const [level, setLevel] = useState(null);
  const [qIndex, setQIndex] = useState(0);
  const [pattern, setPattern] = useState([]);
  const [state, setState] = useState("idle");
  const [hitCount, setHitCount] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [micError, setMicError] = useState(null);

  const streamRef = useRef(null);
  const micCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(0);
  const bufRef = useRef(null);
  const expectedRef = useRef([]);
  const startPerfRef = useRef(0);
  const onsetsRef = useRef([]);
  const lastOnsetRef = useRef(0);
  const timersRef = useRef([]);
  const stateRef = useRef("idle");
  stateRef.current = state;

  const beatSec = level ? 60 / level.bpm : 0;

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  const stopMic = useCallback(() => {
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
  }, []);

  const finish = useCallback(() => {
    if (stateRef.current !== "recording") return;
    stopMic();
    clearTimers();
    setState("idle");
    const res = scoreTaps(expectedRef.current, onsetsRef.current);
    setScore((s) => ({ correct: s.correct + res.correct, total: s.total + res.total }));
    setFeedback(res);
  }, [stopMic]);

  const finishRef = useRef(finish);
  finishRef.current = finish;

  // Un tap sur l'écran compte comme un coup, avec un petit clic sonore
  const onTap = useCallback(() => {
    if (stateRef.current !== "recording") return;
    const now = performance.now();
    lastOnsetRef.current = now;
    playClick(volume);
    const ts = (now - startPerfRef.current) / 1000;
    const arr = onsetsRef.current;
    let i = arr.length;
    while (i > 0 && arr[i - 1] > ts) i--;
    arr.splice(i, 0, ts);
    setHitCount(arr.length);
    if (arr.length >= expectedRef.current.length) finishRef.current();
  }, [playClick, volume]);

  const beginRecording = useCallback(async () => {
    setMicError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError("unsupported");
      finishRef.current();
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
      analyser.fftSize = 1024;
      source.connect(analyser);
      streamRef.current = stream;
      micCtxRef.current = ctx;
      analyserRef.current = analyser;
      bufRef.current = new Float32Array(analyser.fftSize);
      onsetsRef.current = [];
      lastOnsetRef.current = 0;
      setHitCount(0);
      setState("recording");

      const safety = (expectedRef.current[expectedRef.current.length - 1] + 2 * beatSec) * 1000 + 500;
      timersRef.current.push(setTimeout(() => finishRef.current(), safety));

      const loop = () => {
        const an = analyserRef.current;
        if (!an) return;
        an.getFloatTimeDomainData(bufRef.current);
        let sum = 0;
        for (let i = 0; i < bufRef.current.length; i++) sum += bufRef.current[i] * bufRef.current[i];
        const rms = Math.sqrt(sum / bufRef.current.length);
        const now = performance.now();
        if (rms > ONSET_RMS && now - lastOnsetRef.current > ONSET_REFRACTORY_MS) {
          lastOnsetRef.current = now;
          const ts = (now - startPerfRef.current) / 1000;
          onsetsRef.current.push(ts);
          setHitCount(onsetsRef.current.length);
          if (onsetsRef.current.length >= expectedRef.current.length) {
            finishRef.current();
            return;
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setMicError("denied");
      finishRef.current();
    }
  }, [beatSec, stopMic]);

  const listen = () => {
    if (!level || state !== "idle") return;
    const pat = level.makePattern();
    setPattern(pat);
    setFeedback(null);
    onsetsRef.current = [];
    expectedRef.current = pat.map((o) => o * (60 / level.bpm));
    const startPerf = playRhythm(level.bpm, pat, 4, volume);
    startPerfRef.current = startPerf;
    setState("playing");
    const patternDurMs = 4 * (60 / level.bpm) * 1000;
    clearTimers();
    timersRef.current.push(
      setTimeout(() => beginRecording(), Math.max(0, startPerf - performance.now()) + patternDurMs + 250)
    );
  };

  const startLevel = (lvl) => {
    stopMic();
    clearTimers();
    setLevel(lvl);
    setQIndex(0);
    setPattern(lvl.makePattern());
    setState("idle");
    setFeedback(null);
    setHitCount(0);
    setScore({ correct: 0, total: 0 });
    setPhase("play");
  };

  useEffect(() => {
    if (phase !== "play" || !feedback) return;
    const timer = setTimeout(() => {
      if (qIndex + 1 >= level.questions) {
        stopMic();
        clearTimers();
        setState("idle");
        setPhase("done");
      } else {
        setQIndex((i) => i + 1);
        setPattern(level.makePattern());
        setFeedback(null);
        setState("idle");
      }
    }, 1800);
    return () => clearTimeout(timer);
  }, [phase, feedback, qIndex, level, stopMic]);

  useEffect(() => () => { stopMic(); clearTimers(); }, [stopMic]);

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
          {header(<span className="text-4xl">🥁</span>)}
          <div className="text-center mb-8 mt-4">
            <h1 className="text-3xl font-bold mb-2">🥁 {t.rhythmModeTitle}</h1>
            <p className="text-indigo-200">{t.rhythmModeDesc}</p>
          </div>
          {micError && (
            <div className="mb-4 bg-rose-400/10 border border-rose-300/20 rounded-2xl p-4 text-sm text-rose-200">
              {micError === "denied" ? t.singMicDenied : t.singMicUnsupported}
            </div>
          )}
          <div className="space-y-3">
            {RHYTHM_LEVELS.map((lvl) => (
              <button
                key={lvl.id}
                onClick={() => startLevel(lvl)}
                className="w-full text-left bg-white/10 hover:bg-white/20 backdrop-blur rounded-2xl px-5 py-4 transition-all duration-150 cursor-pointer active:scale-[0.99] border border-white/10"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{lvl.names[lang]}</span>
                  <span className="text-xs bg-white/20 rounded-full px-2.5 py-1">
                    {lvl.questions} {t.questionsWord} · {lvl.bpm} BPM
                  </span>
                </div>
                <div className="text-sm text-indigo-200 mt-1">{lvl.descriptions[lang]}</div>
              </button>
            ))}
          </div>
          <div className="mt-4 bg-white/5 rounded-2xl p-4 text-sm text-indigo-200">
            <p>{t.rhythmHint}</p>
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
            <h1 className="text-2xl font-bold mb-4">🥁 {t.singDoneTitle}</h1>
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
              {t.replayLevelBtn}
            </button>
            <button
              onClick={() => { stopMic(); clearTimers(); setPhase("levels"); }}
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
          <div className="text-sm text-indigo-200 tabular-nums">
            {t.questionWord} {qIndex + 1}/{level.questions} · {t.singScoreLabel} {score.correct}/{score.total}
          </div>
        )}

        <div className="text-center mb-6 mt-4">
          <h1 className="text-2xl font-bold mb-1">🥁 {level.names[lang]}</h1>
          <p className="text-sm text-indigo-300">{level.bpm} BPM</p>
        </div>

        {micError && (
          <div className="mb-4 bg-rose-400/10 border border-rose-300/20 rounded-2xl p-4 text-sm text-rose-200">
            {micError === "denied" ? t.singMicDenied : t.singMicUnsupported}
          </div>
        )}

        <div className="bg-white/5 rounded-2xl p-5 border border-white/10 mb-4">
          <div className="text-xs uppercase tracking-wide text-indigo-300 mb-2">{t.rhythmPatternLabel}</div>
          <RhythmStaff pattern={pattern} beats={level.beats} slotsPerBeat={level.slotsPerBeat} />
        </div>

        <div className="bg-white/5 rounded-2xl p-5 border border-white/10 mb-4 text-center">
          {state === "idle" && (
            <button
              onClick={listen}
              className="bg-indigo-500 hover:bg-indigo-400 rounded-2xl px-6 py-4 text-lg font-semibold cursor-pointer active:scale-[0.98] transition-all"
            >
              {t.rhythmListenBtn}
            </button>
          )}
          {state === "playing" && (
            <div className="text-lg font-semibold text-indigo-200 py-4">{t.rhythmListening}</div>
          )}
          {state === "recording" && (
            <div>
              <div className="text-lg font-semibold text-emerald-300 mb-3">{t.rhythmYourTurn}</div>
              <button
                onPointerDown={onTap}
                className="w-full rounded-2xl border-2 border-dashed border-emerald-300/40 bg-emerald-400/10 py-6 text-2xl font-semibold cursor-pointer active:scale-[0.98] transition-all select-none touch-none"
              >
                {t.rhythmTapBtn}
              </button>
              <div className="text-sm text-indigo-200 tabular-nums mt-3">
                {hitCount}/{expectedRef.current.length} {t.rhythmHitWord}
              </div>
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`rounded-2xl p-4 text-center font-semibold border ${
              feedback.correct === feedback.total
                ? "bg-emerald-400/10 border-emerald-300/30 text-emerald-200"
                : feedback.correct > 0
                  ? "bg-amber-400/10 border-amber-300/30 text-amber-200"
                  : "bg-rose-400/10 border-rose-300/30 text-rose-200"
            }`}
          >
            {feedback.correct}/{feedback.total} {t.rhythmHitWord}
          </div>
        )}
      </div>
    </div>
  );
}
