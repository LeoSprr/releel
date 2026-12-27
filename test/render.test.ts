import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { extractRepoInfo } from "../src/extract/index.js";
import { buildStoryboard } from "../src/storyboard/build.js";
import { renderStoryboard } from "../src/render/index.js";

const execFileAsync = promisify(execFile);
const FIXTURE_DIR = resolve(process.cwd(), "test/fixture-repo");

describe("end-to-end 3s smoke render", () => {
  it("renders a valid H.264 MP4 with AAC audio and an optimized GIF", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "releel-test-"));
    try {
      const repo = await extractRepoInfo(FIXTURE_DIR, { offline: true });
      const sb = buildStoryboard(repo, {
        theme: "dark",
        aspect: "16:9",
        fps: 30,
        durationSec: 3,
        audio: true
      });

      const res = await renderStoryboard(sb, {
        outDir,
        gif: true,
        saveStoryboard: true,
        quiet: true
      });

      assert.equal(res.frameCount, 90);
      assert.ok(res.gifPath, "Expected GIF path");
      assert.ok(res.storyboardPath, "Expected storyboard path");

      const [mp4Stat, gifStat] = await Promise.all([stat(res.mp4Path), stat(res.gifPath)]);
      assert.ok(mp4Stat.size > 10_000, "MP4 should be > 10KB");
      assert.ok(gifStat.size > 5_000, "GIF should be > 5KB");

      const { stdout } = await execFileAsync("ffprobe", [
        "-v", "error",
        "-show_streams",
        "-show_format",
        "-of", "json",
        res.mp4Path
      ]);
      const probe = JSON.parse(stdout) as {
        streams: Array<{ codec_type: string; codec_name: string; width?: number; height?: number }>;
        format: { duration: string };
      };

      const video = probe.streams.find((s) => s.codec_type === "video");
      const audio = probe.streams.find((s) => s.codec_type === "audio");
      assert.ok(video, "Expected video stream");
      assert.equal(video.codec_name, "h264");
      assert.equal(video.width, 1920);
      assert.equal(video.height, 1080);

      assert.ok(audio, "Expected audio stream");
      assert.equal(audio.codec_name, "aac");

      const duration = Number.parseFloat(probe.format.duration);
      assert.ok(duration >= 2.8 && duration <= 3.3, `Expected ~3s duration, got ${duration}`);
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });
});
