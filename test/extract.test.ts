import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { extractRepoInfo } from "../src/extract/index.js";
import { buildStoryboard } from "../src/storyboard/build.js";
import type { CodeScene, HeroScene, ProblemScene } from "../src/types.js";

const FIXTURE_DIR = resolve(process.cwd(), "test/fixture-repo");

describe("deterministic extraction and storyboard", () => {
  it("extracts fixture repo metadata, output lines, and feature tags deterministically", async () => {
    const first = await extractRepoInfo(FIXTURE_DIR, { offline: true });
    const second = await extractRepoInfo(FIXTURE_DIR, { offline: true });

    assert.deepEqual(first, second);
    assert.equal(first.name, "volt-cache");
    assert.equal(first.version, "v1.4.2");
    assert.equal(first.license, "MIT");
    assert.equal(first.installCommand, "npx volt-cache .");
    assert.equal(first.features.length, 4);
    assert.equal(first.features[0].title, "Zero Daemon");
    assert.ok(first.features[0].tag, "Expected inferred feature tag");
    assert.equal(first.codeSample.lang, "bash");
    assert.ok(first.codeSample.code.includes("volt-cache exec"));
    assert.ok(
      first.codeSample.outputLines?.some((l) => l.includes("Cached 412 files")),
      "Expected shell comment output line extracted into outputLines"
    );
  });

  it("builds identical storyboards with Input -> Output and terminal output scenes", async () => {
    const repo = await extractRepoInfo(FIXTURE_DIR, { offline: true });
    const sb1 = buildStoryboard(repo, { theme: "dark", aspect: "16:9", durationSec: 15, fps: 30 });
    const sb2 = buildStoryboard(repo, { theme: "dark", aspect: "16:9", durationSec: 15, fps: 30 });

    assert.equal(JSON.stringify(sb1), JSON.stringify(sb2));
    assert.equal(sb1.scenes.length, 5);
    assert.equal(sb1.meta.width, 1920);
    assert.equal(sb1.meta.height, 1080);

    const hero = sb1.scenes[0] as HeroScene;
    assert.ok(hero.transformStrip?.left && hero.transformStrip?.right);

    const ioScene = sb1.scenes[1] as ProblemScene;
    assert.equal(ioScene.inputItems.length, 3);
    assert.ok(ioScene.outputItems.length >= 3);

    const codeScene = sb1.scenes[2] as CodeScene;
    assert.ok(codeScene.outputLines && codeScene.outputLines.length > 0);

    const sum = sb1.scenes.reduce((acc, s) => acc + s.durationSec, 0);
    assert.ok(Math.abs(sum - 15) < 0.002, `Expected scene durations to sum to 15, got ${sum}`);
  });

  it("configures 9:16 dimensions for vertical aspect", async () => {
    const repo = await extractRepoInfo(FIXTURE_DIR, { offline: true });
    const sb = buildStoryboard(repo, { aspect: "9:16", durationSec: 20 });
    assert.equal(sb.meta.width, 1080);
    assert.equal(sb.meta.height, 1920);
    assert.equal(sb.meta.durationSec, 20);
  });
});
