# releel

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-20%2B-339933.svg)](https://nodejs.org)
[![Zero LLM](https://img.shields.io/badge/LLM-None%20Required-06B6D4.svg)](#why)

Turn any Git repository into a crisp 15-second launch film (MP4 & GIF) in one command — zero LLM, zero API key, 100% deterministic.

![releel showreel — real launch films generated from honojs/hono, astral-sh/uv, and LeoSprr/releel](assets/demo.gif)

*Showreel above: 100% real clips generated deterministically with `npx releel honojs/hono`, `npx releel astral-sh/uv --theme terminal`, and `npx releel LeoSprr/releel --theme light` — zero LLM, zero API key.*

## Quick Start

```bash
$ npx releel . --gif
✓ Extracted README.md, package.json & git log
✓ Built 5-scene deterministic storyboard
✓ Rendered 450 frames (1920x1080 @ 30fps)
✓ Saved releel-out/releel-landscape.mp4 + demo.gif
```

## Why

Turn any repo into a launch video, vertical clip, and README GIF — zero API keys. **releel** extracts your repo's title, features, code sample, and release metadata deterministically so the exact same input always renders the exact same film, locally or in GitHub Actions.

## Features

- **Zero LLM, Zero API Key**: Deterministic extraction from README, manifests, and git tags.
- **16:9, 9:16 & README GIF**: Renders 1080p MP4, vertical Reels/X video, and compact GIFs.
- **5–6 Motion Scenes**: Hero transform, input-to-output showcase, live terminal, and CTA.
- **120 BPM Launch Beat**: Built-in 44.1kHz stereo WAV synth with zero copyrighted audio.

## CLI Usage

```bash
releel [target] [options]
```

`target` defaults to `.` (current directory) and also accepts any public GitHub `owner/repo` slug without requiring a token.

| Flag | Default | Description |
|---|---|---|
| `--vertical` | `false` | Render 9:16 portrait (`1080x1920`) instead of 16:9 (`1920x1080`) |
| `--gif` | `false` | Also encode a compact palette-optimized GIF for READMEs |
| `--theme <name>` | `dark` | Visual theme: `dark`, `light`, or `terminal` |
| `--duration <sec>` | `15` | Film duration in seconds (`15`, `20`, or custom `2–60`) |
| `--fps <30\|60>` | `30` | Frame rate (`30` or `60`) |
| `--out <dir>` | `./releel-out` | Output directory for MP4, GIF, and optional storyboard |
| `--no-audio` | `false` | Omit the synthesized procedural audio track |
| `--storyboard` | `false` | Also write `releel.storyboard.json` to the output directory |
| `--chrome <path>` | auto | Explicit path to Chrome or Chromium executable |

### Editable Storyboards (`init` & `render`)

Want to tweak copy, deliverables, terminal output lines, or theme before rendering? Generate a JSON storyboard, edit it, and re-render deterministically:

```bash
# 1. Extract repo metadata into an editable storyboard
npx releel init . --theme light --duration 20

# 2. Edit releel.storyboard.json, then render
npx releel render releel.storyboard.json --gif --out ./releel-out
```

## GitHub Action (Auto-Attach to Releases)

Automatically render a launch film and attach it to every GitHub Release:

```yaml
name: Release Launch Film
on:
  release:
    types: [published]

permissions:
  contents: write

jobs:
  launch-film:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: LeoSprr/releel@v0.1.0
        with:
          theme: dark
          duration: "15"
          gif: "true"
          attach-to-release: "true"
```

## How releel Compares

| | **releel** | Coding-agent video skills (e.g. Cinetic, /brag) |
|---|---|---|
| **Requires LLM / API key** | No | Yes (Claude Code, Codex, etc.) |
| **Deterministic output** | Yes (identical input → identical video) | No (varies per agent run) |
| **Runs in GitHub Actions CI** | Yes, out of the box | Complex / token-dependent |
| **Custom bespoke art direction** | Editable JSON storyboard + 3 themes | Unlimited agent-directed scenes |
| **Best for** | Instant release videos, README GIFs, CI automation | One-off bespoke creative launch campaigns |

## Real Example Commands & Measured Benchmarks

Measured on Linux (Node 24, headless Chrome + system `ffmpeg`, 30 fps, H.264 `yuv420p` + AAC audio):

| Command | Theme & Format | Frames | Measured Time | Output |
|---|---|---:|---:|---:|
| `npx releel honojs/hono` | `dark` · 16:9 (15s) | 450 | **40.04s** | 3.9 MB MP4 |
| `npx releel astral-sh/uv --theme terminal` | `terminal` · 16:9 (15s) | 450 | **39.74s** | 3.9 MB MP4 |
| `npx releel . --theme light` | `light` · 16:9 (15s) | 450 | **39.57s** | 3.8 MB MP4 |
| `npx releel honojs/hono --vertical` | `dark` · 9:16 (15s) | 450 | **39.94s** | 3.6 MB MP4 |
| `npx releel astral-sh/uv --vertical --theme terminal` | `terminal` · 9:16 (15s) | 450 | **39.81s** | 3.6 MB MP4 |

## System Requirements

- **Node.js** 20 or newer
- **ffmpeg** available on `PATH` (invoked as an external child process — no GPL binaries are bundled)
- **Google Chrome** or **Chromium** installed on the system (or set `CHROME_PATH`)

## License

MIT © 2026 Leo Sparr. See [LICENSE](LICENSE).

Dependencies are strictly MIT / Apache-2.0 (`commander`, `marked`, `puppeteer-core`). System `ffmpeg` and Chrome/Chromium are invoked externally.
