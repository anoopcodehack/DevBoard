import React, { useState } from "react";
import SnippetRunner from "../common/SnippetRunner";
import { parseStackTrace } from "../../utils/parseStackTrace";
import {
  CodeIcon,
  TerminalIcon,
  GithubIcon,
  PlayIcon,
  CheckIcon,
  TargetIcon,
} from "../common/Icons";

const SAMPLE_JS = `const tasks = [
  { id: "#DB-4f2a", points: 5, done: true },
  { id: "#DB-9b1c", points: 8, done: true },
  { id: "#DB-2e01", points: 3, done: false },
];

const shipped = tasks.filter((t) => t.done).reduce((s, t) => s + t.points, 0);
console.log("Shipped velocity:", shipped, "pts");`;

const SAMPLE_TRACE = `TypeError: Cannot read properties of undefined (reading 'userId')
    at verifyToken (server/middleware/auth.js:24:15)
    at Layer.handle (node_modules/express/lib/router/layer.js:95:5)`;

const GIT_COLUMNS = [
  { id: "backlog", label: "Backlog", dot: "bg-zinc-400" },
  { id: "inprogress", label: "In Progress", dot: "bg-blue-500" },
  { id: "review", label: "In Review", dot: "bg-amber-500" },
  { id: "done", label: "Completed", dot: "bg-emerald-500" },
];

const GIT_STEPS = [
  {
    status: "inprogress",
    label: 'git commit -m "wip #DB-4f2a"',
    badge: "Push → In Progress",
  },
  {
    status: "review",
    label: 'PR opened: "Fix auth #DB-4f2a"',
    badge: "PR → In Review",
  },
  {
    status: "done",
    label: 'git commit -m "fixes #DB-4f2a"',
    badge: "Commit → Done",
  },
];

