import { access } from "node:fs/promises";
import puppeteer, { type Browser } from "puppeteer-core";

const CANDIDATE_PATHS = [
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
].filter((p): p is string => Boolean(p));

async function isExecutable(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function findChromeExecutable(explicitPath?: string): Promise<string> {
  if (explicitPath) {
    if (await isExecutable(explicitPath)) return explicitPath;
    throw new Error(`Specified Chrome executable not found: ${explicitPath}`);
  }
  for (const candidate of CANDIDATE_PATHS) {
    if (await isExecutable(candidate)) return candidate;
  }
  throw new Error(
    "Could not find Chrome or Chromium on your system. Install Google Chrome/Chromium or set CHROME_PATH."
  );
}

export async function launchHeadlessChrome(explicitPath?: string): Promise<Browser> {
  const executablePath = await findChromeExecutable(explicitPath);
  return puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu-sandbox",
      "--font-render-hinting=none",
      "--disable-font-subpixel-positioning"
    ]
  });
}
