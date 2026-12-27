import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { writeLaunchBeatWav } from "../audio/synth.js";
import type { RenderOptions, RenderResult, Storyboard } from "../types.js";
import { launchHeadlessChrome } from "./chrome.js";
import { createMp4Encoder, encodeGifFromMp4, ensureFfmpegInstalled } from "./ffmpeg.js";
import { buildRendererHtml } from "./html.js";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "releel";
}

export async function renderStoryboard(
  storyboard: Storyboard,
  options: RenderOptions
): Promise<RenderResult> {
  const startedAt = performance.now();
  await ensureFfmpegInstalled();

  const outDir = resolve(options.outDir);
  await mkdir(outDir, { recursive: true });

  const slug = slugify(storyboard.meta.name);
  const aspectTag = storyboard.meta.aspect === "9:16" ? "vertical" : "landscape";
  const mp4Path = join(outDir, `${slug}-${aspectTag}.mp4`);
  const gifPath = options.gif ? join(outDir, `${slug}-${aspectTag}.gif`) : undefined;
  const storyboardPath = options.saveStoryboard
    ? join(outDir, "releel.storyboard.json")
    : undefined;

  if (storyboardPath) {
    await writeFile(storyboardPath, JSON.stringify(storyboard, null, 2) + "\n", "utf8");
  }

  let audioWavPath: string | undefined;
  if (storyboard.meta.audio) {
    audioWavPath = join(outDir, `.releel-audio-${Date.now()}.wav`);
    await writeLaunchBeatWav(audioWavPath, storyboard.meta.durationSec, 120);
  }

  const { width, height, fps, durationSec } = storyboard.meta;
  const frameCount = Math.max(1, Math.round(durationSec * fps));
  const html = buildRendererHtml(storyboard);

  const browser = await launchHeadlessChrome(options.chromePath);
  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);

    const cdp = await page.createCDPSession();
    const encoder = createMp4Encoder({
      fps,
      outPath: mp4Path,
      audioWavPath
    });

    for (let frame = 0; frame < frameCount; frame++) {
      const timeSec = frame / fps;
      await page.evaluate((t: number) => {
        (window as unknown as { __renderAt: (sec: number) => void }).__renderAt(t);
      }, timeSec);

      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 96,
        fromSurface: true
      });
      await encoder.writeFrame(Buffer.from(data, "base64"));

      if (!options.quiet && (frame === frameCount - 1 || (frame + 1) % fps === 0)) {
        const pct = Math.round(((frame + 1) / frameCount) * 100);
        process.stderr.write(`\rRendering ${slug} (${width}x${height} @ ${fps}fps): ${pct}% (${frame + 1}/${frameCount} frames)`);
      }
    }

    if (!options.quiet) process.stderr.write("\n");
    await encoder.finish();
  } finally {
    await browser.close();
    if (audioWavPath) {
      await unlink(audioWavPath).catch(() => {});
    }
  }

  if (gifPath) {
    if (!options.quiet) process.stderr.write("Encoding optimized README GIF...\n");
    await encodeGifFromMp4(mp4Path, gifPath, storyboard.meta.aspect === "9:16");
  }

  const elapsedMs = Math.round(performance.now() - startedAt);
  return {
    mp4Path,
    gifPath,
    storyboardPath,
    durationSec,
    width,
    height,
    fps,
    frameCount,
    elapsedMs
  };
}
