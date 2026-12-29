import React, { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { toast } from "react-toastify";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import PomodoroTimer from "../Pomodoro/PomodoroTimer";
import SnippetRunner, { isRunnableLanguage } from "../common/SnippetRunner";
import { copyText } from "../../utils/copyText";
import {
  CheckIcon,
  CodeIcon,
  PlayIcon,
  PlusIcon,
  TargetIcon,
  XIcon,
} from "../common/Icons";

const FLOW_LOG_KEY = "devboard_flow_logs";

const recordFlowLog = (task) => {
  try {
    const existing = JSON.parse(localStorage.getItem(FLOW_LOG_KEY) || "[]");
    const list = Array.isArray(existing) ? existing : [];
    list.push({
      id: task._id,
      title: task.title,
      pomodoros: (task.pomodoroCount || 0) + 1,
      loggedAt: new Date().toISOString(),
    });
    localStorage.setItem(FLOW_LOG_KEY, JSON.stringify(list.slice(-30)));
  } catch {
    // Ignore storage errors
  }
};

const FlowModeModal = ({ task, onClose, updateTask, onTaskCompleted }) => {
  const [subtasks, setSubtasks] = useState(() =>
    Array.isArray(task?.subtasks) ? task.subtasks : []
  );
  const [newSubtask, setNewSubtask] = useState("");
  const [selectedSnippet, setSelectedSnippet] = useState(0);
  const [copiedSnippet, setCopiedSnippet] = useState(null);
  const [showRunner, setShowRunner] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [showPauseForm, setShowPauseForm] = useState(false);
  const [pauseNextStep, setPauseNextStep] = useState(
    () => task?.contextSnapshot?.nextStep || ""
  );
  const [pauseErrorNote, setPauseErrorNote] = useState(
    () => task?.contextSnapshot?.lastError || ""
  );
  const [pausing, setPausing] = useState(false);

  useEffect(() => {
    setSubtasks(Array.isArray(task?.subtasks) ? task.subtasks : []);
  }, [task?._id, task?.subtasks]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (copiedSnippet === null) return;
    const timeout = setTimeout(() => setCopiedSnippet(null), 1500);
    return () => clearTimeout(timeout);
  }, [copiedSnippet]);

  if (!task) return null;

  const doneCount = subtasks.filter((s) => s.done).length;
  const progress = subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : 0;

  const persistSubtasks = async (next) => {
    setSubtasks(next);
    try {
      await updateTask(task._id, { subtasks: next });
    } catch {
      toast.error("Could not save checklist update");
    }
  };

  const handleToggleSubtask = async (idx) => {
    const next = subtasks.map((s, i) => (i === idx ? { ...s, done: !s.done } : s));
    await persistSubtasks(next);
    if (next.length > 0 && next.every((s) => s.done)) {
      confetti({ particleCount: 55, spread: 55, origin: { y: 0.7 } });
      toast.success("All subtasks completed!");
    }
  };

  const handleAddSubtask = async (e) => {
    e.preventDefault();
    const text = newSubtask.trim();
    if (!text) return;
    setNewSubtask("");
    await persistSubtasks([...subtasks, { text, done: false }]);
  };

  const handleRemoveSubtask = async (idx) => {
    const next = subtasks.filter((_, i) => i !== idx);
    await persistSubtasks(next);
  };

  const handlePomodoroDone = async () => {
    try {
      await updateTask(task._id, {
        pomodoroCount: (task.pomodoroCount || 0) + 1,
      });
      toast.success("Focus session logged to task");
    } catch {
      // Ignore if offline
    }
  };

  const handleCompleteAndLog = async () => {
    setCompleting(true);
    try {
      await updateTask(task._id, { status: "done", subtasks });
      recordFlowLog(task);
      onTaskCompleted?.({ ...task, status: "done" });
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.65 } });
      toast.success("Completed & logged to Daily Standup");
      onClose();
    } catch {
      toast.error("Could not complete task");
    } finally {
      setCompleting(false);
    }
  };

  const handleSavePauseContext = async (e) => {
    e.preventDefault();
    setPausing(true);
    try {
      await updateTask(task._id, {
        status: task.status === "backlog" ? "inprogress" : task.status,
        contextSnapshot: {
          ...(task.contextSnapshot || {}),
          nextStep: pauseNextStep.trim(),
          lastError: pauseErrorNote.trim(),
          pausedAt: new Date().toISOString(),
        },
      });
      toast.success("Context snapshot saved — resume anytime!");
      onClose();
    } catch {
      toast.error("Could not save pause context");
    } finally {
      setPausing(false);
    }
  };

  const activeSnippet = task.snippets?.[selectedSnippet];

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel w-full max-w-3xl bg-white border border-zinc-200 rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-zinc-50 border-b border-zinc-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-mono-code font-semibold">
              <TargetIcon className="w-3.5 h-3.5" />
              <span>FLOW SESSION</span>
            </span>
            <span className="text-[11px] font-mono-code text-zinc-500">
              #DB-{String(task._id).slice(-4)}
            </span>
            <span className="text-[11px] font-mono-code text-zinc-500">
              · {task.pomodoroCount || 0} sessions
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-900 p-1 rounded-md transition"
            title="Exit Flow Mode (Esc)"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Dedicated Task Pomodoro Bar */}
        <PomodoroTimer
          activeTaskTitle={task.title}
          onSessionComplete={handlePomodoroDone}
        />

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <div>
            <h2 className="text-lg font-bold text-zinc-950 tracking-tight flex flex-wrap items-center gap-2">
              <span>{task.title}</span>
              {task.priority && (
                <span className="px-2 py-0.5 rounded text-[10px] font-mono-code uppercase bg-zinc-100 border border-zinc-200 text-zinc-700">
                  {task.priority}
                </span>
              )}
            </h2>
            {task.description && (
              <p className="text-xs text-zinc-600 mt-1.5 whitespace-pre-wrap leading-relaxed">
                {task.description}
              </p>
            )}
            {task.tags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {task.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[10px] font-mono-code px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-700"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Subtasks Checklist */}
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/90 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-800 font-mono-code uppercase tracking-wider">
                Subtasks Checklist
              </span>
              <span className="text-[11px] font-mono-code text-zinc-600">
                {doneCount}/{subtasks.length} done ({progress}%)
              </span>
            </div>

            {subtasks.length > 0 && (
              <div className="w-full h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            <div className="space-y-1.5">
              {subtasks.length === 0 ? (
                <p className="text-xs text-zinc-500 font-mono-code py-1">
                  Break this task into smaller steps below.
                </p>
              ) : (
                subtasks.map((sub, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200/80"
                  >
                    <label className="flex items-center gap-2.5 flex-1 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(sub.done)}
                        onChange={() => handleToggleSubtask(idx)}
                        className="accent-emerald-600 w-3.5 h-3.5 shrink-0"
                      />
                      <span
                        className={`text-xs truncate ${
                          sub.done ? "line-through text-zinc-400" : "text-zinc-800"
                        }`}
                      >
                        {sub.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveSubtask(idx)}
                      className="text-zinc-400 hover:text-rose-600 p-0.5"
                      title="Remove subtask"
                    >
                      <XIcon className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddSubtask} className="flex gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="Add a subtask step..."
                className="flex-1 bg-white border border-zinc-300 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={!newSubtask.trim()}
                className="btn-tactile px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-mono-code inline-flex items-center gap-1 disabled:opacity-40"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>

          {/* Code Snippets + Sandbox Runner */}
          {task.snippets?.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-[#08090d] overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-zinc-900 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <CodeIcon className="w-3.5 h-3.5 text-blue-400" />
                  <div className="flex items-center gap-1">
                    {task.snippets.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedSnippet(idx);
                          setShowRunner(false);
                        }}
                        className={`text-[10px] font-mono-code px-2 py-0.5 rounded ${
                          selectedSnippet === idx
                            ? "bg-zinc-800 text-zinc-100"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {s.language || `snippet ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeSnippet?.code && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (await copyText(activeSnippet.code)) setCopiedSnippet(selectedSnippet);
                        else toast.error("Could not copy snippet");
                      }}
                      className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-mono-code transition"
                    >
                      {copiedSnippet === selectedSnippet ? "Copied!" : "Copy"}
                    </button>
                  )}
                  {activeSnippet && isRunnableLanguage(activeSnippet.language) && (
                    <button
                      type="button"
                      onClick={() => setShowRunner((r) => !r)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-[10px] font-mono-code transition"
                    >
                      <PlayIcon className="w-2.5 h-2.5" />
                      <span>{showRunner ? "Hide Output" : "Run"}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-48 overflow-auto text-[11px] font-mono-code">
                <SyntaxHighlighter
                  language={activeSnippet?.language || "javascript"}
                  style={vscDarkPlus}
                  customStyle={{ margin: 0, padding: "10px 14px", background: "#08090d" }}
                >
                  {activeSnippet?.code || ""}
                </SyntaxHighlighter>
              </div>

              {showRunner &&
                activeSnippet &&
                isRunnableLanguage(activeSnippet.language) && (
                  <SnippetRunner
                    code={activeSnippet.code}
                    language={activeSnippet.language}
                    onClose={() => setShowRunner(false)}
                  />
                )}
            </div>
          )}
        </div>

        {/* Optional Pause & Save Context Panel */}
        {showPauseForm && (
          <form
            onSubmit={handleSavePauseContext}
            className="px-5 py-3.5 bg-blue-50/70 border-t border-blue-200 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-blue-800">
                Save Context Before Stepping Away
              </span>
              <button
                type="button"
                onClick={() => setShowPauseForm(false)}
                className="text-xs text-zinc-500 hover:text-zinc-900"
              >
                Cancel
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={pauseNextStep}
              onChange={(e) => setPauseNextStep(e.target.value)}
              placeholder="Next step when you resume (e.g. check Safari OAuth redirect URI)..."
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-blue-500"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={pauseErrorNote}
                onChange={(e) => setPauseErrorNote(e.target.value)}
                placeholder="Optional error / branch / blocker note..."
                className="flex-1 bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={pausing}
                className="btn-tactile px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-mono-code font-medium disabled:opacity-50 whitespace-nowrap"
              >
                {pausing ? "Saving..." : "Pause & Save"}
              </button>
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-zinc-50 border-t border-zinc-200">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-mono-code text-zinc-600 hover:text-zinc-900"
            >
              Exit Flow
            </button>
            <button
              type="button"
              onClick={() => setShowPauseForm((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-mono-code font-medium transition"
            >
              {showPauseForm ? "Hide Pause" : "Pause & Save Context"}
            </button>
          </div>

          <button
            type="button"
            onClick={handleCompleteAndLog}
            disabled={completing}
            className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium font-mono-code shadow-sm disabled:opacity-50"
          >
            <CheckIcon className="w-3.5 h-3.5" />
            <span>{completing ? "Completing..." : "Complete & Log to Standup"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default FlowModeModal;
