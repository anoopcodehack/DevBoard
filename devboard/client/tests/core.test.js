import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transform } from "sucrase";
import { runSqlSnippet } from "../src/utils/sqlRunner.js";
import { buildQuickCaptureTask } from "../src/utils/quickCapture.js";
import { parseStackTrace } from "../src/utils/parseStackTrace.js";
import { buildAiPrompt } from "../src/utils/buildAiPrompt.js";
import { HOME_LANGUAGES, HOME_TRANSLATIONS } from "../src/utils/homeTranslations.js";
import {
  buildLabRecordHtml,
  computeNextRevisionDate,
  formatDueCountdown,
  isDsaTask,
  isRevisionDue,
} from "../src/utils/studentUtils.js";
import {
  enqueueMutation,
  flushOfflineQueue,
  readOfflineQueue,
  writeOfflineQueue,
} from "../src/utils/offlineQueue.js";

test("runSqlSnippet executes CREATE, INSERT, SELECT WHERE/ORDER/LIMIT and aggregates", () => {
  const res = runSqlSnippet(`
    CREATE TABLE tasks (id INT, title TEXT, points INT);
    INSERT INTO tasks VALUES (1, 'Auth', 5), (2, 'Runner', 8), (3, 'SQL', 3);
    SELECT title, points FROM tasks WHERE points >= 5 ORDER BY points DESC LIMIT 2;
    SELECT COUNT(*) AS total FROM tasks;
  `);

  assert.equal(res.error, null);
  assert.ok(res.logs.some((l) => l.text.includes("Runner") && l.text.includes("Auth")));
  assert.ok(res.logs.some((l) => l.text.includes("total") && l.text.includes("3")));
});

test("sucrase strips TypeScript types for sandbox execution", () => {
  const tsCode = `
    interface User { name: string; level: number; }
    const greet = (u: User): string => \`\${u.name} (Lv.\${u.level})\`;
    greet({ name: "Anoop", level: 4 });
  `;
  const js = transform(tsCode, { transforms: ["typescript"] }).code;
  assert.ok(!js.includes("interface User"));
  assert.ok(js.includes("greet({ name: \"Anoop\", level: 4 })"));
});

test("buildQuickCaptureTask handles GitHub URLs, stack traces, TODOs, and urgent notes", () => {
  const gh = buildQuickCaptureTask("https://github.com/anoopcodehack/DevBoard/issues/101");
  assert.equal(gh.kind, "github");
  assert.equal(gh.payload.githubIssueNumber, 101);

  const err = buildQuickCaptureTask("TypeError: Cannot read properties of null\n at src/app.js:14:2");
  assert.equal(err.kind, "trace");
  assert.equal(err.payload.priority, "high");

  const todo = buildQuickCaptureTask("// FIXME: handle expired token refresh");
  assert.equal(todo.kind, "todo");
  assert.equal(todo.payload.priority, "high");

  const note = buildQuickCaptureTask("Urgent fix responsive header");
  assert.equal(note.kind, "note");
  assert.equal(note.payload.priority, "high");
});

test("parseStackTrace & buildAiPrompt extract context snapshots cleanly", () => {
  const parsed = parseStackTrace("ReferenceError: x is not defined\n at routes/auth.js:22:5");
  assert.ok(parsed.title.includes("ReferenceError"));

  const prompt = buildAiPrompt({
    _id: "507f1f77bcf86cd799439011",
    title: "Fix redirect",
    priority: "high",
    contextSnapshot: {
      branch: "feat/oauth",
      nextStep: "Update callback URL",
      dirtyFiles: ["M server/routes/auth.js"],
    },
  });
  assert.ok(prompt.includes("#DB-9011"));
  assert.ok(prompt.includes("feat/oauth"));
  assert.ok(prompt.includes("Update callback URL"));
});

test("offlineQueue stores, flushes, and remaps offline IDs", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  writeOfflineQueue([]);
  enqueueMutation({ type: "create", tempId: "offline-1", payload: { title: "Offline task" } });
  enqueueMutation({ type: "update", id: "offline-1", updates: { status: "inprogress" } });
  assert.equal(readOfflineQueue().length, 2);

  let updatedId = null;
  const result = await flushOfflineQueue({
    create: async () => ({ _id: "mongo-999" }),
    update: async (id) => {
      updatedId = id;
    },
    remove: async () => {},
  });

  assert.equal(result.synced, 2);
  assert.equal(result.remaining, 0);
  assert.equal(updatedId, "mongo-999");
  assert.equal(readOfflineQueue().length, 0);
});

test("homeTranslations covers all 6 languages completely", () => {
  assert.equal(HOME_LANGUAGES.length, 6);
  for (const lang of HOME_LANGUAGES) {
    const t = HOME_TRANSLATIONS[lang.code];
    assert.ok(t, `Missing translation for ${lang.code}`);
    assert.ok(t.hero.titleLine1);
    assert.equal(t.features.length, 6);
  }
});

test("empty search state renders only one Clear filters button", () => {
  const boardSource = readFileSync(
    new URL("../src/components/Board/KanbanBoard.jsx", import.meta.url),
    "utf8",
  );

  assert.equal(boardSource.match(/Clear filters/g)?.length, 1);
  assert.ok(boardSource.includes("bg-zinc-900 hover:bg-zinc-800"));
  assert.ok(!boardSource.includes("bg-zinc-800 hover:bg-zinc-700"));
});

test("studentUtils handles due countdowns, DSA revision scheduling, and escaped Lab PDF HTML", () => {
  const now = new Date("2026-12-19T10:00:00Z");
  assert.equal(formatDueCountdown("2026-12-18T10:00:00Z", now).tone, "overdue");
  assert.equal(formatDueCountdown("2026-12-19T15:00:00Z", now).label, "Due in 5h");
  assert.equal(formatDueCountdown("2026-12-22T10:00:00Z", now).label, "Due in 3d");

  const rev = computeNextRevisionDate(3, now);
  assert.equal(isRevisionDue(rev, now), false);
  assert.equal(isRevisionDue("2026-12-19T09:00:00Z", now), true);

  assert.equal(isDsaTask({ taskType: "dsa" }), true);
  assert.equal(isDsaTask({ tags: ["react"] }), false);

  const html = buildLabRecordHtml({
    task: { title: "DBMS <Lab 1>" },
    snippet: { language: "sql", code: "SELECT * FROM students;" },
    outputText: "Diya | 9.4",
    user: { name: "Anoop", college: "NIT", branch: "CSE" },
  });
  assert.ok(html.includes("DBMS &lt;Lab 1&gt;"));
  assert.ok(html.includes("NIT · CSE"));
  assert.ok(html.includes("Diya | 9.4"));
});
