import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useParams } from "react-router-dom";
import { SearchIcon } from "../components/common/Icons";

const PRIORITY_STYLE = {
  high: "bg-rose-50 text-rose-700 border-rose-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  low: "bg-blue-50 text-blue-700 border-blue-200",
};

const STATUS_LABELS = {
  backlog: "Backlog",
  inprogress: "In Progress",
  review: "In Review",
  done: "Completed",
};

const SharedBoard = () => {
  const { token } = useParams();
  const [sharedUser, setSharedUser] = useState(null);
  const [boardTasks, setBoardTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      setError("Missing share token.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    axios
      .get(`/api/v1/share/${token}`)
      .then(({ data }) => {
        if (cancelled) return;
        setSharedUser(data?.owner || "DevBoard Developer");
        setBoardTasks(Array.isArray(data?.tasks) ? data.tasks : []);
        document.title = `${data?.owner || "Developer"}'s Board — DevBoard`;
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err.response?.data?.message ||
            "This shared board link does not exist or sharing was turned off.",
        );
        document.title = "Shared Board Not Found — DevBoard";
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      document.title = "DevBoard — Developer Kanban & Workspaces";
    };
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex items-center justify-center text-xs font-mono-code text-zinc-600">
        Loading shared DevBoard workspace...
      </div>
    );
  }

  if (error || !sharedUser) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-11 h-11 rounded-xl bg-zinc-200/80 text-zinc-600 flex items-center justify-center mb-4">
          <SearchIcon className="w-5 h-5" />
        </div>
        <h1 className="text-lg font-bold text-zinc-900 mb-1">
          Shared board unavailable
        </h1>
        <p className="text-xs font-mono-code text-zinc-500 max-w-sm mb-6">
          {error || "This shared link does not exist or sharing was turned off."}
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

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-zinc-900 font-sans">
      <header className="w-full bg-white/90 backdrop-blur-md border-b border-zinc-200 sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-5 min-h-14 py-2 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2">
              <span className="font-extrabold text-base tracking-tight text-black uppercase">
                DEVBOARD
              </span>
              <span className="w-2 h-3.5 bg-black inline-block" />
            </Link>
            <span className="hidden sm:inline-block text-[10px] font-mono-code uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Read-Only Board
            </span>
          </div>
          <Link
            to="/login?mode=signup"
            className="btn-tactile px-3.5 py-1.5 rounded-full bg-black text-white text-xs font-medium"
          >
            Create Your Board →
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-6 space-y-5">
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs">
          <h1 className="text-2xl font-bold text-zinc-950 mb-1">
            {sharedUser}&apos;s Board
          </h1>
          <p className="text-xs font-mono-code text-zinc-500">
            Shared publicly (view-only) · {boardTasks.length}{" "}
            {boardTasks.length === 1 ? "task" : "tasks"}
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs">
          <h2 className="text-sm font-semibold uppercase tracking-wider font-mono-code text-zinc-700 mb-4">
            Tasks
          </h2>

          {boardTasks.length === 0 ? (
            <p className="text-zinc-500 text-xs font-mono-code py-4">
              No tasks on this board yet.
            </p>
          ) : (
            <div className="space-y-3">
              {boardTasks.map((task) => (
                <div
                  key={task._id}
                  className="p-4 border rounded-xl border-zinc-200 bg-zinc-50/50 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm text-zinc-900">
                      {task.title}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono-code uppercase font-semibold border ${
                          PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium
                        }`}
                      >
                        {task.priority || "medium"}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono-code uppercase bg-zinc-100 border border-zinc-200 text-zinc-700">
                        {STATUS_LABELS[task.status] || task.status}
                      </span>
                    </div>
                  </div>

                  {task.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {task.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] font-mono-code px-2 py-0.5 rounded bg-white border border-zinc-200 text-zinc-600"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {task.createdAt && (
                    <div className="text-zinc-400 text-[11px] font-mono-code">
                      Created {new Date(task.createdAt).toLocaleDateString()}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default SharedBoard;