const InteractivePlayground = () => {
  const [activeTab, setActiveTab] = useState("run");
  const [code, setCode] = useState(SAMPLE_JS);
  const [running, setRunning] = useState(true);

  const [traceText, setTraceText] = useState(SAMPLE_TRACE);
  const [parsedCard, setParsedCard] = useState(() => parseStackTrace(SAMPLE_TRACE));

  const [gitStatus, setGitStatus] = useState("backlog");
  const [cliCopied, setCliCopied] = useState(false);

const cliCmd =
  "DEVBOARD_TOKEN=db_live_xxx node cli/index.js scan ./src";


  const handleParse = () => {
    const result = parseStackTrace(traceText);
    if (result) setParsedCard(result);
  };

  const toggleSubtask = (idx) => {
    setParsedCard((prev) =>
      prev
        ? {
            ...prev,
            subtasks: prev.subtasks.map((s, i) =>
              i === idx ? { ...s, done: !s.done } : s,
            ),
          }
        : prev,
    );
  };

  return (
    <section
      id="playground"
      className="mt-14 sm:mt-20 rounded-2xl md:rounded-3xl border border-zinc-200 bg-[#f8f9fc] p-5 sm:p-8 shadow-sm"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-code uppercase tracking-wider text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-full font-semibold">
            Interactive Preview · No Sign-Up Required
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 mt-2">
            Test DevBoard&apos;s developer workflow live
          </h2>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl bg-white border border-zinc-200">
          <button
            type="button"
            onClick={() => setActiveTab("run")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono-code transition ${
              activeTab === "run"
                ? "bg-black text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <CodeIcon className="w-3.5 h-3.5" />
            <span>Run Code Live</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("trace")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono-code transition ${
              activeTab === "trace"
                ? "bg-black text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <TerminalIcon className="w-3.5 h-3.5" />
            <span>Stack Trace → Card</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("git")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono-code transition ${
              activeTab === "git"
                ? "bg-black text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <GithubIcon className="w-3.5 h-3.5" />
            <span>Git Sync &amp; CLI</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Live Sandboxed Snippet Runner */}
      {activeTab === "run" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-zinc-50 border-b border-zinc-200 text-xs font-mono-code">
              <span className="text-zinc-700 font-medium">
                Task Card Snippet (javascript)
              </span>
              <div className="flex items-center gap-2">
                {code !== SAMPLE_JS && (
                  <button
                    type="button"
                    onClick={() => setCode(SAMPLE_JS)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-300 bg-white text-zinc-600 text-[11px] font-mono-code hover:bg-zinc-100 hover:text-zinc-900 hover:border-zinc-400 active:scale-95 transition-all duration-150 cursor-pointer"
                  >
                    <span>↻</span>
                    <span>Reset</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRunning(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px]"
                >
                  <PlayIcon className="w-2.5 h-2.5" />
                  <span>Run</span>
                </button>
              </div>
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              rows={7}
              aria-label="Editable JavaScript playground snippet"
              className="w-full flex-1 p-3.5 text-xs font-mono-code text-zinc-900 bg-white focus:outline-none resize-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#07080c] overflow-hidden flex flex-col justify-between">
            <div className="px-3.5 py-2.5 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between text-[11px] font-mono-code text-zinc-300">
              <span>Isolated Sandbox (&lt;iframe sandbox=&quot;allow-scripts&quot;&gt;)</span>
              <span className="text-emerald-400">Live</span>
            </div>
            <div className="flex-1">
              {running && <SnippetRunner code={code} language="javascript" />}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Stack Trace -> Bug Card */}
      {activeTab === "trace" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono-code font-medium text-zinc-700">
                Paste Error / Stack Trace
              </span>
              <div className="flex items-center gap-2">
                {traceText !== SAMPLE_TRACE && (
                  <button
                    type="button"
                    onClick={() => {
                      setTraceText(SAMPLE_TRACE);
                      setParsedCard(parseStackTrace(SAMPLE_TRACE));
                    }}
                    className="text-[11px] font-mono-code text-zinc-500 hover:text-zinc-900"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleParse}
                  disabled={!traceText.trim()}
                  title={!traceText.trim() ? "Paste a stack trace first" : "Convert stack trace into a bug card"}
                  className="btn-tactile px-3 py-1 rounded-lg bg-black text-white text-xs font-mono-code disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Parse Error → Card
                </button>
              </div>
            </div>
            <textarea
              rows={5}
              value={traceText}
              onChange={(e) => setTraceText(e.target.value)}
              placeholder="Paste any Node, React, or Python stack trace..."
              className="w-full bg-zinc-50 border border-zinc-300 rounded-lg p-3 text-xs font-mono-code text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900 resize-none"
            />
          </div>

          {parsedCard && (
            <div className="rounded-xl border border-zinc-200 border-l-4 border-l-rose-500 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono-code font-medium bg-rose-50 text-rose-700 border border-rose-200">
                    {parsedCard.priority === "high" ? "P0 High" : "P1 Med"}
                  </span>
                  <span className="text-[10px] font-mono-code text-zinc-500 bg-zinc-100 border border-zinc-200 px-1.5 py-0.5 rounded">
                    #DB-4f2a
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono-code text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                  <TargetIcon className="w-2.5 h-2.5" />
                  Flow Ready
                </span>
              </div>

              <h3 className="text-sm font-semibold text-zinc-900">
                {parsedCard.title}
              </h3>

              <p className="text-xs text-zinc-600 whitespace-pre-line">
                {parsedCard.description}
              </p>

              <div className="flex flex-wrap gap-1.5">
                {parsedCard.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[10px] font-mono-code px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-700"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              <div className="pt-2 border-t border-zinc-100 space-y-1.5">
                <span className="text-[10px] font-mono-code uppercase tracking-wider text-zinc-500">
                  Auto-generated Subtasks
                </span>
                {parsedCard.subtasks.map((sub, idx) => (
                  <label
                    key={idx}
                    className="flex items-center gap-2 text-xs text-zinc-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={sub.done}
                      onChange={() => toggleSubtask(idx)}
                      className="accent-emerald-600"
                    />
                    <span className={sub.done ? "line-through text-zinc-400" : ""}>
                      {sub.text}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Zero-Click Git Sync & CLI */}
      {activeTab === "git" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {GIT_STEPS.map((step) => (
              <button
                key={step.status}
                type="button"
                onClick={() => setGitStatus(step.status)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-mono-code transition ${
                  gitStatus === step.status
                    ? "bg-black text-white border-black"
                    : "bg-white text-zinc-700 border-zinc-300 hover:border-zinc-500"
                }`}
              >
                {step.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setGitStatus("backlog")}
              className="px-2.5 py-1.5 text-xs font-mono-code text-zinc-500 hover:text-zinc-900"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {GIT_COLUMNS.map((col) => {
              const hasCard = gitStatus === col.id;
              return (
                <div
                  key={col.id}
                  className="rounded-xl border border-zinc-200 bg-white p-3 min-h-[115px] flex flex-col"
                >
                  <div className="flex items-center justify-between mb-2 text-[11px] font-mono-code font-semibold text-zinc-800 uppercase">
                    <span className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                      {col.label}
                    </span>
                    <span className="text-zinc-400">{hasCard ? 1 : 0}</span>
                  </div>
                  {hasCard ? (
                    <div className="rounded-lg border border-zinc-200 border-l-4 border-l-blue-500 bg-zinc-50 p-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono-code text-zinc-500">
                        <span>#DB-4f2a</span>
                        {col.id === "done" && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-600 font-semibold">
                            <CheckIcon className="w-3 h-3" /> Shipped
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-zinc-900">
                        Fix auth token refresh
                      </p>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-[10px] font-mono-code text-zinc-400 border border-dashed border-zinc-200 rounded-lg">
                      Waiting...
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          
<div className="rounded-xl bg-zinc-950 text-zinc-200 px-4 py-3 text-xs font-mono-code flex flex-col sm:flex-row sm:items-center justify-between gap-3">
  <div className="flex items-center justify-between gap-3 min-w-0">
    <span className="min-w-0 break-all">
      <span className="text-emerald-400">$</span>{" "}
      {cliCmd}
    </span>

    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(cliCmd);
          setCliCopied(true);
          setTimeout(() => setCliCopied(false), 1500);
        } catch (error) {
          console.error("Failed to copy CLI command:", error);
        }
      }}
      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] shrink-0"
    >
      {cliCopied ? "Copied!" : "Copy"}
    </button>
  </div>

  <span className="text-zinc-400 text-[11px]">
    Turns // TODO &amp; // FIXME lines into board cards
  </span>
</div>
</div>

      )}
    </section>
  );
};

export default InteractivePlayground;
