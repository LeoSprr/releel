export type Theme = "dark" | "light" | "terminal";
export type Aspect = "16:9" | "9:16";

export interface FeatureItem {
  title: string;
  detail?: string;
  tag?: string;
}

export interface CodeSample {
  lang: string;
  code: string;
  filename?: string;
  outputLines?: string[];
}

export interface RepoInfo {
  source: "local" | "github";
  name: string;
  ownerRepo?: string;
  url?: string;
  version?: string;
  license?: string;
  tagline: string;
  problem: string;
  features: FeatureItem[];
  codeSample: CodeSample;
  installCommand: string;
  detectedFiles?: string[];
  screenshotDataUrl?: string;
  screenshotCaption?: string;
  stars?: number;
  commits?: number;
  latestTag?: string;
}

export type SceneKind =
  | "hero"
  | "problem"
  | "code"
  | "features"
  | "screenshot"
  | "outro";

export interface SceneBase {
  id: string;
  kind: SceneKind;
  startSec: number;
  durationSec: number;
}

export interface HeroScene extends SceneBase {
  kind: "hero";
  title: string;
  tagline: string;
  badge?: string;
  eyebrow: string;
  transformStrip?: {
    left: string;
    right: string;
  };
}

export interface IoInputItem {
  label: string;
  detail?: string;
}

export interface IoOutputItem {
  title: string;
  badge?: string;
  detail?: string;
}

export interface ProblemScene extends SceneBase {
  kind: "problem";
  label: string;
  statement: string;
  subline?: string;
  inputLabel: string;
  inputItems: IoInputItem[];
  outputLabel: string;
  outputItems: IoOutputItem[];
}

export interface CodeScene extends SceneBase {
  kind: "code";
  label: string;
  lang: string;
  filename: string;
  code: string;
  outputLines?: string[];
}

export interface FeaturesScene extends SceneBase {
  kind: "features";
  label: string;
  items: FeatureItem[];
}

export interface ScreenshotScene extends SceneBase {
  kind: "screenshot";
  label: string;
  imageDataUrl: string;
  caption?: string;
}

export interface OutroScene extends SceneBase {
  kind: "outro";
  title: string;
  installCommand: string;
  repoUrl?: string;
  stars?: number;
  license?: string;
  version?: string;
  closingLine?: string;
}

export type Scene =
  | HeroScene
  | ProblemScene
  | CodeScene
  | FeaturesScene
  | ScreenshotScene
  | OutroScene;

export interface Storyboard {
  version: 1;
  meta: {
    name: string;
    ownerRepo?: string;
    theme: Theme;
    aspect: Aspect;
    width: number;
    height: number;
    fps: number;
    durationSec: number;
    audio: boolean;
  };
  scenes: Scene[];
}

export interface RenderOptions {
  outDir: string;
  gif?: boolean;
  saveStoryboard?: boolean;
  chromePath?: string;
  quiet?: boolean;
}

export interface RenderResult {
  mp4Path: string;
  gifPath?: string;
  storyboardPath?: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  elapsedMs: number;
}
