export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);

export const centsBetween = (freq, targetFreq) => 1200 * Math.log2(freq / targetFreq);

const MIN_FREQ = 70;
const MAX_FREQ = 900;
const MIN_RMS = 0.01;
const MIN_CORR = 0.3;

export function detectPitch(samples, sampleRate) {
  const n = samples.length;
  if (n < 256) return null;

  const factor = Math.max(1, Math.round(sampleRate / 12000));
  const size = Math.floor(n / factor);
  const buf = new Float32Array(size);
  let mean = 0;
  for (let i = 0; i < size; i++) {
    buf[i] = samples[i * factor];
    mean += buf[i];
  }
  mean /= size;

  let r0 = 0;
  for (let i = 0; i < size; i++) {
    buf[i] -= mean;
    r0 += buf[i] * buf[i];
  }
  if (r0 === 0) return null;
  const rms = Math.sqrt(r0 / size);
  if (rms < MIN_RMS) return null;

  const dsRate = sampleRate / factor;
  const minLag = Math.max(2, Math.floor(dsRate / MAX_FREQ));
  const maxLag = Math.min(size - 2, Math.ceil(dsRate / MIN_FREQ));

  const corrAt = (lag) => {
    let corr = 0;
    for (let i = 0; i + lag < size; i++) corr += buf[i] * buf[i + lag];
    return corr / r0;
  };

  let bestLag = -1;
  let bestCorr = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const c = corrAt(lag);
    if (c > bestCorr) {
      bestCorr = c;
      bestLag = lag;
    }
  }
  if (bestLag < 0 || bestCorr < MIN_CORR) return null;

  let refined = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const y0 = corrAt(bestLag - 1);
    const y2 = corrAt(bestLag + 1);
    const denom = y0 - 2 * bestCorr + y2;
    if (Math.abs(denom) > 1e-9) refined = bestLag + (0.5 * (y0 - y2)) / denom;
  }
  return dsRate / refined;
}
