export type TokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "flag"
  | "command"
  | "prompt"
  | "punct";

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  "import", "export", "from", "const", "let", "var", "function", "async", "await",
  "return", "if", "else", "for", "of", "in", "new", "class", "type", "interface",
  "def", "class", "with", "as", "try", "except", "fn", "pub", "use", "struct",
  "impl", "mod", "package", "func", "go", "true", "false", "null", "undefined", "None"
]);

const SHELL_CMDS = new Set([
  "npx", "npm", "pnpm", "yarn", "bun", "git", "curl", "docker", "pip", "uv",
  "cargo", "go", "node", "python", "python3", "releel", "cd", "mkdir", "echo"
]);

export function tokenizeCode(code: string, lang: string): CodeToken[] {
  const isShell = /^(bash|sh|shell|zsh|console)$/.test(lang.toLowerCase());
  const tokens: CodeToken[] = [];
  const lines = code.split("\n");

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    let i = 0;
    let atLineStart = true;

    while (i < line.length) {
      // Whitespace
      if (/\s/.test(line[i])) {
        let j = i;
        while (j < line.length && /\s/.test(line[j])) j++;
        tokens.push({ kind: "plain", text: line.slice(i, j) });
        i = j;
        continue;
      }

      // Shell prompt "$ "
      if (isShell && atLineStart && line[i] === "$" && (i + 1 === line.length || line[i + 1] === " ")) {
        tokens.push({ kind: "prompt", text: "$" });
        i++;
        atLineStart = false;
        continue;
      }

      // Comments (# or //)
      if (line[i] === "#" || (line[i] === "/" && line[i + 1] === "/")) {
        tokens.push({ kind: "comment", text: line.slice(i) });
        i = line.length;
        continue;
      }

      // Strings
      if (line[i] === '"' || line[i] === "'" || line[i] === "`") {
        const quote = line[i];
        let j = i + 1;
        while (j < line.length && line[j] !== quote) {
          if (line[j] === "\\") j++;
          j++;
        }
        if (j < line.length) j++;
        tokens.push({ kind: "string", text: line.slice(i, j) });
        i = j;
        atLineStart = false;
        continue;
      }

      // CLI flags (--flag or -f)
      if (isShell && line[i] === "-" && i + 1 < line.length && /[A-Za-z-]/.test(line[i + 1])) {
        let j = i;
        while (j < line.length && /[A-Za-z0-9_-]/.test(line[j])) j++;
        tokens.push({ kind: "flag", text: line.slice(i, j) });
        i = j;
        atLineStart = false;
        continue;
      }

      // Numbers
      if (/[0-9]/.test(line[i])) {
        let j = i;
        while (j < line.length && /[0-9._]/.test(line[j])) j++;
        tokens.push({ kind: "number", text: line.slice(i, j) });
        i = j;
        atLineStart = false;
        continue;
      }

      // Identifiers / words
      if (/[A-Za-z_$]/.test(line[i])) {
        let j = i;
        while (j < line.length && /[A-Za-z0-9_$-]/.test(line[j])) j++;
        const word = line.slice(i, j);
        if (isShell && SHELL_CMDS.has(word)) {
          tokens.push({ kind: "command", text: word });
        } else if (!isShell && KEYWORDS.has(word)) {
          tokens.push({ kind: "keyword", text: word });
        } else {
          tokens.push({ kind: "plain", text: word });
        }
        i = j;
        atLineStart = false;
        continue;
      }

      // Punctuation
      tokens.push({ kind: "punct", text: line[i] });
      i++;
      atLineStart = false;
    }

    if (lineIdx < lines.length - 1) {
      tokens.push({ kind: "plain", text: "\n" });
    }
  }

  return tokens;
}
