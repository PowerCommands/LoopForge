export const rate = 48000;

export function check(condition, message) {
  if (!condition) throw new Error(message);
}

// Independent signed 24-bit decoder, including both channels of every frame.
export function readWav(bytes) {
  const view = new DataView(bytes);
  const frames = (bytes.byteLength - 44) / 6;
  check(view.getUint32(24, true) === rate && view.getUint16(22, true) === 2 &&
    view.getUint16(34, true) === 24 && view.getUint32(40, true) === frames * 6, "Unexpected WAV format");
  const data = new Uint8Array(bytes);
  return [0, 1].map((channel) => Float32Array.from({ length: frames }, (_, frame) => {
    const i = 44 + 6 * frame + 3 * channel;
    return ((data[i] << 8) | (data[i + 1] << 16) | (data[i + 2] << 24)) / 2147483648;
  }));
}

function analyze(samples) {
  let peak = 0, power = 0, block = 0, low = 0, mid = 0;
  const bands = [0, 0, 0];
  const envelope = [];
  const lowWeight = 1 - Math.exp(-2 * Math.PI * 250 / rate);
  const midWeight = 1 - Math.exp(-2 * Math.PI * 2500 / rate);
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i];
    peak = Math.max(peak, Math.abs(value));
    block += value * value;
    power += value * value;
    if (i % 480 === 479 || i === samples.length - 1) {
      envelope.push(Math.sqrt(block / (i % 480 + 1)));
      block = 0;
    }
    // Broad low, middle and high frequency energy using first-order filters.
    low += lowWeight * (value - low);
    mid += midWeight * (value - mid);
    bands[0] += low ** 2;
    bands[1] += (mid - low) ** 2;
    bands[2] += (value - mid) ** 2;
  }
  return { peak, power, rms: Math.sqrt(power / samples.length), bands, envelope };
}

export function compare(live, wav, onsets) {
  const metrics = { peak: 0, rms: 0, correlation: 1, levelDb: 0, bandDb: 0, envelopeError: 0, lagFrames: 0 };
  const db = (ratio) => Math.abs(20 * Math.log10(ratio));
  for (const [channel, x] of live.entries()) {
    const y = wav[channel];
    const a = analyze(x), b = analyze(y);
    check(a.rms > 0.0001 && b.rms > 0.0001 && a.peak < 1 && b.peak < 1, "Silence, invalid PCM or clipping");
    metrics.peak = Math.max(metrics.peak, b.peak);
    metrics.rms = Math.max(metrics.rms, b.rms);
    metrics.levelDb = Math.max(metrics.levelDb, db(a.rms / b.rms), db(a.peak / b.peak));
    for (let i = 0; i < 3; i++) {
      metrics.bandDb = Math.max(metrics.bandDb, db(Math.sqrt(a.bands[i] / b.bands[i])));
    }
    let dot = 0;
    for (let i = 0; i < x.length; i++) dot += x[i] * y[i];
    metrics.correlation = Math.min(metrics.correlation, dot / Math.sqrt(a.power * b.power));
    for (let i = 0; i < a.envelope.length; i++) {
      const louder = Math.max(a.envelope[i], b.envelope[i]);
      const quieter = Math.min(a.envelope[i], b.envelope[i]);
      check(louder < 1e-4 || quieter > 1e-6, `Gap at ${i * 10} ms`);
      metrics.envelopeError = Math.max(metrics.envelopeError, (louder - quieter) / b.rms);
    }

    // Find the best waveform alignment in the first 40 ms of every distinct
    // attack, including drums, against offsets of up to a millisecond.
    for (const start of new Set(onsets)) {
      let best = Infinity, lag = 0;
      const end = Math.min(start + 1920, x.length - 48);
      for (let shift = -48; shift <= 48; shift++) {
        let error = 0;
        for (let i = Math.max(48, start); i < end; i += 3) error += (x[i] - y[i + shift]) ** 2;
        if (error < best) {
          best = error;
          lag = shift;
        }
      }
      check(end > start && best < 0.1, `Transient mismatch at frame ${start}`);
      metrics.lagFrames = Math.max(metrics.lagFrames, Math.abs(lag));
    }
  }
  check(metrics.levelDb < 0.1 && metrics.bandDb < 0.2 && metrics.correlation > 0.999 &&
    metrics.envelopeError < 0.02 && metrics.lagFrames <= 1, JSON.stringify(metrics));
  return Object.fromEntries(Object.entries(metrics).map(([key, value]) => [key, +value.toFixed(7)]));
}
