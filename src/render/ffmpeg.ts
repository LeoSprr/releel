import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function ensureFfmpegInstalled(): Promise<void> {
  try {
    await execFileAsync("ffmpeg", ["-version"], { timeout: 5000 });
  } catch {
    throw new Error(
      "System ffmpeg not found in PATH. Install ffmpeg (e.g. 'brew install ffmpeg' or 'apt install ffmpeg')."
    );
  }
}

export interface Mp4EncoderOptions {
  fps: number;
  outPath: string;
  audioWavPath?: string;
}

export interface Mp4EncoderSession {
  writeFrame(pngBuffer: Buffer): Promise<void>;
  finish(): Promise<void>;
}

export function createMp4Encoder(options: Mp4EncoderOptions): Mp4EncoderSession {
  const args: string[] = [
    "-y",
    "-loglevel", "error",
    "-f", "image2pipe",
    "-vcodec", "mjpeg",
    "-framerate", String(options.fps),
    "-i", "-"
  ];

  if (options.audioWavPath) {
    args.push("-i", options.audioWavPath);
  }

  args.push(
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "18",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart"
  );

  if (options.audioWavPath) {
    args.push("-c:a", "aac", "-b:a", "160k", "-shortest");
  }

  args.push(options.outPath);

  const proc: ChildProcessWithoutNullStreams = spawn("ffmpeg", args, {
    stdio: ["pipe", "pipe", "pipe"]
  });

  let stderr = "";
  proc.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });

  const exitPromise = new Promise<void>((resolve, reject) => {
    proc.on("error", (err) => reject(err));
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`));
    });
  });

  return {
    async writeFrame(pngBuffer: Buffer): Promise<void> {
      if (!proc.stdin.write(pngBuffer)) {
        await new Promise<void>((resolve) => proc.stdin.once("drain", resolve));
      }
    },
    async finish(): Promise<void> {
      proc.stdin.end();
      await exitPromise;
    }
  };
}

/**
 * Generates an optimized, crisp palette-based GIF from an MP4.
 * Defaults to 720px wide (or 360px for vertical) at 12 fps to keep README GIFs compact (<3 MB).
 */
export async function encodeGifFromMp4(
  mp4Path: string,
  gifPath: string,
  isVertical: boolean
): Promise<void> {
  const width = isVertical ? 300 : 560;
  const fps = 8;
  const filter = `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=48:stats_mode=diff[p];[s1][p]paletteuse=dither=none:diff_mode=rectangle`;

  await execFileAsync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-i", mp4Path, "-vf", filter, "-loop", "0", gifPath],
    { timeout: 120000 }
  );
}
