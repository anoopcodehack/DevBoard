import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import { useBoard } from "../context/BoardContext";
import SnippetRunner, { isRunnableLanguage } from "../components/common/SnippetRunner";
import {
  CheckIcon,
  CodeIcon,
  PlayIcon,
  SearchIcon,
} from "../components/common/Icons";

const PRIORITY_STYLE = {
  high: "bg-rose-50 text-rose-700 border-rose-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  low: "bg-blue-50 text-blue-700 border-blue-200",
};

const SharedTaskPage = () => {
  const { shareId } = useParams();
  const navigate = useNavigate();
  const { user, cloneSharedTask } = useBoard();
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState("");
  const [selectedSnippet, setSelectedSnippet] = useState(0);
  const [showRunner, setShowRunner] = useState(true);
  const [localChecked, setLocalChecked] = useState({});

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    axios
      .get(`/api/v1/tasks/public/${shareId}`)
      .then(({ data }) => {
        if (cancelled) return;
        setTask(data);
        document.title = `${data.title} — DevBoard Repro`;
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err.response?.data?.message ||
          "This shared link does not exist or public sharing was turned off.",
        );
        document.title = "Shared Card Not Found — DevBoard";
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      document.title = "DevBoard — Developer Kanban & Workspaces";
    };
  }, [shareId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex items-center justify-center text-xs font-mono-code text-zinc-600">
        Loading shared DevBoard card...
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-11 h-11 rounded-xl bg-zinc-200/80 text-zinc-600 flex items-center justify-center mb-4">
          <SearchIcon className="w-5 h-5" />
        </div>
        <h1 className="text-lg font-bold text-zinc-900 mb-1">
          Shared card unavailable
        </h1>
        <p className="text-xs font-mono-code text-zinc-500 max-w-sm mb-6">
          {error}
        </p>
        <Link
          to="/"
          className="btn-tactile px-4 py-2 rounded-full bg-black text-white text-xs font-medium"
        >
          Open DevBoard Home →
        </Link>
      </div>
    );
  }

  const activeSnippet = task.snippets?.[selectedSnippet];
  const runnable = activeSnippet && isRunnableLanguage(activeSnippet.language);
  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];

  const handleCloneToBoard = async () => {
    if (!user) {
      navigate(`/login?mode=signup&clone=${shareId}`);
      return;
    }
    setCloning(true);
    try {
      await cloneSharedTask(shareId);
      toast.success("Cloned card to your DevBoard!");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not clone card");
    } finally {
      setCloning(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-zinc-900 font-sans flex flex-col">
      {/* Public Header */}
      <header className="w-full bg-white/90 backdrop-blur-md border-b border-zinc-200 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-5 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <Link to="/" className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-black uppercase">
                DEVBOARD
              </span>
              <span className="w-2 h-3.5 bg-black inline-block" />
            </Link>
            <span className="hidden sm:inline-block text-[10px] font-mono-code uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Public Repro · Read-Only
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleCloneToBoard}
              disabled={cloning}
              className="btn-tactile px-3 sm:px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-[11px] sm:text-xs font-medium disabled:opacity-50 whitespace-nowrap"
            >
              {cloning ? "Cloning..." : "Clone to My Board"}
            </button>
            {user ? (
              <Link
                to="/"
                className="btn-tactile px-3 sm:px-3.5 py-1.5 rounded-full bg-black text-white text-[11px] sm:text-xs font-medium whitespace-nowrap"
              >
                Open Board →
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-block px-3 py-1.5 rounded-full text-xs font-medium text-zinc-700 hover:text-black"
                >
                  Sign In
                </Link>
                <Link
                  to="/login?mode=signup"
                  className="btn-tactile px-3 sm:px-3.5 py-1.5 rounded-full bg-black hover:bg-zinc-800 text-white text-[11px] sm:text-xs font-medium whitespace-nowrap"
                >
                  Try Free →
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Card Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-5 py-8 space-y-5">
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono-code uppercase font-semibold border ${PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium
                  }`}
              >
                {task.priority || "medium"}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono-code bg-zinc-100 border border-zinc-200 text-zinc-600">
                #DB-{String(task._id).slice(-4)}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono-code bg-zinc-100 border border-zinc-200 text-zinc-600 uppercase">
                {task.status}
              </span>
            </div>
            <span className="text-[11px] font-mono-code text-zinc-500">
              Shared by {task.authorName}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 tracking-tight">
            {task.title}
          </h1>

          {task.description && (
            <p className="text-sm text-zinc-700 whitespace-pre-wrap leading-relaxed">
              {task.description}
            </p>
          )}

          {task.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {task.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-[11px] font-mono-code px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-700"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Read-only Local Repro Checklist */}
          {subtasks.length > 0 && (
            <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="block text-[11px] font-mono-code uppercase tracking-wider text-zinc-500 font-semibold">
                  Reproduction Steps (Interactive local checklist)
                </span>
                {Object.keys(localChecked).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLocalChecked({})}
                    className="text-[10px] font-mono-code text-zinc-500 hover:text-zinc-900"
                  >
                    Reset
                  </button>
                )}
              </div>
              {subtasks.map((sub, idx) => {
                const checked =
                  localChecked[idx] !== undefined ? localChecked[idx] : Boolean(sub.done);
                return (
                  <label
                    key={idx}
                    className="flex items-center gap-2 text-xs text-zinc-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setLocalChecked((prev) => ({ ...prev, [idx]: !checked }))
                      }
                      className="accent-emerald-600"
                    />
                    <span className={checked ? "line-through text-zinc-400" : ""}>
                      {sub.text}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {/* Live Runnable Code Snippets */}
          {task.snippets?.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-[#08090d] overflow-hidden">
              <div className="flex items-center justify-between px-3.5 py-2 bg-zinc-900 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <CodeIcon className="w-3.5 h-3.5 text-blue-400" />
                  <div className="flex items-center gap-1">
                    {task.snippets.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedSnippet(idx)}
                        className={`text-[10px] font-mono-code px-2 py-0.5 rounded ${selectedSnippet === idx
                          ? "bg-zinc-800 text-zinc-100"
                          : "text-zinc-400 hover:text-zinc-200"
                          }`}
                      >
                        {s.language || `snippet ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(activeSnippet?.code || "");
                    toast.success("Snippet copied!");
                  }}
                  className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-mono-code transition"
                >
                  Copy
                </button>
                {runnable && (
                  <button
                    type="button"
                    onClick={() => setShowRunner((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-[10px] font-mono-code"
                  >
                    <PlayIcon className="w-2.5 h-2.5" />
                    <span>{showRunner ? "Hide Output" : "Run in Sandbox"}</span>
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-auto text-xs font-mono-code">
                <SyntaxHighlighter
                  language={activeSnippet?.language || "javascript"}
                  style={vscDarkPlus}
                  customStyle={{ margin: 0, padding: "12px 16px", background: "#08090d" }}
                >
                  {activeSnippet?.code || ""}
                </SyntaxHighlighter>
              </div>

              {showRunner && runnable && (
                <SnippetRunner
                  code={activeSnippet.code}
                  language={activeSnippet.language}
                  onClose={() => setShowRunner(false)}
                />
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-600">
            <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Created with DevBoard — turn stack traces &amp; terminal crashes into runnable Kanban cards.
            </span>
          </div>
          <Link
            to="/login?mode=signup"
            className="btn-tactile shrink-0 px-4 py-1.5 rounded-full bg-black text-white text-xs font-medium text-center"
          >
            Build Your Own Board →
          </Link>
        </div>
      </main>
    </div>
  );
};

export default SharedTaskPage;
