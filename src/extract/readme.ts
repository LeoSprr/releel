import { marked, type Tokens } from "marked";
import type { CodeSample, FeatureItem } from "../types.js";

export interface ParsedReadme {
  title?: string;
  tagline?: string;
  problem?: string;
  features: FeatureItem[];
  codeSample?: CodeSample;
  screenshotPath?: string;
  screenshotAlt?: string;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function isBadgeUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("shields.io") ||
    lower.includes("badgen.net") ||
    lower.includes("badge") ||
    lower.includes("codecov.io") ||
    lower.includes("travis-ci") ||
    lower.includes("circleci") ||
    lower.includes("star-history") ||
    lower.includes("sponsor") ||
    lower.includes("logo") ||
    lower.includes("icon") ||
    lower.includes("avatar") ||
    (lower.includes("github.com") && lower.includes("/workflows/")) ||
    lower.endsWith(".svg") ||
    lower.endsWith(".gif")
  );
}

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  const cut = str.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

export function inferFeatureTag(title: string, detail = ""): string {
  const combined = `${title} ${detail}`.toLowerCase();
  if (/zero llm|no llm|api key|offline/.test(combined)) return "0 API KEYS";
  if (/16:9|9:16|vertical|gif|mp4/.test(combined)) return "16:9 · 9:16 · GIF";
  if (/github action|release|ci\b|workflow/.test(combined)) return "CI / ACTION";
  if (/deterministic|reproducible|sha-256|identical/.test(combined)) return "DETERMINISTIC";
  if (/audio|wav|bpm|beat|sound/.test(combined)) return "120 BPM AUDIO";
  if (/scene|motion|storyboard|kinetic/.test(combined)) return "5–6 SCENES";
  if (/zero daemon|zero config|zero dep|tiny|fast|millisecond/.test(combined)) return "INSTANT";
  if (/cross-platform|linux|macos|windows/.test(combined)) return "CROSS-PLATFORM";
  if (/mit|open source|license/.test(combined)) return "OPEN SOURCE";
  return "INCLUDED";
}

function cleanDetail(text: string): string {
  return stripInlineMarkdown(text)
    .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]*[-–—:]\s*/u, "")
    .trim();
}

function parseFeatureText(raw: string): FeatureItem | null {
  const boldMatch = raw.trim().match(/^\*\*([^*]{2,64})\*\*\s*(?:[:—–-]\s*|\s+)(.+)$/);
  if (boldMatch) {
    const title = stripInlineMarkdown(boldMatch[1]).replace(/[:—–-]\s*$/, "").trim();
    const detail = truncate(cleanDetail(boldMatch[2]), 84);
    if (title) return { title, detail: detail || undefined, tag: inferFeatureTag(title, detail) };
  }

  const cleaned = stripInlineMarkdown(raw);
  if (!cleaned || cleaned.length < 4) return null;

  const sepMatch = cleaned.match(/^([^:—–]{2,52})\s*(?:—|–|:\s|\s-\s)\s*(.+)$/);
  if (sepMatch) {
    const title = sepMatch[1].trim();
    const detail = truncate(sepMatch[2].trim(), 76);
    return { title, detail, tag: inferFeatureTag(title, detail) };
  }
  const title = truncate(cleaned, 56);
  return { title, tag: inferFeatureTag(title) };
}

