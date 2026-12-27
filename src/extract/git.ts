import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface GitInfo {
  ownerRepo?: string;
  latestTag?: string;
  commits?: number;
}

async function runGit(cwd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      timeout: 3000
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

export function parseGitHubOwnerRepo(remoteUrl: string): string | undefined {
  const cleaned = remoteUrl.trim().replace(/\.git$/, "");
  const ssh = cleaned.match(/github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/);
  if (ssh) return ssh[1];
  return undefined;
}

export async function readGitInfo(cwd: string): Promise<GitInfo> {
  const [remoteUrl, latestTag, commitCountStr] = await Promise.all([
    runGit(cwd, ["remote", "get-url", "origin"]),
    runGit(cwd, ["describe", "--tags", "--abbrev=0"]),
    runGit(cwd, ["rev-list", "--count", "HEAD"])
  ]);

  const ownerRepo = remoteUrl ? parseGitHubOwnerRepo(remoteUrl) : undefined;
  const commits = commitCountStr && /^\d+$/.test(commitCountStr)
    ? Number.parseInt(commitCountStr, 10)
    : undefined;

  return {
    ownerRepo,
    latestTag: latestTag ?? undefined,
    commits
  };
}
