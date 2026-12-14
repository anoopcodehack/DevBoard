#!/usr/bin/env node
/*
 * DevBoard CLI — zero-dependency developer CLI for creating tasks, listing active work,
 * and scanning repositories for // TODO: / // FIXME: annotations into DevBoard cards.
 *
 * Usage:
 *   DEVBOARD_TOKEN=db_live_xxx node cli/index.js add "Fix auth race" --priority=high --tags=auth,bug --code="src/auth.js:12"
 *   DEVBOARD_TOKEN=db_live_xxx node cli/index.js list
 *   DEVBOARD_TOKEN=db_live_xxx node cli/index.js scan ./src --dry-run
 *   npm test 2>&1 | DEVBOARD_TOKEN=db_live_xxx node cli/index.js capture
 *   DEVBOARD_TOKEN=db_live_xxx node cli/index.js capture -- node app.js
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const readline = require("readline/promises");
const { getConfigPath, loadConfig, apiRequest } = require("./client");

function parseFlags(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else {
        const key = arg.slice(2);
        const next = args[i + 1];
        if (next && !next.startsWith("--")) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

const CODE_EXTENSIONS = new Set([
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".css",
  ".html",
  ".sh",
]);
const IGNORE_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "coverage"]);

function extToLanguage(ext) {
  switch (ext) {
    case ".js":
    case ".jsx":
      return "javascript";
    case ".ts":
    case ".tsx":
      return "typescript";
    case ".py":
      return "python";
    case ".go":
      return "go";
    case ".rs":
      return "rust";
    case ".sh":
      return "bash";
    default:
      return ext.replace(".", "") || "text";
  }
}

function walkFiles(targetPath, acc = []) {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    if (CODE_EXTENSIONS.has(path.extname(targetPath))) acc.push(targetPath);
    return acc;
  }
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (entry.isFile() && CODE_EXTENSIONS.has(path.extname(entry.name))) acc.push(full);
  }
  return acc;
}

function scanTodosInDir(targetDir) {
  const absTarget = path.resolve(process.cwd(), targetDir || ".");
  if (!fs.existsSync(absTarget)) {
    throw new Error(`Path does not exist: ${targetDir}`);
  }
  const files = walkFiles(absTarget);
  const findings = [];
  const todoRegex = /(?:\/\/|#|\/\*)\s*(TODO|FIXME)\b[:\s-]*(.+?)(?:\*\/)?$/i;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const lines = raw.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx += 1) {
      const match = lines[idx].match(todoRegex);
      if (!match) continue;
      const kind = match[1].toUpperCase();
      const text = match[2].trim();
      if (!text) continue;
      const start = Math.max(0, idx - 1);
      const end = Math.min(lines.length, idx + 4);
      const snippetCode = lines.slice(start, end).join("\n");
      const relPath = path.relative(process.cwd(), filePath).replace(/\\/g, "/");
      findings.push({
        kind,
        text,
        file: relPath,
        line: idx + 1,
        language: extToLanguage(path.extname(filePath)),
        snippetCode,
      });
    }
  }
  return findings;
}

function readStdin() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      resolve("");
      return;
    }
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      process.stdout.write(chunk);
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
  });
}

function findBestSourceLocation(rawText) {
  const candidates = [];
  const patterns = [
    /at\s+(?:[^\s(]+\s+\()?((?:file:\/\/\/)?[^()\r\n]+\.(?:jsx?|tsx?|mjs|cjs|py|go|rs|java)):(\d+)/gi,
    /File\s+"([^"\r\n]+)",\s+line\s+(\d+)/gi,
    /([A-Za-z]:\\[^:\r\n]+\.(?:jsx?|tsx?|mjs|cjs|py|go)|[A-Za-z0-9_./-]+\.(?:jsx?|tsx?|mjs|cjs|py|go)):(\d+)/gi,
  ];

  for (const regex of patterns) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(rawText)) !== null) {
      let filePath = match[1].replace(/^file:\/\/\//i, "");
      if (process.platform === "win32" && /^\/[A-Za-z]:/.test(filePath)) {
        filePath = filePath.slice(1);
      }
      const lineNum = Number(match[2]);
      if (!filePath || !Number.isFinite(lineNum)) continue;
      if (/^node:|internal\//i.test(filePath)) continue;
      candidates.push({ filePath, lineNum });
    }
  }

  // Prefer workspace user files over node_modules
  const userCandidates = candidates.filter((c) => !/node_modules/i.test(c.filePath));
  const ordered = [...userCandidates, ...candidates];

  for (const c of ordered) {
    const resolved = path.isAbsolute(c.filePath)
      ? c.filePath
      : path.resolve(process.cwd(), c.filePath);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return { ...c, resolved };
    }
  }
  return ordered[0] ? { ...ordered[0], resolved: null } : null;
}

function parseCrashOutput(rawText, customTitle) {
  const text = String(rawText || "").trim();
  if (!text) return null;

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);

  const errLine = lines.find((l) =>
    /\b([A-Z][A-Za-z]*Error|Exception|ECONNREFUSED|ENOENT|ERR_[A-Z_]+|FAIL)\b/.test(l)
  );
  const pyErrLine =
    lines[0]?.startsWith("Traceback") && lines.length > 1
      ? lines[lines.length - 1]
      : null;

  const headline = (customTitle || pyErrLine || errLine || lines[0] || "Command failure")
    .replace(/^Error:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

  const title = (
    headline.toLowerCase().startsWith("fix ") ? headline : `Fix ${headline}`
  ).slice(0, 100);

  const loc = findBestSourceLocation(text);
  const displayLoc = loc
    ? `${path.relative(process.cwd(), loc.resolved || loc.filePath).replace(/\\/g, "/")}:${loc.lineNum}`
    : "";

  const snippets = [];
  if (loc?.resolved && fs.existsSync(loc.resolved)) {
    try {
      const srcLines = fs.readFileSync(loc.resolved, "utf8").split(/\r?\n/);
      const start = Math.max(0, loc.lineNum - 5);
      const end = Math.min(srcLines.length, loc.lineNum + 4);
      const excerpt = srcLines
        .slice(start, end)
        .map((line, i) => {
          const num = start + i + 1;
          const mark = num === loc.lineNum ? ">" : " ";
          return `${mark}${String(num).padStart(4, " ")} | ${line}`;
        })
        .join("\n");
      snippets.push({
        language: extToLanguage(path.extname(loc.resolved)),
        code: excerpt,
      });
    } catch {
      // Ignore unreadable files
    }
  }

  snippets.push({
    language: "bash",
    code: lines.slice(0, 25).join("\n"),
  });

  return {
    title,
    description: [
      `Captured from terminal failure: ${headline}`,
      displayLoc ? `Source: ${displayLoc}` : "",
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 500),
    priority: "high",
    status: "backlog",
    tags: ["bug", "cli-capture"],
    snippets,
    subtasks: [
      {
        text: displayLoc ? `Inspect ${displayLoc}` : "Inspect terminal failure log",
        done: false,
      },
      { text: "Fix root cause & re-run failing command", done: false },
    ],
  };
}

function printHelp() {
  console.log(`DevBoard CLI

Commands:
  init [--url=https://...] [--token=db_live_...]   Save .devboardrc.json & verify token
  add "<title>" [--status=backlog|inprogress|review|done] [--priority=low|medium|high] [--tags=a,b] [--code="snippet"] [--lang=javascript]
  list [--status=backlog|inprogress|review|done]
  scan [dir] [--dry-run] [--limit=10] [--status=backlog]
  capture [--title="..."] [-- <command...>]   Capture failing command or piped stderr into a bug card

Environment / Config:
  DEVBOARD_TOKEN   Personal API token (db_live_...)
  DEVBOARD_URL     Server base URL (default: http://localhost:5000)
  .devboardrc.json Optional local JSON { "apiUrl": "...", "token": "..." }
`);
}

async function runInit(flags) {
  let apiUrl = typeof flags.url === "string" ? flags.url.trim() : "";
  let token = typeof flags.token === "string" ? flags.token.trim() : "";

  if (!apiUrl || !token) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (!apiUrl) {
        const answer = await rl.question("DevBoard backend URL [http://localhost:5000]: ");
        apiUrl = answer.trim() || "http://localhost:5000";
      }
      if (!token) {
        const answer = await rl.question("Personal CLI Token (db_live_... from Profile): ");
        token = answer.trim();
      }
    } finally {
      rl.close();
    }
  }

  apiUrl = apiUrl.replace(/\/+$/, "");
  if (!token) throw new Error("Token is required to initialize DevBoard CLI.");

  const me = await apiRequest({ apiUrl, token }, "/api/v1/auth/me");
  const cfgPath = getConfigPath();
  fs.writeFileSync(cfgPath, `${JSON.stringify({ apiUrl, token }, null, 2)}\n`, "utf8");

  const gitignorePath = path.join(process.cwd(), ".gitignore");
  if (fs.existsSync(gitignorePath)) {
    const existing = fs.readFileSync(gitignorePath, "utf8");
    if (!existing.split(/\r?\n/).some((line) => line.trim() === ".devboardrc.json")) {
      fs.appendFileSync(gitignorePath, "\n.devboardrc.json\n", "utf8");
    }
  }

  console.log(`Initialized .devboardrc.json — connected as ${me.name} (${me.email})`);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "-h" || command === "--help") {
    printHelp();
    process.exit(0);
  }

  const { positional, flags } = parseFlags(rest);
  if (command === "init") {
    await runInit(flags);
    return;
  }

  const config = loadConfig();

  if (command === "add") {
    const title = positional.join(" ").trim();
    if (!title) {
      console.error("Error: task title is required. Example: devboard add \"Fix auth race\"");
      process.exit(1);
    }
    const payload = {
      title,
      status: flags.status || "backlog",
      priority: flags.priority || "medium",
      description: flags.description || "",
      tags: flags.tags
        ? String(flags.tags)
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : ["cli"],
    };
    if (flags.code) {
      payload.snippets = [
        {
          title: flags.file || "CLI Snippet",
          language: flags.lang || "javascript",
          code: String(flags.code),
        },
      ];
    }
    const created = await apiRequest(config, "/api/v1/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    console.log(
      `Created #DB-${String(created._id).slice(-4)} [${created.priority}/${created.status}] ${created.title}`
    );
    return;
  }

  if (command === "list") {
    const tasks = await apiRequest(config, "/api/v1/tasks");
    const filtered = flags.status
      ? tasks.filter((t) => t.status === flags.status)
      : tasks;
    if (!filtered.length) {
      console.log("No matching tasks found.");
      return;
    }
    for (const t of filtered) {
      const ref = `#DB-${String(t._id).slice(-4)}`;
      console.log(`${ref}  [${t.status.padEnd(10)}]  (${t.priority.padEnd(6)})  ${t.title}`);
    }
    return;
  }

  if (command === "scan") {
    const targetDir = positional[0] || ".";
    const limit = Number(flags.limit || 20);
    const findings = scanTodosInDir(targetDir).slice(0, limit);
    console.log(`Scanned "${targetDir}": found ${findings.length} TODO/FIXME comment(s).`);
    if (flags["dry-run"]) {
      for (const item of findings) {
        console.log(`- [${item.kind}] ${item.file}:${item.line} -> ${item.text}`);
      }
      return;
    }
    const existing = await apiRequest(config, "/api/v1/tasks");
    const existingTitles = new Set(existing.map((t) => t.title.toLowerCase()));
    let createdCount = 0;
    for (const item of findings) {
      const title = `[${item.kind}] ${item.text} (${item.file}:${item.line})`;
      if (existingTitles.has(title.toLowerCase())) {
        console.log(`Skipped duplicate: ${title}`);
        continue;
      }
      const created = await apiRequest(config, "/api/v1/tasks", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: `Scanned from \`${item.file}:${item.line}\` via DevBoard CLI.`,
          status: flags.status || "backlog",
          priority: item.kind === "FIXME" ? "high" : "medium",
          tags: [item.kind.toLowerCase(), "todo-scan"],
          snippets: [
            {
              title: `${item.file}:${item.line}`,
              language: item.language,
              code: item.snippetCode,
            },
          ],
        }),
      });
      createdCount += 1;
      console.log(`Created #DB-${String(created._id).slice(-4)} -> ${title}`);
    }
    console.log(`Done: created ${createdCount} new DevBoard task(s).`);
    return;
  }

  if (command === "capture") {
    const dashIdx = rest.indexOf("--");
    let rawOutput = "";
    let exitCode = 0;
    let captureTitle = typeof flags.title === "string" ? flags.title : "";

    if (dashIdx !== -1 && rest.slice(dashIdx + 1).length > 0) {
      const cmdArgs = rest.slice(dashIdx + 1);
      const commandLine = cmdArgs
        .map((arg) => (/[\s"]/g.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg))
        .join(" ");
      const res = spawnSync(commandLine, {
        encoding: "utf8",
        shell: true,
      });
      if (res.stdout) process.stdout.write(res.stdout);
      if (res.stderr) process.stderr.write(res.stderr);
      exitCode = typeof res.status === "number" ? res.status : 1;
      rawOutput = `${res.stderr || ""}\n${res.stdout || ""}`.trim();
      if (exitCode === 0 && !flags.force) {
        console.log("DevBoard capture: command succeeded (no card created).");
        return;
      }
    } else {
      rawOutput = await readStdin();
    }

    const payload = parseCrashOutput(rawOutput, captureTitle);
    if (!payload) {
      console.log("DevBoard capture: empty input, nothing captured.");
      process.exit(exitCode);
    }

    const created = await apiRequest(config, "/api/v1/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    console.log(
      `Captured #DB-${String(created._id).slice(-4)} [${created.priority}/${created.status}] ${created.title}`
    );
    if (exitCode !== 0) process.exit(exitCode);
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
