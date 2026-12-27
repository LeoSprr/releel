#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Command } from "commander";
import { extractRepoInfo } from "./extract/index.js";
import { renderStoryboard } from "./render/index.js";
import { buildStoryboard } from "./storyboard/build.js";
import type { Aspect, Storyboard, Theme } from "./types.js";

const VALID_THEMES = new Set<Theme>(["dark", "light", "terminal"]);

function parseTheme(val: string): Theme {
  const t = val.toLowerCase() as Theme;
  if (!VALID_THEMES.has(t)) {
    throw new Error(`Invalid theme "${val}". Choose one of: dark, light, terminal.`);
  }
  return t;
}

function parseFps(val: string): number {
  const n = Number.parseInt(val, 10);
  if (n !== 30 && n !== 60) {
    throw new Error(`Invalid fps "${val}". Choose 30 or 60.`);
  }
  return n;
}

function parseDuration(val: string): number {
  const n = Number.parseFloat(val);
  if (!Number.isFinite(n) || n < 2 || n > 60) {
    throw new Error(`Invalid duration "${val}". Choose between 2 and 60 seconds.`);
  }
  return n;
}

const program = new Command();

program
  .name("releel")
  .description("Deterministic launch film generator for any Git repo — zero LLM, zero API key.")
  .version("0.1.0");

program
  .argument("[target]", "Local repo directory or GitHub owner/repo", ".")
  .option("--vertical", "Render 9:16 vertical video (1080x1920) instead of 16:9 (1920x1080)", false)
  .option("--gif", "Also encode an optimized palette-based GIF for READMEs", false)
  .option("--theme <theme>", "Visual theme: dark | light | terminal", "dark")
  .option("--duration <seconds>", "Video duration in seconds (default: 15)", "15")
  .option("--fps <fps>", "Frames per second: 30 | 60", "30")
  .option("--out <dir>", "Output directory", "./releel-out")
  .option("--no-audio", "Omit synthesized procedural audio track")
  .option("--storyboard", "Also write releel.storyboard.json into the output directory", false)
  .option("--save-storyboard", "Alias for --storyboard", false)
  .option("--chrome <path>", "Explicit path to Chrome/Chromium executable")
  .option("--offline", "Skip public GitHub API lookups for local repos", false)
  .action(async (target: string, opts) => {
    const theme = parseTheme(opts.theme);
    const fps = parseFps(opts.fps);
    const durationSec = parseDuration(opts.duration);
    const aspect: Aspect = opts.vertical ? "9:16" : "16:9";

    console.log(`Analyzing ${target}...`);
    const repo = await extractRepoInfo(target, { offline: Boolean(opts.offline) });
    const storyboard = buildStoryboard(repo, {
      theme,
      aspect,
      fps,
      durationSec,
      audio: Boolean(opts.audio)
    });

    const result = await renderStoryboard(storyboard, {
      outDir: opts.out,
      gif: Boolean(opts.gif),
      saveStoryboard: Boolean(opts.storyboard || opts.saveStoryboard),
      chromePath: opts.chrome
    });

    const secs = (result.elapsedMs / 1000).toFixed(2);
    console.log(`Done in ${secs}s (${result.frameCount} frames, ${result.width}x${result.height} @ ${result.fps}fps)`);
    console.log(`  MP4: ${result.mp4Path}`);
    if (result.gifPath) console.log(`  GIF: ${result.gifPath}`);
    if (result.storyboardPath) console.log(`  Storyboard: ${result.storyboardPath}`);
  });

program
  .command("init")
  .description("Extract repo data and write an editable releel.storyboard.json")
  .argument("[target]", "Local repo directory or GitHub owner/repo", ".")
  .option("--vertical", "Configure 9:16 vertical aspect ratio", false)
  .option("--theme <theme>", "Visual theme: dark | light | terminal", "dark")
  .option("--duration <seconds>", "Video duration in seconds", "15")
  .option("--fps <fps>", "Frames per second: 30 | 60", "30")
  .option("--no-audio", "Disable synthesized procedural audio track")
  .option("--out <path>", "Output directory or file path", ".")
  .option("--offline", "Skip public GitHub API lookups for local repos", false)
  .action(async (target: string, opts) => {
    const theme = parseTheme(opts.theme);
    const fps = parseFps(opts.fps);
    const durationSec = parseDuration(opts.duration);
    const aspect: Aspect = opts.vertical ? "9:16" : "16:9";

    const repo = await extractRepoInfo(target, { offline: Boolean(opts.offline) });
    const storyboard = buildStoryboard(repo, {
      theme,
      aspect,
      fps,
      durationSec,
      audio: Boolean(opts.audio)
    });

    const outPath = opts.out.endsWith(".json")
      ? resolve(opts.out)
      : join(resolve(opts.out), "releel.storyboard.json");
    await mkdir(resolve(outPath, ".."), { recursive: true });
    await writeFile(outPath, JSON.stringify(storyboard, null, 2) + "\n", "utf8");
    console.log(`Wrote storyboard to ${outPath}`);
  });

program
  .command("render")
  .description("Render an MP4 (and optional GIF) from a storyboard JSON file")
  .argument("<storyboard>", "Path to releel.storyboard.json")
  .option("--gif", "Also encode an optimized palette-based GIF", false)
  .option("--out <dir>", "Output directory", "./releel-out")
  .option("--chrome <path>", "Explicit path to Chrome/Chromium executable")
  .action(async (storyboardFile: string, opts) => {
    const raw = await readFile(resolve(storyboardFile), "utf8");
    const storyboard = JSON.parse(raw) as Storyboard;
    if (storyboard.version !== 1 || !Array.isArray(storyboard.scenes)) {
      throw new Error("Invalid storyboard JSON: expected version 1 with a scenes array.");
    }

    const result = await renderStoryboard(storyboard, {
      outDir: opts.out,
      gif: Boolean(opts.gif),
      chromePath: opts.chrome
    });

    const secs = (result.elapsedMs / 1000).toFixed(2);
    console.log(`Done in ${secs}s (${result.frameCount} frames, ${result.width}x${result.height} @ ${result.fps}fps)`);
    console.log(`  MP4: ${result.mp4Path}`);
    if (result.gifPath) console.log(`  GIF: ${result.gifPath}`);
  });

program.parseAsync(process.argv).catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Error: ${msg}`);
  process.exit(1);
});