function normalizeCodeBlock(lang: string | undefined, text: string): CodeSample {
  const normalizedLang = (lang || "bash").trim().toLowerCase().split(/\s+/)[0] || "bash";
  const isShell = /^(bash|sh|shell|zsh|console)$/.test(normalizedLang);
  const rawLines = text.replace(/\r\n/g, "\n").trim().split("\n");

  const filenameMap: Record<string, string> = {
    bash: "terminal",
    sh: "terminal",
    shell: "terminal",
    zsh: "terminal",
    console: "terminal",
    ts: "index.ts",
    typescript: "index.ts",
    js: "index.js",
    javascript: "index.js",
    py: "main.py",
    python: "main.py",
    rs: "main.rs",
    rust: "main.rs",
    go: "main.go",
    json: "config.json",
    yaml: "workflow.yml",
    yml: "workflow.yml"
  };

  if (isShell) {
    const cmdLines: string[] = [];
    const outputLines: string[] = [];
    let seenCommand = false;

    for (const rawLine of rawLines) {
      const line = rawLine.trimEnd();
      if (!line.trim()) continue;
      const trimmed = line.trim();
      if (trimmed.startsWith("✓") || trimmed.startsWith("✔") || trimmed.startsWith("->") || trimmed.startsWith("→")) {
        outputLines.push(trimmed.replace(/^(?:✓|✔|->|→)\s*/, ""));
      } else if (seenCommand && trimmed.startsWith("#")) {
        outputLines.push(trimmed.replace(/^#\s*/, ""));
      } else {
        seenCommand = true;
        cmdLines.push(line.length > 82 ? line.slice(0, 81) + "…" : line);
      }
    }

    return {
      lang: normalizedLang,
      code: (cmdLines.length > 0 ? cmdLines : rawLines.slice(0, 4)).slice(0, 4).join("\n"),
      filename: filenameMap[normalizedLang] ?? "terminal",
      outputLines: outputLines.length > 0 ? outputLines.slice(0, 4) : undefined
    };
  }

  const lines = rawLines.slice(0, 8).map((l) => (l.length > 82 ? l.slice(0, 81) + "…" : l));
  return {
    lang: normalizedLang,
    code: lines.join("\n"),
    filename: filenameMap[normalizedLang] ?? `example.${normalizedLang}`
  };
}

function extractImageFromRaw(raw: string): { path: string; alt: string } | null {
  const mdImg = raw.match(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/);
  if (mdImg && !isBadgeUrl(mdImg[2])) {
    return { alt: mdImg[1].trim(), path: mdImg[2].trim() };
  }
  const htmlImg = raw.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
  if (htmlImg && !isBadgeUrl(htmlImg[1])) {
    const altMatch = htmlImg[0].match(/alt=["']([^"']*)["']/i);
    return { alt: altMatch?.[1]?.trim() ?? "", path: htmlImg[1].trim() };
  }
  return null;
}

export function parseReadme(markdown: string): ParsedReadme {
  const tokens = marked.lexer(markdown);
  const result: ParsedReadme = {
    features: []
  };

  let currentHeading = "";
  const paragraphs: Array<{ text: string; heading: string }> = [];

  for (const token of tokens) {
    if (!result.screenshotPath && "raw" in token && typeof token.raw === "string") {
      const img = extractImageFromRaw(token.raw);
      if (img) {
        result.screenshotPath = img.path;
        result.screenshotAlt = img.alt;
      }
    }

    if (token.type === "heading") {
      const h = token as Tokens.Heading;
      const text = stripInlineMarkdown(h.text);
      currentHeading = text.toLowerCase();
      if (h.depth === 1 && !result.title && text) {
        result.title = text;
      }
      continue;
    }

    if (token.type === "paragraph") {
      const p = token as Tokens.Paragraph;
      const text = stripInlineMarkdown(p.text);
      if (text.length >= 16) {
        paragraphs.push({ text, heading: currentHeading });
      }
      continue;
    }

    if (token.type === "code" && !result.codeSample) {
      const c = token as Tokens.Code;
      if (c.text.trim().length > 0) {
        result.codeSample = normalizeCodeBlock(c.lang, c.text);
      }
      continue;
    }

    if (token.type === "list" && result.features.length < 4) {
      const list = token as Tokens.List;
      const looksLikeFeatures =
        currentHeading === "" ||
        /feature|why|highlight|what|capabilit|built|benefit|included|key|get|output/.test(currentHeading);
      if (looksLikeFeatures || result.features.length === 0) {
        for (const item of list.items) {
          if (result.features.length >= 4) break;
          const firstPara = (item.text.split(/\n\s*\n/)[0] ?? item.text).replace(/\n\s*[-*]\s.*$/s, "").replace(/\s+/g, " ").trim();
          const firstLine = firstPara;
          const parsed = parseFeatureText(firstLine);
          if (parsed) result.features.push(parsed);
        }
      }
    }
  }

  if (paragraphs.length > 0) {
    result.tagline = truncate(paragraphs[0].text, 118);
  }

  const problemPara =
    paragraphs.find((p) => /why|problem|motivation|challenge|pain|story/.test(p.heading)) ??
    paragraphs[1] ??
    paragraphs[0];

  if (problemPara) {
    const sentences = problemPara.text.match(/[^.!?]+[.!?]+/g);
    const chosen = sentences && sentences[0].length >= 24 ? sentences[0].trim() : problemPara.text;
    result.problem = truncate(chosen, 120);
  }

  return result;
}
