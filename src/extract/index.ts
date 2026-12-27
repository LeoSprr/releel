import { access, readFile, stat } from "node:fs/promises";
import { basename, extname, isAbsolute, join, resolve } from "node:path";
import type { RepoInfo } from "../types.js";
import { readGitInfo, parseGitHubOwnerRepo } from "./git.js";
import { fetchGitHubMeta, fetchGitHubRawFile, fetchImageAsDataUrl } from "./github.js";
import {
  parseCargoToml,
  parseGoMod,
  parsePackageJson,
  parsePyprojectToml,
  readLocalManifest,
  type ManifestInfo
} from "./manifest.js";
import { parseReadme } from "./readme.js";

const OWNER_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isDirectory();
  } catch {
    return false;
  }
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function detectRepoFiles(dir: string): Promise<string[]> {
  const candidates = [
    "README.md",
    "package.json",
    "pyproject.toml",
    "Cargo.toml",
    "go.mod",
    "action.yml",
    ".git"
  ];
  const found: string[] = [];
  const checks = await Promise.all(candidates.map((f) => fileExists(join(dir, f))));
  for (let i = 0; i < candidates.length; i++) {
    if (checks[i]) found.push(candidates[i] === ".git" ? "git log & tags" : candidates[i]);
  }
  return found;
}

async function readLocalImageDataUrl(repoDir: string, imgPath: string): Promise<string | undefined> {
  if (/^https?:\/\//i.test(imgPath)) {
    return fetchImageAsDataUrl(imgPath);
  }
  const fullPath = isAbsolute(imgPath) ? imgPath : resolve(repoDir, imgPath);
  try {
    const buf = await readFile(fullPath);
    if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return undefined;
    const ext = extname(fullPath).toLowerCase();
    const mimeMap: Record<string, string> = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp"
    };
    const mime = mimeMap[ext];
    if (!mime) return undefined;
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}

async function readLocalReadme(dir: string): Promise<string> {
  for (const name of ["README.md", "readme.md", "Readme.md", "README.MD"]) {
    try {
      return await readFile(join(dir, name), "utf8");
    } catch {
      // try next
    }
  }
  return "";
}

export interface ExtractOptions {
  offline?: boolean;
}

export async function extractRepoInfo(
  target: string,
  options: ExtractOptions = {}
): Promise<RepoInfo> {
  const localDir = resolve(target);
  const localExists = await isDirectory(localDir);

  if (!localExists && OWNER_REPO_RE.test(target.trim())) {
    return extractFromGitHub(target.trim());
  }

  if (!localExists) {
    throw new Error(`Target "${target}" is neither an existing directory nor an owner/repo slug.`);
  }

  const [readmeRaw, manifest, gitInfo, detectedFiles] = await Promise.all([
    readLocalReadme(localDir),
    readLocalManifest(localDir),
    readGitInfo(localDir),
    detectRepoFiles(localDir)
  ]);

  const readme = parseReadme(readmeRaw);
  const ownerRepo =
    gitInfo.ownerRepo ??
    (manifest.repoUrl ? parseGitHubOwnerRepo(manifest.repoUrl) : undefined);

  const ghMeta =
    ownerRepo && !options.offline ? await fetchGitHubMeta(ownerRepo) : {};

  const name = manifest.name || readme.title || ghMeta.name || basename(localDir);
  const version = gitInfo.latestTag || (manifest.version ? `v${manifest.version.replace(/^v/, "")}` : undefined);
  const license = manifest.license || ghMeta.license;
  const tagline =
    manifest.description ||
    readme.tagline ||
    ghMeta.description ||
    `Open-source project ${name}.`;
  const problem = readme.problem || tagline;
  const installCommand =
    manifest.installCommand ||
    (ownerRepo ? `git clone https://github.com/${ownerRepo}` : `npx ${name}`);

  const features =
    readme.features.length > 0
      ? readme.features.slice(0, 4)
      : [
          { title: "Fast local workflow", detail: "Runs directly from your repository with zero setup.", tag: "INSTANT" },
          { title: "Clean developer DX", detail: "Built for modern engineering teams and automation.", tag: "CLI" },
          { title: "Open source", detail: `Licensed under ${license || "MIT"} for transparent use.`, tag: license || "MIT" }
        ];

  const codeSample = readme.codeSample ?? {
    lang: "bash",
    filename: "terminal",
    code: `$ ${installCommand}`
  };

  let screenshotDataUrl: string | undefined;
  if (readme.screenshotPath) {
    screenshotDataUrl = await readLocalImageDataUrl(localDir, readme.screenshotPath);
  }

  return {
    source: "local",
    name,
    ownerRepo,
    url: ownerRepo ? `github.com/${ownerRepo}` : undefined,
    version,
    license,
    tagline,
    problem,
    features,
    codeSample,
    installCommand,
    detectedFiles,
    screenshotDataUrl,
    screenshotCaption: readme.screenshotAlt || undefined,
    stars: ghMeta.stars && ghMeta.stars > 0 ? ghMeta.stars : undefined,
    commits: gitInfo.commits,
    latestTag: gitInfo.latestTag
  };
}

