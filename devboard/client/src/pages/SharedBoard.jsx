import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { BugIcon, CheckIcon, SearchIcon } from "../components/common/Icons";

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
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [intakeEnabled, setIntakeEnabled] = useState(false);
  const [boardTasks, setBoardTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showIntakeForm, setShowIntakeForm] = useState(false);
  const [submittingBug, setSubmittingBug] = useState(false);
  const [submittedRef, setSubmittedRef] = useState("");
  const [bugForm, setBugForm] = useState({
    title: "",
    reporterName: "",
    url: "",
    description: "",
    errorLog: "",
  });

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
        setProfile(data?.profile || null);
        setStats(data?.stats || null);
        setIntakeEnabled(Boolean(data?.intakeEnabled));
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

  const handleSubmitIntake = async (e) => {
    e.preventDefault();
    if (!bugForm.title.trim() && !bugForm.errorLog.trim()) {
      toast.error("Please enter a bug title or paste an error log");
      return;
    }
    setSubmittingBug(true);
    try {
      const { data } = await axios.post(`/api/v1/share/${token}/intake`, bugForm);
      setSubmittedRef(data?.ref || "Submitted");
      setBugForm({ title: "", reporterName: "", url: "", description: "", errorLog: "" });
      setShowIntakeForm(false);
      toast.success(`Bug submitted to ${sharedUser}'s Backlog (${data?.ref || "created"})!`);
      const refreshed = await axios.get(`/api/v1/share/${token}`);
      if (Array.isArray(refreshed.data?.tasks)) setBoardTasks(refreshed.data.tasks);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not submit bug report");
    } finally {
      setSubmittingBug(false);
    }
  };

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
              {intakeEnabled ? "Public Board + Bug Intake" : "Read-Only Proof of Work"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {intakeEnabled && (
              <button
                type="button"
                onClick={() => setShowIntakeForm((v) => !v)}
                className="btn-tactile px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <BugIcon className="w-3.5 h-3.5" />
                <span>{showIntakeForm ? "Close Form" : "Report Bug"}</span>
              </button>
            )}
            <Link
              to="/login?mode=signup"
              className="btn-tactile px-3.5 py-1.5 rounded-full bg-black text-white text-xs font-medium"
            >
              Create Your Board →
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-6 space-y-5">
        {/* Proof-of-Work Header & 14-day Velocity */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-zinc-950 mb-1">
                {sharedUser}&apos;s Board
              </h1>
              {profile?.headline && (
                <p className="text-xs font-medium text-zinc-700 mb-1">{profile.headline}</p>
              )}
              {(profile?.college || profile?.branch) && (
                <p className="text-[11px] font-mono-code text-sky-700 mb-1">
                  {[profile.college, profile.branch, profile.graduationYear].filter(Boolean).join(" · ")}
                </p>
              )}
              {profile?.bio && (
                <p className="text-xs text-zinc-600 max-w-xl mb-1.5">{profile.bio}</p>
              )}
              <p className="text-xs font-mono-code text-zinc-500">
                {boardTasks.length} total · {stats?.completedCount || 0} shipped ·{" "}
                {stats?.inProgressCount || 0} in progress
                {stats?.dsaSolved > 0 ? ` · ${stats.dsaSolved} DSA solved` : ""}
              </p>
              {Array.isArray(profile?.skills) && profile.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {profile.skills.map((skill) => (
                    <span
                      key={skill}
                      className="text-[10px] font-mono-code bg-zinc-100 border border-zinc-200 text-zinc-700 px-2 py-0.5 rounded-md"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
              {(profile?.githubUsername || profile?.leetcodeUsername || profile?.linkedinUrl || profile?.portfolioUrl) && (
                <div className="flex flex-wrap items-center gap-3 mt-2.5 text-[11px] font-mono-code">
                  {profile.githubUsername && (
                    <a
                      href={`https://github.com/${encodeURIComponent(profile.githubUsername)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-zinc-700 hover:text-black underline"
                    >
                      GitHub/@{profile.githubUsername}
                    </a>
                  )}
                  {profile.leetcodeUsername && (
                    <a
                      href={`https://leetcode.com/u/${encodeURIComponent(profile.leetcodeUsername)}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-700 hover:text-amber-900 underline"
                    >
                      LeetCode/@{profile.leetcodeUsername}
                    </a>
                  )}
                  {/^https?:\/\//i.test(profile.linkedinUrl || "") && (
                    <a
                      href={profile.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 hover:text-sky-900 underline"
                    >
                      LinkedIn
                    </a>
                  )}
                  {/^https?:\/\//i.test(profile.portfolioUrl || "") && (
                    <a
                      href={profile.portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 hover:text-emerald-900 underline"
                    >
                      Portfolio
                    </a>
                  )}
                </div>
              )}
            </div>
            {stats && (
              <div className="flex items-center gap-2 font-mono-code text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 text-purple-700 font-semibold">
                  Lv.{stats.level}
                </span>
                {stats.streak > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                    {stats.streak}d streak
                  </span>
                )}
              </div>
            )}
          </div>

          {Array.isArray(stats?.recentDays) && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-100">
              <span className="text-[11px] font-mono-code text-zinc-500">
                Last 14 days velocity
              </span>
              <div className="flex items-center gap-1">
                {stats.recentDays.map((d) => (
                  <div
                    key={d.date}
                    title={`${d.count} shipped on ${d.date}`}
                    className={`w-3 h-3 rounded-xs ${
                      d.count === 0
                        ? "bg-zinc-100 border border-zinc-200"
                        : d.count === 1
                          ? "bg-emerald-200"
                          : d.count <= 3
                            ? "bg-emerald-400"
                            : "bg-emerald-600"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {submittedRef && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono-code flex items-center gap-2">
            <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Bug ticket {submittedRef} landed directly in {sharedUser}&apos;s Backlog!</span>
          </div>
        )}

        {/* Zero-Signup Public Bug Intake Form */}
        {intakeEnabled && showIntakeForm && (
          <form
            onSubmit={handleSubmitIntake}
            className="bg-white border border-rose-200 rounded-2xl p-6 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-950 flex items-center gap-2">
                <BugIcon className="w-4 h-4 text-rose-600" />
                <span>Submit Bug / Console Log (No Sign-Up Required)</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={bugForm.title}
                onChange={(e) => setBugForm({ ...bugForm, title: e.target.value })}
                placeholder="Short summary (e.g. Checkout button crashes on Safari)"
                className="bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
              />
              <input
                type="text"
                value={bugForm.reporterName}
                onChange={(e) => setBugForm({ ...bugForm, reporterName: e.target.value })}
                placeholder="Your name / handle (optional)"
                className="bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={bugForm.url}
              onChange={(e) => setBugForm({ ...bugForm, url: e.target.value })}
              placeholder="Broken page URL (optional)"
              className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs font-mono-code text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
            />

            <textarea
              rows={3}
              value={bugForm.errorLog}
              onChange={(e) => setBugForm({ ...bugForm, errorLog: e.target.value })}
              placeholder="Paste stack trace or browser console error here..."
              className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs font-mono-code text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none resize-none"
            />

            <textarea
              rows={2}
              value={bugForm.description}
              onChange={(e) => setBugForm({ ...bugForm, description: e.target.value })}
              placeholder="Steps to reproduce (optional)"
              className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none resize-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowIntakeForm(false)}
                className="px-3 py-1.5 text-xs text-zinc-600 hover:text-zinc-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBug}
                className="btn-tactile px-4 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-mono-code disabled:opacity-50"
              >
                {submittingBug ? "Sending..." : "Send to Backlog"}
              </button>
            </div>
          </form>
        )}

        {/* Public Tasks */}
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
                      {task.pattern && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono-code uppercase bg-indigo-50 border border-indigo-200 text-indigo-700">
                          {task.pattern}
                        </span>
                      )}
                      {task.complexity && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono-code uppercase bg-amber-50 border border-amber-200 text-amber-800">
                          {task.complexity}
                        </span>
                      )}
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
