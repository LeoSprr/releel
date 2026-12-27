export interface GitHubMeta {
  name?: string;
  description?: string;
  stars?: number;
  license?: string;
  defaultBranch?: string;
  homepage?: string;
}

async function fetchWithTimeout(url: string, timeoutMs = 5000): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "releel-cli/0.1.0",
        Accept: "application/vnd.github+json"
      }
    });
    return res.ok ? res : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchGitHubMeta(ownerRepo: string): Promise<GitHubMeta> {
  const res = await fetchWithTimeout(`https://api.github.com/repos/${ownerRepo}`);
  if (!res) return {};
  try {
    const data = (await res.json()) as Record<string, unknown>;
    const licenseObj = data.license as { spdx_id?: string } | null | undefined;
    const spdx = licenseObj?.spdx_id && licenseObj.spdx_id !== "NOASSERTION" ? licenseObj.spdx_id : undefined;
    return {
      name: typeof data.name === "string" ? data.name : undefined,
      description: typeof data.description === "string" ? data.description : undefined,
      stars: typeof data.stargazers_count === "number" ? data.stargazers_count : undefined,
      license: spdx,
      defaultBranch: typeof data.default_branch === "string" ? data.default_branch : "main"
    };
  } catch {
    return {};
  }
}

export async function fetchGitHubRawFile(
  ownerRepo: string,
  branch: string,
  filePath: string
): Promise<string | null> {
  const cleanPath = filePath.replace(/^\.\//, "").replace(/^\//, "");
  const res = await fetchWithTimeout(
    `https://raw.githubusercontent.com/${ownerRepo}/${branch}/${cleanPath}`
  );
  if (!res) return null;
  try {
    return await res.text();
  } catch {
    return null;
  }
}

export async function fetchImageAsDataUrl(url: string): Promise<string | undefined> {
  const res = await fetchWithTimeout(url, 6000);
  if (!res) return undefined;
  try {
    const contentType = res.headers.get("content-type") || "image/png";
    if (!contentType.startsWith("image/")) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return undefined;
    return `data:${contentType.split(";")[0]};base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}
