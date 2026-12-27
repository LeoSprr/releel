import type {
  Aspect,
  IoInputItem,
  IoOutputItem,
  RepoInfo,
  Scene,
  Storyboard,
  Theme
} from "../types.js";

export interface BuildStoryboardOptions {
  theme?: Theme;
  aspect?: Aspect;
  fps?: number;
  durationSec?: number;
  audio?: boolean;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function buildInputItems(repo: RepoInfo): IoInputItem[] {
  const files = repo.detectedFiles ?? ["README.md", "package.json", "git log & tags"];
  const descMap: Record<string, string> = {
    "README.md": "Title, features & quick-start code",
    "package.json": "Name, version, CLI & license",
    "pyproject.toml": "Python package & entry points",
    "Cargo.toml": "Crate metadata & version",
    "go.mod": "Go module & import path",
    "action.yml": "Automated GitHub Release workflow",
    "git log & tags": repo.latestTag ? `Release ${repo.latestTag} & commit history` : "Commit history & release tags",
    "GitHub metadata": "Stars, license & default branch"
  };

  const items: IoInputItem[] = [];
  for (const f of files) {
    if (items.length >= 3) break;
    items.push({ label: f, detail: descMap[f] ?? "Repository source" });
  }
  while (items.length < 3) {
    items.push({ label: repo.installCommand, detail: "Single command invocation" });
  }
  return items;
}

function buildOutputItems(repo: RepoInfo): IoOutputItem[] {
  const text = `${repo.tagline} ${repo.features.map((f) => `${f.title} ${f.detail ?? ""}`).join(" ")}`.toLowerCase();
  const hasAction = (repo.detectedFiles ?? []).includes("action.yml");

  // If the repo itself outputs video/GIF launch assets, highlight those concrete deliverables
  if (/mp4/.test(text) && /gif/.test(text)) {
    const items: IoOutputItem[] = [
      { title: "16:9 Launch Film", badge: "1080p MP4", detail: "Crisp H.264 video ready for X & GitHub" },
      { title: "9:16 Vertical Cut", badge: "REELS / X", detail: "Portrait 1080×1920 layout for feeds" },
      { title: "README Demo GIF", badge: "< 2 MB GIF", detail: "Palette-optimized loop for your repo" },
      hasAction
        ? { title: "Auto Release Video", badge: "GH ACTION", detail: "Attaches MP4 to every GitHub Release" }
        : { title: "120 BPM Launch Beat", badge: "WAV / AAC", detail: "Synthesized stereo groove, 0 royalties" }
    ];
    return items;
  }

  // Generic deterministic deliverables derived from any repo's features
  return repo.features.slice(0, 4).map((f, idx) => ({
    title: f.title,
    badge: f.tag || `0${idx + 1}`,
    detail: f.detail
  }));
}

function buildTransformStrip(repo: RepoInfo, inputItems: IoInputItem[], outputItems: IoOutputItem[]): { left: string; right: string } {
  const left = inputItems
    .slice(0, 2)
    .map((i) => i.label)
    .join(" + ");
  const genericTags = new Set(["INSTANT", "INCLUDED", "OPEN SOURCE"]);
  const uniqueBadges = [...new Set(outputItems.map((o) => o.badge).filter((b): b is string => typeof b === "string" && b.length > 0 && !genericTags.has(b)))].slice(0, 3);
  if (uniqueBadges.length >= 2) {
    return { left, right: uniqueBadges.join(" · ") };
  }
  const shortTitles = outputItems
    .map((o) => o.title)
    .filter((t) => t.length <= 22)
    .slice(0, 3);
  if (shortTitles.length >= 2) {
    return { left, right: shortTitles.join(" · ") };
  }
  const parts: string[] = [];
  if (repo.stars && repo.stars > 0) parts.push(`★ ${repo.stars.toLocaleString("en-US")}`);
  parts.push(repo.installCommand);
  if (repo.license) parts.push(repo.license);
  return { left, right: parts.join(" · ") };
}

function buildDefaultOutputLines(repo: RepoInfo): string[] | undefined {
  const isShell = /^(bash|sh|shell|zsh|console)$/.test(repo.codeSample.lang.toLowerCase());
  if (!isShell) return undefined;
  if (repo.codeSample.outputLines && repo.codeSample.outputLines.length > 0) {
    return repo.codeSample.outputLines;
  }
  return [
    `Loaded ${repo.name}${repo.version ? " " + repo.version : ""}`,
    "Completed with zero external API keys",
    `Ready to ship (${repo.license || "open source"})`
  ];
}

export function buildStoryboard(
  repo: RepoInfo,
  options: BuildStoryboardOptions = {}
): Storyboard {
  const theme: Theme = options.theme ?? "dark";
  const aspect: Aspect = options.aspect ?? "16:9";
  const width = aspect === "9:16" ? 1080 : 1920;
  const height = aspect === "9:16" ? 1920 : 1080;
  const fps = options.fps ?? 30;
  const durationSec = Math.max(2, options.durationSec ?? 15);
  const audio = options.audio ?? true;

  const hasScreenshot = Boolean(repo.screenshotDataUrl);

  const weights = hasScreenshot
    ? {
        hero: 0.17,
        problem: 0.21,
        code: 0.23,
        features: 0.16,
        screenshot: 0.10,
        outro: 0.13
      }
    : {
        hero: 0.18,
        problem: 0.23,
        code: 0.25,
        features: 0.19,
        screenshot: 0,
        outro: 0.15
      };

  const scenes: Scene[] = [];
  let cursor = 0;

  type SceneDraft = Scene extends infer S
    ? S extends Scene
      ? Omit<S, "startSec" | "durationSec">
      : never
    : never;

  const pushScene = (scene: SceneDraft, weight: number, isLast = false) => {
    const dur = isLast ? round3(durationSec - cursor) : round3(durationSec * weight);
    scenes.push({ ...scene, startSec: round3(cursor), durationSec: dur } as Scene);
    cursor = round3(cursor + dur);
  };

  const badgeParts: string[] = [];
  if (repo.version) badgeParts.push(repo.version);
  if (repo.license) badgeParts.push(repo.license);
  const badge = badgeParts.length > 0 ? badgeParts.join(" · ") : "OPEN SOURCE";

  const inputItems = buildInputItems(repo);
  const outputItems = buildOutputItems(repo);
  const transformStrip = buildTransformStrip(repo, inputItems, outputItems);

  pushScene(
    {
      id: "scene-hero",
      kind: "hero",
      eyebrow: repo.ownerRepo ? repo.ownerRepo : "LAUNCH FILM",
      title: repo.name,
      tagline: repo.tagline,
      badge,
      transformStrip
    },
    weights.hero
  );

  pushScene(
    {
      id: "scene-problem",
      kind: "problem",
      label: "WHAT YOU GET",
      statement: repo.problem,
      subline:
        repo.commits && repo.commits > 1
          ? `Built in the open · ${repo.commits} commits`
          : "One command · Deterministic · Open source",
      inputLabel: "INPUT · YOUR REPO",
      inputItems,
      outputLabel: "OUTPUT · WHAT YOU GET",
      outputItems
    },
    weights.problem
  );

  pushScene(
    {
      id: "scene-code",
      kind: "code",
      label: "RUN IT IN ONE COMMAND",
      lang: repo.codeSample.lang,
      filename: repo.codeSample.filename || "terminal",
      code: repo.codeSample.code,
      outputLines: buildDefaultOutputLines(repo)
    },
    weights.code
  );

  pushScene(
    {
      id: "scene-features",
      kind: "features",
      label: "BUILT FOR SHIPPING",
      items: repo.features.slice(0, 4)
    },
    weights.features
  );

  if (hasScreenshot && repo.screenshotDataUrl) {
    pushScene(
      {
        id: "scene-screenshot",
        kind: "screenshot",
        label: "IN ACTION",
        imageDataUrl: repo.screenshotDataUrl,
        caption: repo.screenshotCaption || `${repo.name} preview`
      },
      weights.screenshot
    );
  }

  pushScene(
    {
      id: "scene-outro",
      kind: "outro",
      title: repo.name,
      installCommand: repo.installCommand,
      repoUrl: repo.url,
      stars: repo.stars,
      license: repo.license,
      version: repo.version,
      closingLine: repo.name === "releel" ? "One command. Same crisp film every release." : repo.tagline
    },
    weights.outro,
    true
  );

  return {
    version: 1,
    meta: {
      name: repo.name,
      ownerRepo: repo.ownerRepo,
      theme,
      aspect,
      width,
      height,
      fps,
      durationSec,
      audio
    },
    scenes
  };
}
