import React, { useEffect, useRef, useState } from "react";
import { PlayIcon, XIcon } from "./Icons";

const RUNNABLE_JS = new Set(["javascript", "js"]);
const RUNNABLE_WEB = new Set(["html", "css"]);

export const isRunnableLanguage = (lang = "") => {
  const key = String(lang).trim().toLowerCase();
  return RUNNABLE_JS.has(key) || RUNNABLE_WEB.has(key);
};

const formatArg = (value) => {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

const buildJsSrcDoc = (code, runId) => `<!doctype html>
<html>
<head><meta charset="utf-8" /></head>
<body>
<script>
(async () => {
  const runId = ${JSON.stringify(runId)};
  const logs = [];
  const push = (level, args) => {
    logs.push({ level, text: args.map((a) => {
      if (typeof a === "string") return a;
      try { return JSON.stringify(a); } catch { return String(a); }
    }).join(" ") });
  };
  console.log = (...a) => push("log", a);
  console.info = (...a) => push("info", a);
  console.warn = (...a) => push("warn", a);
  console.error = (...a) => push("error", a);

  const start = performance.now();
  let error = null;
  try {
    const fn = new Function(${JSON.stringify(code)});
    const result = await fn();
    if (result !== undefined) {
      logs.push({ level: "return", text: typeof result === "string" ? result : JSON.stringify(result) });
    }
  } catch (err) {
    error = err && err.message ? err.name + ": " + err.message : String(err);
  }
  const durationMs = Math.max(0, Math.round(performance.now() - start));
  window.parent.postMessage({ source: "devboard-snippet-runner", runId, logs, error, durationMs }, "*");
})();
</script>
</body>
</html>`;

const buildWebSrcDoc = (code, lang) => {
  if (String(lang).toLowerCase() === "css") {
    return `<!doctype html>
<html><head><meta charset="utf-8" /><style>body{font-family:system-ui,sans-serif;padding:12px;margin:0;color:#18181b;}${code}</style></head>
<body><div class="card box preview"><h3>CSS Preview</h3><p>Sample paragraph &amp; <button>Button</button></p></div></body></html>`;
  }
  return code;
};

/**
 * Runs JS or HTML/CSS snippets inside an isolated sandboxed iframe
 * (without allow-same-origin) and displays captured console output or live DOM preview.
 */
const SnippetRunner = ({ code = "", language = "javascript", onClose }) => {
  const lang = String(language || "javascript").trim().toLowerCase();
  const isJs = RUNNABLE_JS.has(lang);
  const isWeb = RUNNABLE_WEB.has(lang);

  const [runState, setRunState] = useState({
    logs: [],
    error: null,
    durationMs: null,
    running: false,
    runId: null,
    srcDoc: "",
  });
  const iframeRef = useRef(null);

  const execute = () => {
    const nextRunId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (isJs) {
      setRunState({
        logs: [],
        error: null,
        durationMs: null,
        running: true,
        runId: nextRunId,
        srcDoc: buildJsSrcDoc(code, nextRunId),
      });
    } else if (isWeb) {
      setRunState({
        logs: [],
        error: null,
        durationMs: 0,
        running: false,
        runId: nextRunId,
        srcDoc: buildWebSrcDoc(code, lang),
      });
    }
  };

  useEffect(() => {
    execute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, lang]);

  useEffect(() => {
    if (!isJs) return undefined;
    const onMessage = (event) => {
      const data = event.data;
      if (
        !data ||
        data.source !== "devboard-snippet-runner" ||
        data.runId !== runState.runId
      ) {
        return;
      }
      setRunState((prev) => ({
        ...prev,
        logs: Array.isArray(data.logs) ? data.logs : [],
        error: data.error || null,
        durationMs: data.durationMs ?? null,
        running: false,
      }));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [isJs, runState.runId]);

  if (!isJs && !isWeb) return null;

  return (
    <div
      className="border-t border-zinc-800 bg-[#07080c] text-[11px] font-mono-code"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-2.5 py-1 bg-zinc-900/90 border-b border-zinc-800/80 text-[10px]">
        <div className="flex items-center gap-2 text-zinc-400">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>{isWeb ? "Live Preview" : "Console Output"}</span>
          {runState.durationMs !== null && isJs && (
            <span className="text-zinc-500">({runState.durationMs}ms)</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={execute}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition"
          >
            <PlayIcon className="w-2.5 h-2.5" />
            <span>Re-run</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close output"
              className="p-0.5 text-zinc-500 hover:text-zinc-200 transition"
            >
              <XIcon className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {isWeb ? (
        <iframe
          ref={iframeRef}
          title="Snippet live preview"
          sandbox="allow-scripts"
          srcDoc={runState.srcDoc}
          className="w-full h-36 bg-white border-0"
        />
      ) : (
        <>
          <iframe
            ref={iframeRef}
            title="Snippet JS sandbox"
            sandbox="allow-scripts"
            srcDoc={runState.srcDoc}
            className="hidden"
          />
          <div className="p-2.5 max-h-36 overflow-y-auto space-y-1 text-zinc-200">
            {runState.running && (
              <p className="text-zinc-500">Running in sandbox...</p>
            )}
            {!runState.running &&
              runState.logs.length === 0 &&
              !runState.error && (
                <p className="text-zinc-500 italic">
                  Executed with no console output (use console.log(...) to inspect values)
                </p>
              )}
            {runState.logs.map((entry, idx) => (
              <div
                key={idx}
                className={`whitespace-pre-wrap break-words ${
                  entry.level === "error"
                    ? "text-rose-400"
                    : entry.level === "warn"
                      ? "text-amber-300"
                      : entry.level === "return"
                        ? "text-blue-300"
                        : "text-emerald-300"
                }`}
              >
                <span className="text-zinc-600 mr-1.5">
                  {entry.level === "return" ? "←" : "›"}
                </span>
                {formatArg(entry.text)}
              </div>
            ))}
            {runState.error && (
              <div className="text-rose-400 whitespace-pre-wrap break-words">
                <span className="text-rose-600 mr-1.5">✕</span>
                {runState.error}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default SnippetRunner;
