import { writeFile } from "node:fs/promises";

const SAMPLE_RATE = 44100;
const CHANNELS = 2;
const BITS_PER_SAMPLE = 16;

// Deterministic PRNG (Mulberry32) so audio is 100% reproducible
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Soft clipper
function softLimit(x: number): number {
  return Math.tanh(x * 1.15);
}

/**
 * Generates a deterministic 44.1kHz 16-bit stereo PCM WAV buffer
 * containing a subtle, modern 120 BPM electronic launch groove.
 */
export function synthesizeLaunchBeatWav(durationSec: number, bpm = 120): Buffer {
  const safeDuration = Math.max(0.5, durationSec);
  const totalSamples = Math.round(safeDuration * SAMPLE_RATE);
  const dataBytes = totalSamples * CHANNELS * (BITS_PER_SAMPLE / 8);
  const headerBytes = 44;
  const buf = Buffer.alloc(headerBytes + dataBytes);

  // RIFF / WAVE header
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(CHANNELS, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * CHANNELS * (BITS_PER_SAMPLE / 8), 28);
  buf.writeUInt16LE(CHANNELS * (BITS_PER_SAMPLE / 8), 32);
  buf.writeUInt16LE(BITS_PER_SAMPLE, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  const beatSec = 60 / bpm; // 0.5s at 120 BPM
  const eighthSec = beatSec / 2;
  const rng = createRng(20261227);

  // Ambient progression: Am9 -> Fmaj7 -> Cmaj7 -> G6 (changes every 4 beats / 2s)
  const chords = [
    [45, 52, 57, 60, 64], // Am
    [41, 48, 53, 57, 64], // Fmaj7
    [48, 55, 60, 64, 67], // Cmaj7
    [43, 50, 55, 59, 64]  // G6
  ];
  const arpOffsets = [0, 2, 3, 4, 2, 3, 1, 4];

  const fadeInSec = Math.min(0.18, safeDuration * 0.1);
  const fadeOutSec = Math.min(0.75, safeDuration * 0.25);

  let prevNoise = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;

    // 1. Warm kick on every beat
    const beatPos = t % beatSec;
    let kick = 0;
    if (beatPos < 0.22) {
      const env = Math.exp(-beatPos * 20);
      const freq = 44 + 96 * Math.exp(-beatPos * 32);
      const phase = 2 * Math.PI * (44 * beatPos + (96 / 32) * (1 - Math.exp(-beatPos * 32)));
      kick = Math.sin(phase) * env * 0.36;
    }

    // 2. Crisp soft hi-hat on off-beat eighths
    const eighthIndex = Math.floor(t / eighthSec);
    const eighthPos = t - eighthIndex * eighthSec;
    let hat = 0;
    if (eighthIndex % 2 === 1 && eighthPos < 0.055) {
      const raw = rng() * 2 - 1;
      const hp = raw - prevNoise * 0.85; // simple high-pass
      prevNoise = raw;
      const env = Math.exp(-eighthPos * 85);
      hat = hp * env * 0.085;
    } else {
      prevNoise = 0;
    }

    // 3. Warm stereo pad chord
    const barIndex = Math.floor(t / (beatSec * 4)) % chords.length;
    const chord = chords[barIndex];
    const barPos = t % (beatSec * 4);
    const padEnv = Math.min(1, barPos / 0.15) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 0.25 * t));

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n++) {
      const baseFreq = midiToFreq(chord[n]);
      const detune = (n % 2 === 0 ? 1 : -1) * 0.0022;
      const sL = Math.sin(2 * Math.PI * baseFreq * (1 + detune) * t);
      const sR = Math.sin(2 * Math.PI * baseFreq * (1 - detune) * t);
      const weight = n === 0 ? 0.32 : 0.16;
      padL += sL * weight;
      padR += sR * weight;
    }
    padL *= padEnv * 0.22;
    padR *= padEnv * 0.22;

    // 4. Subtle plucked arpeggio on eighth notes
    const arpNoteIdx = arpOffsets[eighthIndex % arpOffsets.length];
    const arpMidi = chord[arpNoteIdx % chord.length] + 12;
    const arpFreq = midiToFreq(arpMidi);
    const arpEnv = Math.exp(-eighthPos * 14) * Math.min(1, eighthPos / 0.006);
    const arpSig =
      (Math.sin(2 * Math.PI * arpFreq * t) * 0.75 +
        Math.sin(2 * Math.PI * arpFreq * 2 * t) * 0.25) *
      arpEnv *
      0.1;
    const pan = (eighthIndex % 2 === 0 ? 0.35 : 0.65);

    // Master envelope (fade-in / fade-out)
    let masterEnv = 1;
    if (t < fadeInSec) {
      masterEnv = t / fadeInSec;
    } else if (t > safeDuration - fadeOutSec) {
      masterEnv = Math.max(0, (safeDuration - t) / fadeOutSec);
    }

    const left = softLimit((kick + hat * 0.9 + padL + arpSig * (1 - pan)) * masterEnv);
    const right = softLimit((kick + hat * 1.1 + padR + arpSig * pan) * masterEnv);

    const offset = headerBytes + i * 4;
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(left * 32767))), offset);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(right * 32767))), offset + 2);
  }

  return buf;
}

export async function writeLaunchBeatWav(
  outPath: string,
  durationSec: number,
  bpm = 120
): Promise<void> {
  const wav = synthesizeLaunchBeatWav(durationSec, bpm);
  await writeFile(outPath, wav);
}
