import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { synthesizeLaunchBeatWav } from "../src/audio/synth.js";

describe("procedural WAV synthesizer", () => {
  it("produces a valid, deterministic 44.1kHz 16-bit stereo WAV", () => {
    const wav1 = synthesizeLaunchBeatWav(3);
    const wav2 = synthesizeLaunchBeatWav(3);

    assert.equal(Buffer.compare(wav1, wav2), 0, "WAV output must be byte-for-byte deterministic");
    assert.equal(wav1.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(wav1.subarray(8, 12).toString("ascii"), "WAVE");
    assert.equal(wav1.readUInt16LE(22), 2); // stereo
    assert.equal(wav1.readUInt32LE(24), 44100); // 44.1kHz
    assert.equal(wav1.readUInt16LE(34), 16); // 16-bit

    const expectedDataBytes = 3 * 44100 * 2 * 2;
    assert.equal(wav1.readUInt32LE(40), expectedDataBytes);
    assert.equal(wav1.byteLength, 44 + expectedDataBytes);

    // Ensure non-silence
    let peak = 0;
    for (let offset = 44; offset < wav1.byteLength; offset += 2) {
      const sample = Math.abs(wav1.readInt16LE(offset));
      if (sample > peak) peak = sample;
    }
    assert.ok(peak > 3000, `Expected audible waveform peak > 3000, got ${peak}`);
  });
});
