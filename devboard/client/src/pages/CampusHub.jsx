import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useBoard } from "../context/BoardContext";
import { useXP } from "../hooks/useXP";
import {
  BrainIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  FlameIcon,
  LayersIcon,
  PlusIcon,
  PrinterIcon,
  TerminalIcon,
  TrophyIcon,
  UserIcon,
  UsersIcon,
} from "../components/common/Icons";
import {
  buildLabRecordHtml,
  computeNextRevisionDate,
  formatDueCountdown,
  isDsaTask,
  isRevisionDue,
} from "../utils/studentUtils";
import { runSqlSnippet } from "../utils/sqlRunner";
import { copyText } from "../utils/copyText";

const PACK_CARDS = [
  {
    id: "dsa",
    badge: "Placements",
    accent: "bg-purple-50 text-purple-700 border-purple-200",
    title: "DSA & LeetCode Grind",
    summary:
      "Pre-loads Two Sum, Sliding Window & BFS templates with runnable Python + TypeScript solutions and spaced-repetition dates.",
    tags: ["HashMap", "Sliding Window", "BFS", "Python / TS"],
  },
  {
    id: "dbms-labs",
    badge: "Semester Labs",
    accent: "bg-sky-50 text-sky-700 border-sky-200",
    title: "Semester Labs (DBMS & Python)",
    summary:
      "Includes runnable SQL CREATE/SELECT/AVG queries and Python Merge Sort ready to execute in-browser and export as Lab PDF.",
    tags: ["SQL Engine", "Python WASM", "Lab PDF"],
  },
  {
    id: "hackathon",
    badge: "Team Squad",
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200",
    title: "Mini-Project & Hackathon Squad",
    summary:
      "Creates a shared workspace you can invite 3-4 classmates into via link — split Backend, Frontend & Viva Demo cleanly.",
    tags: ["Invite Link", "Subtasks", "Viva Deck"],
  },
  {
    id: "placement",
    badge: "Core CS + Resume",
    accent: "bg-rose-50 text-rose-700 border-rose-200",
    title: "Placement & Core CS Prep",
    summary:
      "Structured checklists for OS, DBMS normalization, Computer Networks, and setting up your public Proof-of-Work portfolio link.",
    tags: ["OS / DBMS / CN", "Portfolio", "Deadlines"],
  },
];

const DSA_PATTERNS = [
  "Arrays & HashMap",
  "Two Pointers",
  "Sliding Window",
  "Binary Search",
  "Linked List / Stack",
  "Trees & BFS/DFS",
  "Graphs & Shortest Path",
  "Dynamic Programming",
];

const ROOM_PRESETS = [
  { id: "dsa-grind", name: "DSA Night Grind", desc: "Solve 2 medium problems back-to-back in 25m Pomodoro sprints." },
  { id: "dbms-lab", name: "DBMS & Lab Record Sprint", desc: "Finish SQL/Python lab records and export PDFs together." },
  { id: "exam-cram", name: "Night-Before-Exam Room", desc: "Zero-distraction group study cycle for semester internals/finals." },
];