async function extractFromGitHub(ownerRepo: string): Promise<RepoInfo> {
  const ghMeta = await fetchGitHubMeta(ownerRepo);
  const branch = ghMeta.defaultBranch || "main";

  const [readmeRaw, pkgRaw, pyRaw, cargoRaw, goRaw] = await Promise.all([
    fetchGitHubRawFile(ownerRepo, branch, "README.md"),
    fetchGitHubRawFile(ownerRepo, branch, "package.json"),
    fetchGitHubRawFile(ownerRepo, branch, "pyproject.toml"),
    fetchGitHubRawFile(ownerRepo, branch, "Cargo.toml"),
    fetchGitHubRawFile(ownerRepo, branch, "go.mod")
  ]);

  const detectedFiles: string[] = [];
  if (readmeRaw) detectedFiles.push("README.md");
  let manifest: ManifestInfo = {};
  if (pkgRaw) {
    manifest = parsePackageJson(pkgRaw);
    detectedFiles.push("package.json");
  } else if (pyRaw) {
    manifest = parsePyprojectToml(pyRaw);
    detectedFiles.push("pyproject.toml");
  } else if (cargoRaw) {
    manifest = parseCargoToml(cargoRaw);
    detectedFiles.push("Cargo.toml");
  } else if (goRaw) {
    manifest = parseGoMod(goRaw);
    detectedFiles.push("go.mod");
  }
  detectedFiles.push("GitHub metadata");

  let resolvedReadme = readmeRaw || "";
  if (resolvedReadme.trim().split("\n").length === 1 && resolvedReadme.trim().endsWith(".md")) {
    const targetPath = resolvedReadme.trim().replace(/^\//, "");
    const linked = await fetchGitHubRawFile(ownerRepo, branch, targetPath);
    if (linked) resolvedReadme = linked;
  }

  const readme = parseReadme(resolvedReadme);
  const repoShortName = ownerRepo.split("/")[1] || ownerRepo;
  const cleanManifestName = manifest.name && !/monorepo/i.test(manifest.name) ? manifest.name : undefined;
  const name = cleanManifestName || readme.title || ghMeta.name || repoShortName;
  const cleanVersion = manifest.version && manifest.version !== "0.0.0" ? manifest.version : undefined;
  const version = cleanVersion ? `v${cleanVersion.replace(/^v/, "")}` : undefined;
  const license = manifest.license || ghMeta.license;
  const tagline =
    ghMeta.description ||
    manifest.description ||
    readme.tagline ||
    `Open-source project ${name}.`;
  const problem = readme.problem || tagline;
  const installCommand =
    manifest.installCommand || `git clone https://github.com/${ownerRepo}`;

  const features =
    readme.features.length > 0
      ? readme.features.slice(0, 4)
      : [
          { title: "Open source", detail: `Hosted on github.com/${ownerRepo}.`, tag: "OPEN SOURCE" },
          { title: "Ready to run", detail: `Install with ${installCommand}.`, tag: "INSTANT" },
          { title: "Transparent license", detail: `Released under ${license || "open-source"} license.`, tag: license || "MIT" }
        ];

  const codeSample = readme.codeSample ?? {
    lang: "bash",
    filename: "terminal",
    code: `$ ${installCommand}`
  };

  let screenshotDataUrl: string | undefined;
  if (readme.screenshotPath) {
    const imgUrl = /^https?:\/\//i.test(readme.screenshotPath)
      ? readme.screenshotPath
      : `https://raw.githubusercontent.com/${ownerRepo}/${branch}/${readme.screenshotPath.replace(/^\.\//, "")}`;
    screenshotDataUrl = await fetchImageAsDataUrl(imgUrl);
  }

  return {
    source: "github",
    name,
    ownerRepo,
    url: `github.com/${ownerRepo}`,
    version,
    license,
    tagline,
    problem,
    features,
    codeSample,
    installCommand,
    detectedFiles,
    screenshotDataUrl,
    screenshotCaption: readme.screenshotAlt || undefined,
    stars: ghMeta.stars
  };
}
