import { readFile } from "node:fs/promises";
import { join } from "node:path";

export interface ManifestInfo {
  name?: string;
  version?: string;
  description?: string;
  license?: string;
  installCommand?: string;
  repoUrl?: string;
}

async function readIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

export function parsePackageJson(raw: string): ManifestInfo {
  try {
    const pkg = JSON.parse(raw) as Record<string, unknown>;
    const name = typeof pkg.name === "string" ? pkg.name : undefined;
    const version = typeof pkg.version === "string" ? pkg.version : undefined;
    const description = typeof pkg.description === "string" ? pkg.description : undefined;
    const license = typeof pkg.license === "string" ? pkg.license : undefined;
    const hasBin = pkg.bin !== undefined;
    let repoUrl: string | undefined;
    if (typeof pkg.repository === "string") {
      repoUrl = pkg.repository;
    } else if (pkg.repository && typeof pkg.repository === "object" && "url" in pkg.repository) {
      const url = (pkg.repository as { url?: unknown }).url;
      if (typeof url === "string") repoUrl = url;
    }
    const installCommand = name
      ? hasBin
        ? `npx ${name} .`
        : `npm install ${name}`
      : undefined;
    return { name, version, description, license, installCommand, repoUrl };
  } catch {
    return {};
  }
}

export function parsePyprojectToml(raw: string): ManifestInfo {
  const name = raw.match(/^\s*name\s*=\s*["']([^"']+)["']/m)?.[1];
  const version = raw.match(/^\s*version\s*=\s*["']([^"']+)["']/m)?.[1];
  const description = raw.match(/^\s*description\s*=\s*["']([^"']+)["']/m)?.[1];
  return {
    name,
    version,
    description,
    installCommand: name ? `pip install ${name}` : undefined
  };
}

export function parseCargoToml(raw: string): ManifestInfo {
  const name = raw.match(/^\s*name\s*=\s*["']([^"']+)["']/m)?.[1];
  const version = raw.match(/^\s*version\s*=\s*["']([^"']+)["']/m)?.[1];
  const description = raw.match(/^\s*description\s*=\s*["']([^"']+)["']/m)?.[1];
  const license = raw.match(/^\s*license\s*=\s*["']([^"']+)["']/m)?.[1];
  return {
    name,
    version,
    description,
    license,
    installCommand: name ? `cargo install ${name}` : undefined
  };
}

export function parseGoMod(raw: string): ManifestInfo {
  const mod = raw.match(/^\s*module\s+(\S+)/m)?.[1];
  const name = mod ? mod.split("/").pop() : undefined;
  return {
    name,
    installCommand: mod ? `go get ${mod}` : undefined
  };
}

export async function readLocalManifest(dir: string): Promise<ManifestInfo> {
  const pkgRaw = await readIfExists(join(dir, "package.json"));
  if (pkgRaw) return parsePackageJson(pkgRaw);

  const pyRaw = await readIfExists(join(dir, "pyproject.toml"));
  if (pyRaw) return parsePyprojectToml(pyRaw);

  const cargoRaw = await readIfExists(join(dir, "Cargo.toml"));
  if (cargoRaw) return parseCargoToml(cargoRaw);

  const goRaw = await readIfExists(join(dir, "go.mod"));
  if (goRaw) return parseGoMod(goRaw);

  return {};
}