const CampusHub = () => {
  const { allTasks = [], user, addTask, updateTask, installStarterPack, setActiveProjectId } = useBoard();
  const gamification = useXP(allTasks);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("packs");
  const [installingId, setInstallingId] = useState("");

  // Quick DSA form state
  const [dsaForm, setDsaForm] = useState({
    title: "",
    pattern: "Arrays & HashMap",
    complexity: "O(n) time · O(n) space",
    problemUrl: "",
    language: "python",
    code: "",
  });
  const [savingDsa, setSavingDsa] = useState(false);

  // Lab PDF builder state
  const snippetTasks = useMemo(
    () => allTasks.filter((t) => Array.isArray(t.snippets) && t.snippets.length > 0),
    [allTasks],
  );
  const [selectedLabTaskId, setSelectedLabTaskId] = useState("");
  const [labAim, setLabAim] = useState("");
  const [labOutput, setLabOutput] = useState("");

  // Study Room creator
  const [customRoom, setCustomRoom] = useState("cs-squad-room");

  useEffect(() => {
    document.title = "Campus Hub — DevBoard";
  }, []);

  useEffect(() => {
    if (!selectedLabTaskId && snippetTasks.length > 0) {
      setSelectedLabTaskId(snippetTasks[0]._id);
    }
  }, [snippetTasks, selectedLabTaskId]);

  const [dsaFilter, setDsaFilter] = useState("all");
  const dsaTasks = useMemo(() => allTasks.filter(isDsaTask), [allTasks]);
  const dueRevisions = useMemo(
    () =>
      dsaTasks.filter(
        (t) => t.status !== "done" && isRevisionDue(t.revisionAt),
      ),
    [dsaTasks],
  );
  const masteredDsaCount = useMemo(
    () => dsaTasks.filter((t) => t.status === "done").length,
    [dsaTasks],
  );
  const visibleDsaTasks = useMemo(() => {
    if (dsaFilter === "due") return dueRevisions;
    if (dsaFilter === "mastered") return dsaTasks.filter((t) => t.status === "done");
    return dsaTasks;
  }, [dsaFilter, dsaTasks, dueRevisions]);
  const deadlineTasks = useMemo(() => {
    return allTasks
      .filter((t) => t.dueDate && t.status !== "done")
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
  }, [allTasks]);

  const selectedLabTask = useMemo(
    () => snippetTasks.find((t) => t._id === selectedLabTaskId) || snippetTasks[0] || null,
    [snippetTasks, selectedLabTaskId],
  );

  const handleInstallPack = async (packId) => {
    setInstallingId(packId);
    try {
      const res = await installStarterPack(packId);
      toast.success(`Installed "${res?.pack?.name || packId}" into your workspaces!`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not install starter pack");
    } finally {
      setInstallingId("");
    }
  };

  const handleAddDsa = async (e) => {
    e.preventDefault();
    if (!dsaForm.title.trim()) {
      toast.error("Enter a DSA problem title");
      return;
    }
    setSavingDsa(true);
    try {
      const payload = {
        title: dsaForm.title.trim(),
        description: `Pattern: ${dsaForm.pattern}${dsaForm.complexity ? ` (${dsaForm.complexity})` : ""}`,
        status: "inprogress",
        priority: "high",
        taskType: "dsa",
        pattern: dsaForm.pattern,
        complexity: dsaForm.complexity.trim(),
        problemUrl: dsaForm.problemUrl.trim(),
        revisionAt: computeNextRevisionDate(1),
        revisionIntervalDays: 1,
        tags: ["dsa", dsaForm.pattern.toLowerCase().split(" ")[0]],
        snippets: dsaForm.code.trim()
          ? [{ language: dsaForm.language, code: dsaForm.code }]
          : [],
      };
      await addTask(payload);
      setDsaForm({
        title: "",
        pattern: "Arrays & HashMap",
        complexity: "O(n) time · O(n) space",
        problemUrl: "",
        language: "python",
        code: "",
      });
      toast.success("DSA problem added & scheduled for 1-day revision");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save DSA problem");
    } finally {
      setSavingDsa(false);
    }
  };

  const handleScheduleRevision = async (task, days) => {
    try {
      await updateTask(task._id, {
        taskType: "dsa",
        revisionAt: computeNextRevisionDate(days),
        revisionIntervalDays: days,
        status: task.status === "done" ? "inprogress" : task.status,
      });
      toast.success(`Scheduled revision for "${task.title}" in ${days}d`);
    } catch {
      toast.error("Failed to update revision schedule");
    }
  };

  const handleMarkMastered = async (task) => {
    try {
      await updateTask(task._id, { status: "done", revisionAt: null });
      toast.success(`Marked "${task.title}" as Mastered`);
    } catch {
      toast.error("Failed to mark mastered");
    }
  };

  const handleAutoRunSqlForLab = () => {
    const snippet = selectedLabTask?.snippets?.[0];
    if (!snippet) return;
    if (snippet.language === "sql") {
      const res = runSqlSnippet(snippet.code || "");
      const formatted = [
        ...(res.logs || []).map((l) => l.text),
        ...(res.error ? [`Error: ${res.error}`] : []),
      ].join("\n\n");
      setLabOutput(formatted);
      toast.success("SQL output captured for Lab PDF");
    } else {
      toast.info("Open this card on the board to copy live JS/TS/Python output, or paste output below.");
    }
  };

  const handleExportLabPdf = () => {
    if (!selectedLabTask) {
      toast.error("Select a task with a code snippet first");
      return;
    }
    const html = buildLabRecordHtml({
      task: selectedLabTask,
      snippet: selectedLabTask.snippets?.[0] || null,
      outputText: labOutput,
      user: user || {},
      aimText: labAim,
    });
    const win = window.open("", "_blank", "width=900,height=720");
    if (!win) {
      toast.error("Allow popups to print/save Lab Record PDF");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 250);
  };

  const normalizedRoomSlug =
    customRoom
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, "-")
      .replace(/-+/g, "-") || "cs-squad-room";

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-zinc-900 p-5 md:p-8 font-sans">
      <div className="max-w-6xl mx-auto">
        {/* Clean Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-5 border-b border-zinc-200">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="font-extrabold text-sm tracking-tight text-black uppercase">DEVBOARD</span>
              <span className="w-1.5 h-3 bg-black inline-block" />
              <span className="text-xs text-zinc-500 font-mono-code">/ Campus & Engineering Student Hub</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
              Engineering Student Daily Workspace
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Starter subject packs, DSA spaced-repetition queue, 1-click Lab Record PDFs, and Co-Focus study rooms — separated cleanly from your main Kanban board.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <Link
              to="/profile"
              className="btn-tactile px-3.5 py-2 rounded-full border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 font-mono-code flex items-center gap-1.5"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Student Profile</span>
            </Link>
            <Link
              to="/"
              className="btn-tactile px-4 py-2 rounded-full bg-black text-white hover:bg-zinc-800 text-xs font-medium font-mono-code"
            >
              ← Back to Board
            </Link>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <div className="bg-white border border-zinc-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 font-mono-code mb-1">
              <span>DSA QUEUE</span>
              <BrainIcon className="w-4 h-4 text-purple-600" />
            </div>
            <p className="text-xl font-bold text-zinc-900 font-mono-code">
              {dsaTasks.length} <span className="text-xs font-normal text-zinc-500">problems</span>
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 font-mono-code mb-1">
              <span>DUE REVISION</span>
              <FlameIcon className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-xl font-bold text-amber-600 font-mono-code">
              {dueRevisions.length} <span className="text-xs font-normal text-zinc-500">today</span>
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 font-mono-code mb-1">
              <span>LAB / EXAMS</span>
              <ClockIcon className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-xl font-bold text-zinc-900 font-mono-code">
              {deadlineTasks.length} <span className="text-xs font-normal text-zinc-500">upcoming</span>
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 font-mono-code mb-1">
              <span>STUDY XP</span>
              <TrophyIcon className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xl font-bold text-emerald-600 font-mono-code">
              Lv.{gamification.level} · {gamification.currentXp}
            </p>
          </div>
        </div>

        {/* Dedicated Clean Tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-6" role="tablist">
          {[
            { id: "packs", label: "Starter Packs", icon: LayersIcon },
            { id: "dsa", label: `DSA Revision (${dsaTasks.length})`, icon: BrainIcon },
            { id: "labs", label: `Lab PDF & Deadlines (${deadlineTasks.length})`, icon: PrinterIcon },
            { id: "rooms", label: "Study Squad Rooms", icon: UsersIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-1.5 border transition ${
                  active
                    ? "bg-black text-white border-black shadow-xs"
                    : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: 1-Click Starter Packs */}
        {activeTab === "packs" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PACK_CARDS.map((pack) => (
              <div
                key={pack.id}
                className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col justify-between shadow-xs hover:border-zinc-300 transition"
              >
                <div>
                  <span className={`inline-block text-[10px] font-mono-code font-semibold px-2.5 py-0.5 rounded-full border mb-3 ${pack.accent}`}>
                    {pack.badge}
                  </span>
                  <h2 className="text-base font-bold text-zinc-900 mb-1.5">{pack.title}</h2>
                  <p className="text-xs text-zinc-600 leading-relaxed mb-4">{pack.summary}</p>
                  <div className="flex flex-wrap gap-1.5 mb-5">
                    {pack.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-mono-code bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded-md border border-zinc-200"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                  <button
                    type="button"
                    disabled={installingId === pack.id}
                    onClick={() => handleInstallPack(pack.id)}
                    className="btn-tactile px-4 py-2 rounded-xl bg-black text-white hover:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>{installingId === pack.id ? "Installing..." : "Install Pack"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/")}
                    className="text-xs font-mono-code text-zinc-600 hover:text-black px-2 py-1.5"
                  >
                    View on Board →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 2: DSA Spaced Repetition Queue */}
        {activeTab === "dsa" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddDsa}
              className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3 h-fit"
            >
              <div className="flex items-center gap-2 mb-1">
                <CodeIcon className="w-4 h-4 text-purple-600" />
                <h2 className="text-sm font-bold text-zinc-900">Log DSA Problem</h2>
              </div>
              <input
                type="text"
                placeholder="e.g. Container With Most Water"
                value={dsaForm.title}
                onChange={(e) => setDsaForm({ ...dsaForm, title: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={dsaForm.pattern}
                  onChange={(e) => setDsaForm({ ...dsaForm, pattern: e.target.value })}
                  className="bg-zinc-50 border border-zinc-300 rounded-lg px-2.5 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                >
                  {DSA_PATTERNS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="O(n) time · O(1) space"
                  value={dsaForm.complexity}
                  onChange={(e) => setDsaForm({ ...dsaForm, complexity: e.target.value })}
                  className="bg-zinc-50 border border-zinc-300 rounded-lg px-2.5 py-2 text-xs font-mono-code text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                />
              </div>
              <input
                type="url"
                placeholder="https://leetcode.com/problems/..."
                value={dsaForm.problemUrl}
                onChange={(e) => setDsaForm({ ...dsaForm, problemUrl: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs font-mono-code text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono-code text-zinc-500">Solution Snippet</span>
                <select
                  value={dsaForm.language}
                  onChange={(e) => setDsaForm({ ...dsaForm, language: e.target.value })}
                  className="bg-zinc-50 border border-zinc-300 rounded-lg px-2 py-1 text-[11px] font-mono-code text-zinc-800"
                >
                  <option value="python">Python</option>
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                </select>
              </div>
              <textarea
                rows={4}
                placeholder="Paste your clean solution (optional — runs directly in SnippetRunner)"
                value={dsaForm.code}
                onChange={(e) => setDsaForm({ ...dsaForm, code: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-300 rounded-lg p-2.5 text-[11px] font-mono-code text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
              />
              <button
                type="submit"
                disabled={savingDsa}
                className="btn-tactile w-full py-2.5 rounded-xl bg-black text-white hover:bg-zinc-800 text-xs font-medium disabled:opacity-50"
              >
                {savingDsa ? "Adding..." : "Save & Schedule 1d Revision"}
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {dsaTasks.length === 0 ? (
                <div className="bg-white border border-dashed border-zinc-300 rounded-2xl p-8 text-center">
                  <BrainIcon className="w-7 h-7 text-zinc-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-zinc-800">No DSA problems tracked yet</p>
                  <p className="text-xs text-zinc-500 mt-1 mb-4">
                    Add a problem on the left or install the DSA & LeetCode Grind pack in 1 click.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleInstallPack("dsa")}
                    className="btn-tactile px-4 py-2 rounded-xl bg-black text-white text-xs font-medium"
                  >
                    Install DSA Starter Pack
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: "all", label: `All (${dsaTasks.length})` },
                      { id: "due", label: `Due Today (${dueRevisions.length})` },
                      { id: "mastered", label: `Mastered (${masteredDsaCount})` },
                    ].map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setDsaFilter(pill.id)}
                        className={`px-3 py-1 rounded-full text-[11px] font-mono-code border transition ${
                          dsaFilter === pill.id
                            ? "bg-black text-white border-black"
                            : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                  {visibleDsaTasks.length === 0 ? (
                    <div className="bg-white border border-dashed border-zinc-300 rounded-2xl p-6 text-center">
                      <p className="text-xs text-zinc-500">
                        {dsaFilter === "due"
                          ? "No DSA revisions due today."
                          : "No mastered DSA problems yet."}
                      </p>
                    </div>
                  ) : (
                    visibleDsaTasks.map((task) => {
                      const dueNow = task.status !== "done" && isRevisionDue(task.revisionAt);
                      const mastered = task.status === "done";
                      return (
                        <div
                          key={task._id}
                          className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              {mastered ? (
                                <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Mastered
                                </span>
                              ) : dueNow ? (
                                <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                                  Revise Today
                                </span>
                              ) : task.revisionAt ? (
                                <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                                  Revise {new Date(task.revisionAt).toLocaleDateString()}
                                </span>
                              ) : null}
                              {task.pattern && (
                                <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200">
                                  {task.pattern}
                                </span>
                              )}
                              {task.complexity && (
                                <span className="text-[10px] font-mono-code text-zinc-500">
                                  {task.complexity}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <Link
                                to={`/task/${task._id}`}
                                className="text-sm font-semibold text-zinc-900 hover:underline truncate"
                              >
                                {task.title}
                              </Link>
                              {task.problemUrl && (
                                <a
                                  href={task.problemUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-zinc-400 hover:text-black shrink-0"
                                  title="Open external problem URL"
                                >
                                  <ExternalLinkIcon className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {[1, 3, 7].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => handleScheduleRevision(task, d)}
                                className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-[11px] font-mono-code text-zinc-800 border border-zinc-200 transition"
                              >
                                +{d}d
                              </button>
                            ))}
                            {!mastered && (
                              <button
                                type="button"
                                onClick={() => handleMarkMastered(task)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-[11px] font-mono-code text-white flex items-center gap-1 transition"
                              >
                                <CheckIcon className="w-3 h-3" />
                                <span>Mastered</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Lab Record PDF & Submission Deadlines */}
        {activeTab === "labs" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                  <CalendarIcon className="w-4 h-4 text-sky-600" />
                  <span>Lab & Assignment Deadlines</span>
                </h2>
                <button
                  type="button"
                  onClick={() => handleInstallPack("dbms-labs")}
                  className="text-[11px] font-mono-code text-sky-700 hover:underline"
                >
                  + Add DBMS/Python Labs Pack
                </button>
              </div>
              {deadlineTasks.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center bg-zinc-50 rounded-xl border border-dashed border-zinc-200">
                  No active deadlines set yet. Set a due date on any card or install the Semester Labs pack.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {deadlineTasks.map((task) => {
                    const countdown = formatDueCountdown(task.dueDate);
                    const toneCls =
                      countdown?.tone === "overdue"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : countdown?.tone === "urgent"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-sky-50 text-sky-700 border-sky-200";
                    return (
                      <div
                        key={task._id}
                        className="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <Link
                            to={`/task/${task._id}`}
                            className="text-xs font-semibold text-zinc-900 hover:underline block truncate"
                          >
                            {task.title}
                          </Link>
                          <span className="text-[10px] font-mono-code text-zinc-500">
                            {new Date(task.dueDate).toLocaleDateString()} · {task.pattern || task.status}
                          </span>
                        </div>
                        {countdown && (
                          <span className={`text-[10px] font-mono-code font-semibold px-2 py-0.5 rounded-full border shrink-0 ${toneCls}`}>
                            {countdown.label}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center gap-2">
                <PrinterIcon className="w-4 h-4 text-zinc-800" />
                <h2 className="text-sm font-bold text-zinc-900">1-Click Lab Record / Assignment PDF</h2>
              </div>
              <p className="text-xs text-zinc-500">
                Formats your problem aim, code snippet, execution output, and College/Branch header from Profile into a submission-ready sheet.
              </p>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Select Task with Code</label>
                <select
                  value={selectedLabTask?._id || ""}
                  onChange={(e) => setSelectedLabTaskId(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900"
                >
                  {snippetTasks.length === 0 ? (
                    <option value="">No tasks with code snippets yet</option>
                  ) : (
                    snippetTasks.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.title} ({t.snippets?.[0]?.language || "code"})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Aim / Experiment Objective</label>
                <input
                  type="text"
                  placeholder={selectedLabTask?.description || "Write aim or leave blank to use task description"}
                  value={labAim}
                  onChange={(e) => setLabAim(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-zinc-700">Program Execution Output</label>
                  {selectedLabTask?.snippets?.[0]?.language === "sql" && (
                    <button
                      type="button"
                      onClick={handleAutoRunSqlForLab}
                      className="text-[11px] font-mono-code text-sky-700 hover:underline flex items-center gap-1"
                    >
                      <TerminalIcon className="w-3 h-3" />
                      <span>Run SQL & Fill Output</span>
                    </button>
                  )}
                </div>
                <textarea
                  rows={4}
                  placeholder="Paste terminal / SnippetRunner output or click Run SQL & Fill Output above..."
                  value={labOutput}
                  onChange={(e) => setLabOutput(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg p-2.5 text-[11px] font-mono-code text-zinc-900"
                />
              </div>

              <button
                type="button"
                onClick={handleExportLabPdf}
                disabled={!selectedLabTask}
                className="btn-tactile w-full py-2.5 rounded-xl bg-black text-white hover:bg-zinc-800 text-xs font-medium flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <PrinterIcon className="w-4 h-4" />
                <span>Print / Save Lab Record PDF</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 4: Study Squad / Night-Before-Exam Rooms */}
        {activeTab === "rooms" && (
          <div className="space-y-4">
            <div className="bg-white border border-zinc-200 rounded-2xl p-5">
              <h2 className="text-sm font-bold text-zinc-900 mb-1">Create or Join a Live Co-Focus Study Room</h2>
              <p className="text-xs text-zinc-500 mb-4">
                Synced 25:00 Pomodoro timer + active task presence over WebSockets so classmates can grind DSA, labs, or exam prep together.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customRoom}
                  onChange={(e) => setCustomRoom(e.target.value)}
                  placeholder="room-slug (e.g. dbms-night-cram)"
                  className="flex-1 bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900"
                />
                <button
                  type="button"
                  onClick={() => navigate(`/focus/${normalizedRoomSlug}`)}
                  className="btn-tactile px-4 py-2 rounded-xl bg-black text-white hover:bg-zinc-800 text-xs font-medium"
                >
                  Open Room →
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}/focus/${normalizedRoomSlug}`;
                    await copyText(url);
                    toast.success("Copied Study Room invite link!");
                  }}
                  className="btn-tactile px-4 py-2 rounded-xl bg-zinc-100 border border-zinc-200 hover:bg-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <CopyIcon className="w-3.5 h-3.5" />
                  <span>Copy Invite Link</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ROOM_PRESETS.map((room) => (
                <div
                  key={room.id}
                  className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col justify-between"
                >
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900 mb-1">{room.name}</h3>
                    <p className="text-xs text-zinc-500 mb-4">{room.desc}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={`/focus/${room.id}`}
                      className="btn-tactile px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium"
                    >
                      Join Room
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        await copyText(`${window.location.origin}/focus/${room.id}`);
                        toast.success(`Copied ${room.name} invite link`);
                      }}
                      className="text-[11px] font-mono-code text-zinc-600 hover:text-black"
                    >
                      Copy Link
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CampusHub;
