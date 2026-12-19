import React, { useState, useEffect, useRef, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import KanbanBoard from "../components/Board/KanbanBoard";
import PomodoroTimer from "../components/Pomodoro/PomodoroTimer";
import TaskModal from "../components/Task/TaskModal";
import FlowModeModal from "../components/Task/FlowModeModal";
import CommandPalette from "../components/common/CommandPalette";
import Heatmap from "../components/Heatmap/Heatmap";
import {useBoard} from "../context/BoardContext";
import { useGithubStars } from "../hooks/useGithubStars";
import useXP from "../hooks/useXP";
import { XPWidget } from "../components/common/XPWidget";
import jsPDF from "jspdf";
import {
  LogoIcon,
  SearchIcon,
  PlusIcon,
  GithubIcon,
  StarIcon,
  TargetIcon,
  DownloadIcon,
  UploadIcon,
  PrinterIcon,
  TrashIcon,
  KeyboardIcon,
  LogoutIcon,
  FullscreenIcon,
  SparklesIcon,
  CloudIcon,
  ChevronUpIcon,
  XIcon,
  ExternalLinkIcon,
  ActivityIcon,
  MicIcon,
  MessageSquareIcon,
  CheckIcon,
  LayersIcon,
  VSCodeIcon,
  ClaudeIcon,
  GoIcon,
  ZedIcon,
  CopyIcon,
  CodeIcon,
  UsersIcon,
} from "../components/common/Icons";
import { openVisit, touchVisit } from "../utils/lastVisit";
import { timeAgo } from "../utils/timeAgo";
import { buildAiPrompt } from "../utils/buildAiPrompt";
import { copyText } from "../utils/copyText";
import { buildQuickCaptureTask } from "../utils/quickCapture";
import {
  BoardZoomContext,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  clampZoom,
  readStoredZoom,
  storeZoom,
} from "../utils/boardZoom";

const formatStars = (n) => {
  if (n === null || n === undefined) return null;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
};

const CSV_HEADERS = ["Title", "Status", "Priority", "Tags", "Created"];

const calculateStreak = () => {
  try {
    const history = JSON.parse(
      localStorage.getItem("completion_history") || "[]"
    );
    if (!Array.isArray(history)) return 0;
    const completedDays = new Set(
      history
        .map((completion) => {
          const date = new Date(completion);
          return Number.isNaN(date.getTime())
            ? null
            : date.toISOString().slice(0, 10);
        })
        .filter(Boolean)
    );
    const today = new Date();
    const todayKey = today.toISOString().slice(0, 10);
    const yesterday = new Date(today);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    let date = completedDays.has(todayKey) ? today : yesterday;
    let streak = 0;
    while (completedDays.has(date.toISOString().slice(0, 10))) {
      streak += 1;
      date.setUTCDate(date.getUTCDate() - 1);
    }
    return streak;
  } catch {
    return 0;
  }
};

const escapeCsvValue = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${guarded.replace(/"/g, '""')}"`;
};

const toCsv = (rows) =>
  rows.map((row) => row.map(escapeCsvValue).join(",")).join("\r\n");

const parseCsvRows = (text) => {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  let afterQuote = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (afterQuote) {
      if (char === ",") {
        row.push(field);
        field = "";
        afterQuote = false;
      } else if (char === "\n" || char === "\r") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        afterQuote = false;
        if (char === "\r" && text[i + 1] === "\n") i += 1;
      } else if (char !== " " && char !== "\t") {
        throw new Error("Unexpected text after a quoted CSV value.");
      }
      continue;
    }
    if (char === '"') {
      if (field.length > 0) throw new Error("Unexpected quote in a CSV value.");
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      if (char === "\r" && text[i + 1] === "\n") i += 1;
    } else {
      field += char;
    }
  }
  if (inQuotes) throw new Error("The CSV has an unclosed quoted value.");
  if (field.length > 0 || row.length > 0 || afterQuote) {
    row.push(field);
    rows.push(row);
  }
  return rows;
};

const VALID_STATUSES = new Set(["backlog", "inprogress", "review", "done"]);
const VALID_PRIORITIES = new Set(["low", "medium", "high"]);

const formatCsvDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

const THEMES = {
  blue: { name: "Blue", accent: "#2563eb", bg: "#f8f9fc" },
  indigo: { name: "Indigo", accent: "#4f46e5", bg: "#f5f7ff" },
  purple: { name: "Purple", accent: "#7c3aed", bg: "#f8f5ff" },
  emerald: { name: "Emerald", accent: "#059669", bg: "#f3faf6" },
  amber: { name: "Amber", accent: "#d97706", bg: "#fffbeb" },
  rose: { name: "Rose", accent: "#e11d48", bg: "#fff5f7" },
  cyan: { name: "Cyan", accent: "#0891b2", bg: "#f0fdfa" },
};

const MOOD_THEMES = {
  sunrise: { name: "Morning", accent: "#d97706", bg: "#fffbeb" },
  focus: { name: "Focus time", accent: "#2563eb", bg: "#f5f7ff" },
  evening: { name: "Evening", accent: "#e11d48", bg: "#fff5f7" },
  night: { name: "Night mode", accent: "#6366f1", bg: "#f8f9fc" },
};

const getTimeMood = (hour = new Date().getHours()) => {
  if (hour >= 5 && hour < 10) return "sunrise";
  if (hour >= 10 && hour < 17) return "focus";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
};

const getWeatherMood = (code) => {
  if ([0, 1].includes(code)) return "clear";
  if ([2, 3, 45, 48].includes(code)) return "cloudy";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code))
    return "rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if ([95, 96, 99].includes(code)) return "storm";
  return null;
};

const WEATHER_ACCENTS = {
  clear: "#FBBF24",
  cloudy: "#94A3B8",
  rain: "#38BDF8",
  snow: "#BAE6FD",
  storm: "#A78BFA",
};

const parseVoiceTask = (transcript) => {
  const priorityMatch = transcript.match(
    /(?:\b(?:with|as)\s+)?\b(high|medium|low)\s+priority\b|\bpriority\s+(high|medium|low)\b/i
  );
  const priority = (
    priorityMatch?.[1] ||
    priorityMatch?.[2] ||
    "medium"
  ).toLowerCase();
  const title = transcript
    .replace(
      /(?:\b(?:with|as)\s+)?\b(?:high|medium|low)\s+priority\b|\bpriority\s+(?:high|medium|low)\b/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .replace(/[\s;:.!?]+$/, "")
    .trim();
  return { title, priority };
};

const Dashboard = () => {
  const {
    user,
    activeSprint,
    logout,
    logoutAll,
    updateUser,
    updateTask,
    deleteTask,
    loading,
    searchQuery,
    setSearchQuery,
    tasks,
    addTask,
    viewTask,
    activeTag,
    setActiveTag,
    recentActivity,
    projects,
    activeProjectId,
    setActiveProjectId,
    createProject,
  } = useBoard();
  const navigate = useNavigate();
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDesc, setNewProjectDesc] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const { stars, loading: starsLoading } = useGithubStars();
  const [shareToken, setShareToken] = useState(null);
  const [shareRawToken, setShareRawToken] = useState(null);
  const [shareIntakeEnabled, setShareIntakeEnabled] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);

  useEffect(() => {
    if (!user?.token || user.token === "mock-token") {
      setShareToken(null);
      setShareRawToken(null);
      setShareIntakeEnabled(false);
      return;
    }
    let cancelled = false;
    axios
      .get("/api/v1/share/status", {
        headers: { Authorization: `Bearer ${user.token}` },
      })
      .then(({ data }) => {
        if (!cancelled && data?.token) {
          setShareRawToken(data.token);
          setShareIntakeEnabled(Boolean(data.intakeEnabled));
          setShareToken(`${window.location.origin}/share/board/${data.token}`);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.token]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const captured = params.get("capture");
    if (!captured) return;
    window.history.replaceState({}, "", window.location.pathname);
    const parsed = buildQuickCaptureTask(captured);
    if (!parsed) return;
    addTask(parsed.payload)
      .then(() => toast.success("Captured from DevBoard Bookmarklet!"))
      .catch(() => setQuickInput(captured));
  }, []);
  const gamification = useXP();

  const calculateDebtScore = () => {
    const debtTasks = tasks.filter(
      (t) =>
        t.tags?.some((tag) =>
          ["tech-debt", "refactor", "hack", "fixme", "legacy"].includes(
            tag.toLowerCase()
          )
        ) && t.status !== "done"
    );
    const score = debtTasks.reduce((acc, t) => {
      const weight = t.priority === "high" ? 3 : t.priority === "medium" ? 2 : 1;
      return acc + weight;
    }, 0);
    const level =
      score === 0
        ? "clean"
        : score < 5
        ? "manageable"
        : score < 10
        ? "concerning"
        : "critical";
    return { score, level, count: debtTasks.length };
  };

  const debt = calculateDebtScore();
  const [streak, setStreak] = useState(calculateStreak);
  const [showBurndown, setShowBurndown] = useState(false);
  const [standupCopied, setStandupCopied] = useState(false);
  const [standupSending, setStandupSending] = useState(false);
  const [quickInput, setQuickInput] = useState("");
  const [quickCapturing, setQuickCapturing] = useState(false);

  const latestPausedTask = useMemo(() => {
    const paused = tasks.filter(
      (t) => t.status !== "done" && t.contextSnapshot?.pausedAt
    );
    if (paused.length === 0) return null;
    return paused.sort(
      (a, b) =>
        new Date(b.contextSnapshot.pausedAt).getTime() -
        new Date(a.contextSnapshot.pausedAt).getTime()
    )[0];
  }, [tasks]);

  const handleQuickCapture = async (rawText) => {
    const parsed = buildQuickCaptureTask(rawText);
    if (!parsed || quickCapturing) return;
    setQuickCapturing(true);
    try {
      await addTask(parsed.payload);
      setQuickInput("");
      const label =
        parsed.kind === "trace"
          ? "Captured bug card from stack trace"
          : parsed.kind === "github"
            ? `Imported #${parsed.github.number} to Backlog`
            : parsed.kind === "todo"
              ? "Captured TODO card"
              : "Captured quick task";
      toast.success(label);
    } catch {
      toast.error("Could not capture task");
    } finally {
      setQuickCapturing(false);
    }
  };

  useEffect(() => {
    const onGlobalPaste = (e) => {
      if (document.querySelector(".fixed.inset-0")) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const pasted = e.clipboardData?.getData("text")?.trim();
      if (!pasted || pasted.length < 4) return;
      e.preventDefault();
      handleQuickCapture(pasted);
    };
    window.addEventListener("paste", onGlobalPaste);
    return () => window.removeEventListener("paste", onGlobalPaste);
  });

  const buildStandupWithGit = async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);

    const done = tasks.filter(
      (t) => t.status === "done" && new Date(t.updatedAt) >= yesterday
    );
    const inProgress = tasks.filter((t) => t.status === "inprogress");
    const blocked = tasks.filter((t) => t.blockedBy?.length > 0);

    let flowSessions = [];
    try {
      const stored = JSON.parse(localStorage.getItem("devboard_flow_logs") || "[]");
      if (Array.isArray(stored)) {
        flowSessions = stored.filter((entry) => new Date(entry.loggedAt) >= yesterday);
      }
    } catch {
      flowSessions = [];
    }

    const ghCommits = [];
    const ghUser = (user?.githubUsername || profileForm?.githubUsername || "").trim();
    if (ghUser) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1600);
      try {
        const res = await fetch(
          `https://api.github.com/users/${encodeURIComponent(ghUser)}/events/public?per_page=20`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const events = await res.json();
          const cutoff = Date.now() - 24 * 3600 * 1000;
          for (const ev of Array.isArray(events) ? events : []) {
            if (ev.type !== "PushEvent" || new Date(ev.created_at).getTime() < cutoff) continue;
            for (const c of ev.payload?.commits || []) {
              const msg = String(c.message || "").split("\n")[0].trim();
              if (msg) ghCommits.push(`- ${msg} (${ev.repo?.name || "git"})`);
              if (ghCommits.length >= 8) break;
            }
            if (ghCommits.length >= 8) break;
          }
        }
      } catch {
        // Fallback to local DevBoard state if GitHub rate-limits or offline
      } finally {
        clearTimeout(timer);
      }
    }

    const sections = [];
    if (ghCommits.length > 0) {
      sections.push(`[GitHub Commits] Last 24h:\n${ghCommits.join("\n")}`);
    }
    sections.push(
      `[Completed] Yesterday:\n${done.map((t) => `- ${t.title}`).join("\n") || "- No tasks completed"}`,
      `[In Progress] Today:\n${inProgress.map((t) => `- ${t.title}`).join("\n") || "- No tasks in progress"}`,
      `[Blockers]:\n${blocked.map((t) => `- ${t.title}`).join("\n") || "- No blockers"}`
    );
    if (latestPausedTask?.contextSnapshot?.nextStep) {
      sections.push(
        `[Resume Next]:\n- ${latestPausedTask.title} -> ${latestPausedTask.contextSnapshot.nextStep}`
      );
    }
    if (flowSessions.length > 0) {
      sections.push(
        `[Flow Sessions] (${flowSessions.length}):\n${flowSessions.map((f) => `- ${f.title}`).join("\n")}`
      );
    }
    return sections.join("\n\n");
  };

  const generateStandup = async () => {
    const standup = await buildStandupWithGit();
    await copyText(standup);
    setStandupCopied(true);
    toast.success("Standup copied (with latest tasks & Git activity)");
    setTimeout(() => setStandupCopied(false), 2000);
  };

  const sendStandupWebhook = async () => {
    const configuredUrl = (user?.webhookUrl || webhookUrl || "").trim();
    if (!configuredUrl) {
      setShowWebhookSettings(true);
      toast.info("Add your Discord / Slack / Webhook URL to send Standup");
      return;
    }
    setStandupSending(true);
    try {
      const standupText = await buildStandupWithGit();
      await axios.post(
        "/api/v1/auth/standup-webhook",
        { text: standupText },
        webhookHeaders
      );
      toast.success("Standup sent to webhook!");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send standup");
    } finally {
      setStandupSending(false);
    }
  };

  const burndownData = useMemo(() => {
    const sprintStart = activeSprint?.startDate
      ? new Date(activeSprint.startDate)
      : new Date(Date.now() - 14 * 86400000);
    const totalTasks = tasks.length;
    const days = 14;
    const maxY = Math.max(totalTasks, 1);
    const W = 300;
    const H = 100;
    const pad = 10;
    const innerW = W - pad * 2;
    const innerH = H - pad * 2;
    const idealLine = Array.from({ length: days }, (_, i) => ({
      day: i + 1,
      ideal: Math.round(totalTasks - (totalTasks / days) * i),
    }));
    const actualLine = idealLine.map((dayObj) => {
      const date = new Date(sprintStart);
      date.setDate(date.getDate() + dayObj.day);
      const remaining = tasks.filter((t) => {
        if (t.status !== "done") return true;
        const doneDate = new Date(
          t.updatedAt || t.createdAt || Date.now()
        );
        return doneDate > date;
      }).length;
      return { day: dayObj.day, actual: remaining };
    });
    const idealPoints = idealLine
      .map(
        (d, i) =>
          `${pad + (i / (days - 1)) * innerW},${
            pad + ((maxY - d.ideal) / maxY) * innerH
          }`
      )
      .join(" ");
    const actualPoints = actualLine
      .map(
        (d, i) =>
          `${pad + (i / (days - 1)) * innerW},${
            pad + ((maxY - d.actual) / maxY) * innerH
          }`
      )
      .join(" ");
    return { idealPoints, actualPoints };
  }, [tasks, activeSprint]);

  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const listeningRef = useRef(false);
  const voiceResultHandledRef = useRef(false);
  const voiceHandlerRef = useRef(null);

  const recordTaskCompletion = () => {
    try {
      const history = JSON.parse(
        localStorage.getItem("completion_history") || "[]"
      );
      const completions = Array.isArray(history) ? history : [];
      completions.push(new Date().toISOString());
      localStorage.setItem("completion_history", JSON.stringify(completions));
      setStreak(calculateStreak());
    } catch {
      // Keep dashboard usable if storage fails
    }
  };

  const handleTaskCompleted = (completedTask) => {
    recordTaskCompletion();
    if (completedTask) {
      gamification.awardTaskXP(completedTask);
    }
  };

  const [showWebhookSettings, setShowWebhookSettings] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSaving, setWebhookSaving] = useState(false);
  const [webhookLoaded, setWebhookLoaded] = useState(false);

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [cliToken, setCliToken] = useState("");
  const [cliTokenPrefix, setCliTokenPrefix] = useState(user?.apiTokenPrefix || "");
  const [cliTokenLoading, setCliTokenLoading] = useState(false);
  const [cliTokenCopied, setCliTokenCopied] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    githubUsername: user?.githubUsername || "",
    webhookUrl: user?.webhookUrl || "",
    createdAt: user?.createdAt || "",
    lastActive: user?.lastActive || "",
  });

  const openProfileModal = async () => {
    setProfileForm({
      name: user?.name || "",
      email: user?.email || "",
      githubUsername: user?.githubUsername || "",
      webhookUrl: user?.webhookUrl || webhookUrl || "",
      createdAt: user?.createdAt || "",
      lastActive: user?.lastActive || "",
    });
    setCliToken("");
    setCliTokenPrefix(user?.apiTokenPrefix || "");
    setShowProfileModal(true);
    if (!user?.token || user.token === "mock-token") return;
    setProfileLoading(true);
    try {
      const { data } = await axios.get("/api/v1/auth/me", webhookHeaders);
      if (data) {
        setProfileForm({
          name: data.name || "",
          email: data.email || "",
          githubUsername: data.githubUsername || "",
          webhookUrl: data.webhookUrl || "",
          createdAt: data.createdAt || "",
          lastActive: data.lastActive || "",
        });
        setCliTokenPrefix(data.apiTokenPrefix || "");
        setWebhookUrl(data.webhookUrl || "");
        setWebhookLoaded(true);
        updateUser({
          name: data.name,
          email: data.email,
          githubUsername: data.githubUsername,
          webhookUrl: data.webhookUrl,
          apiTokenPrefix: data.apiTokenPrefix || "",
        });
      }
    } catch {
      // Keep local user info if offline
    } finally {
      setProfileLoading(false);
    }
  };

  const handleGenerateCliToken = async () => {
    setCliTokenLoading(true);
    try {
      const { data } = await axios.post("/api/v1/auth/api-token", {}, webhookHeaders);
      setCliToken(data.token);
      setCliTokenPrefix(data.apiTokenPrefix || "");
      updateUser({ apiTokenPrefix: data.apiTokenPrefix || "" });
      toast.success("Personal CLI API token generated");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not generate CLI token");
    } finally {
      setCliTokenLoading(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      toast.error("Name cannot be empty");
      return;
    }
    setProfileSaving(true);
    try {
      const payload = {
        name: profileForm.name.trim(),
        githubUsername: profileForm.githubUsername.trim(),
        webhookUrl: profileForm.webhookUrl.trim(),
      };
      const { data } = await axios.put(
        "/api/v1/auth/profile",
        payload,
        webhookHeaders
      );
      updateUser({
        name: data.name,
        githubUsername: data.githubUsername,
        webhookUrl: data.webhookUrl,
      });
      setWebhookUrl(data.webhookUrl || "");
      toast.success("Profile updated");
      setShowProfileModal(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update profile");
    } finally {
      setProfileSaving(false);
    }
  };

  const [showGithubImport, setShowGithubImport] = useState(false);
  const [githubRepo, setGithubRepo] = useState("anoopcodehack/DevBoard");
  const [githubIssues, setGithubIssues] = useState([]);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState("");
  const [importingIssueId, setImportingIssueId] = useState(null);

  const handleFetchGithubIssues = async (e) => {
    if (e) e.preventDefault();
    const repo = githubRepo.trim();
    if (!/^[^/\s]+\/[^/\s]+$/.test(repo)) {
      setGithubError("Enter a valid repo in owner/repo format.");
      return;
    }
    setGithubLoading(true);
    setGithubError("");
    try {
      if (user?.token && user.token !== "mock-token") {
        const { data } = await axios.get(
          `/api/v1/github/issues?repo=${encodeURIComponent(repo)}`,
          webhookHeaders,
        );
        setGithubIssues(Array.isArray(data) ? data : []);
      } else {
        const res = await fetch(
          `https://api.github.com/repos/${repo}/issues?state=open&per_page=15`,
          { headers: { Accept: "application/vnd.github.v3+json" } },
        );
        if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
        const raw = await res.json();
        setGithubIssues(
          (Array.isArray(raw) ? raw : [])
            .filter((item) => !item.pull_request)
            .map((i) => ({
              number: i.number,
              title: i.title,
              url: i.html_url,
              labels: (i.labels || []).map((l) => l.name),
              body: i.body || "",
            })),
        );
      }
    } catch (err) {
      setGithubError(err.response?.data?.message || err.message || "Could not load GitHub issues.");
      setGithubIssues([]);
    } finally {
      setGithubLoading(false);
    }
  };

  const handleImportGithubIssue = async (issue) => {
    setImportingIssueId(issue.number);
    try {
      await addTask({
        title: issue.title,
        description: (issue.body || "").slice(0, 480),
        githubIssueUrl: issue.url,
        githubIssueNumber: issue.number,
        tags: issue.labels?.length ? issue.labels : ["github"],
        status: "backlog",
        priority: "medium",
      });
      toast.success(`Imported #${issue.number}`);
    } catch {
      toast.error(`Failed to import #${issue.number}`);
    } finally {
      setImportingIssueId(null);
    }
  };

  const webhookHeaders = {
    headers: { Authorization: user?.token ? `Bearer ${user.token}` : "" },
  };

  const openWebhookSettings = async () => {
    setShowWebhookSettings(true);
    if (!webhookLoaded) {
      try {
        const { data } = await axios.get("/api/v1/auth/me", webhookHeaders);
        setWebhookUrl(data?.webhookUrl || "");
      } catch {
        // older server without GET
      }
      setWebhookLoaded(true);
    }
  };

  const handleSaveWebhook = async () => {
    setWebhookSaving(true);
    try {
      await axios.put(
        "/api/v1/auth/profile",
        { webhookUrl: webhookUrl.trim() },
        webhookHeaders
      );
      toast.success("Webhook URL saved");
    } catch {
      toast.error("Could not save the webhook URL");
    } finally {
      setWebhookSaving(false);
    }
  };

  const [countAnim, setCountAnim] = useState(false);
  const prevCount = useRef(tasks.length);
  useEffect(() => {
    if (prevCount.current !== tasks.length) {
      setCountAnim(true);
      const timer = setTimeout(() => {
        setCountAnim(false);
      }, 400);
      prevCount.current = tasks.length;
      return () => clearTimeout(timer);
    }
  }, [tasks.length]);

  const handleSelectTask = async (task) => {
    setSelectedTask(task);
    try {
      const viewedTask = await viewTask(task._id);
      if (viewedTask) setSelectedTask(viewedTask);
    } catch (err) {
      console.error("Failed to record task view:", err);
    }
  };

  useEffect(() => {
    document.title = "DevBoard Developer Kanban";
  }, []);

  const [lastVisit] = useState(() => openVisit());
  useEffect(() => {
    const id = setInterval(touchVisit, 60 * 1000);
    return () => clearInterval(id);
  }, []);

  const [focusMode, setFocusMode] = useState(false);
  const [showTelemetryBar, setShowTelemetryBar] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [flowTask, setFlowTask] = useState(null);
  const [isCreatingFirstTask, setIsCreatingFirstTask] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [retroCopied, setRetroCopied] = useState(false);
  const csvInputRef = useRef(null);

  const [autoThemeEnabled, setAutoThemeEnabled] = useState(
    () => localStorage.getItem("board_auto_theme") === "true"
  );
  const [timeMood, setTimeMood] = useState(() => getTimeMood());
  const [weatherCoordinates, setWeatherCoordinates] = useState(null);
  const [weatherCode, setWeatherCode] = useState(null);
  const [weatherStatus, setWeatherStatus] = useState("off");
  const weatherRequestId = useRef(0);

  const [theme, setTheme] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("board_theme")) || "blue";
    } catch {
      return "blue";
    }
  });

  const moodTheme = MOOD_THEMES[timeMood] || MOOD_THEMES.night;
  const weatherMood = getWeatherMood(weatherCode);
  const activeTheme = autoThemeEnabled
    ? {
        ...moodTheme,
        accent: WEATHER_ACCENTS[weatherMood] || moodTheme.accent,
      }
    : THEMES[theme] || THEMES.blue;

  useEffect(() => {
    document.documentElement.style.setProperty("--accent", activeTheme.accent);
    document.documentElement.style.setProperty(
      "--accent-10",
      `${activeTheme.accent}1A`
    );
    document.documentElement.style.setProperty(
      "--accent-20",
      `${activeTheme.accent}33`
    );
    document.documentElement.style.setProperty("--bg", activeTheme.bg);
  }, [activeTheme.accent, activeTheme.bg]);

  const [zoom, setZoom] = useState(readStoredZoom);
  const changeZoom = (next) => {
    const value = clampZoom(next);
    setZoom(value);
    storeZoom(value);
  };

  const [wideScreen, setWideScreen] = useState(
    () => window.matchMedia("(min-width: 768px)").matches
  );

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const onChange = (e) => setWideScreen(e.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const boardZoom = wideScreen ? zoom : 1;

  useEffect(() => {
    localStorage.setItem("board_theme", JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("board_auto_theme", String(autoThemeEnabled));
  }, [autoThemeEnabled]);

  useEffect(() => {
    if (!autoThemeEnabled) return undefined;
    const updateTimeMood = () => setTimeMood(getTimeMood());
    updateTimeMood();
    const interval = setInterval(updateTimeMood, 60 * 1000);
    return () => clearInterval(interval);
  }, [autoThemeEnabled]);

  useEffect(() => {
    if (!autoThemeEnabled || !weatherCoordinates) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    const loadWeather = async () => {
      setWeatherStatus("loading");
      try {
        const params = new URLSearchParams({
          latitude: String(weatherCoordinates.latitude),
          longitude: String(weatherCoordinates.longitude),
          current: "weather_code",
          timezone: "auto",
        });
        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?${params}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error("Weather request failed");
        const data = await response.json();
        if (!cancelled && Number.isFinite(data.current?.weather_code)) {
          setWeatherCode(data.current.weather_code);
          setWeatherStatus("ready");
        } else if (!cancelled) {
          setWeatherStatus("unavailable");
        }
      } catch {
        if (!cancelled) {
          setWeatherCode(null);
          setWeatherStatus("unavailable");
        }
      }
    };
    loadWeather();
    const interval = setInterval(loadWeather, 30 * 60 * 1000);
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(interval);
    };
  }, [autoThemeEnabled, weatherCoordinates]);

  const handleVoice = () => {
    if (listeningRef.current) {
      recognitionRef.current?.stop();
      return;
    }
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Voice task creation is not supported by this browser.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    listeningRef.current = true;
    voiceResultHandledRef.current = false;

    recognition.onstart = () => setListening(true);
    recognition.onresult = async (event) => {
      if (voiceResultHandledRef.current) return;
      voiceResultHandledRef.current = true;
      const transcript = Array.from(event.results)
        .filter((result) => result.isFinal)
        .map((result) => result[0]?.transcript || "")
        .join(" ")
        .trim();
      if (!transcript) {
        toast.warn("I couldn't hear a task. Try speaking again.");
        return;
      }
      const task = parseVoiceTask(transcript);
      if (!task.title) {
        toast.warn("Please say a task title along with its priority.");
        return;
      }
      try {
        await addTask({ ...task, status: "backlog" });
        toast.success(`Created task: ${task.title}`);
      } catch (error) {
        console.error("Voice task creation failed:", error);
        toast.error("Could not create the voice task.");
      }
    };
    recognition.onerror = () => {
      listeningRef.current = false;
      setListening(false);
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      listeningRef.current = false;
      setListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (error) {
      listeningRef.current = false;
      setListening(false);
      recognitionRef.current = null;
    }
  };
  voiceHandlerRef.current = handleVoice;

  const handleToggleAutoTheme = () => {
    const nextEnabled = !autoThemeEnabled;
    setAutoThemeEnabled(nextEnabled);
    if (!nextEnabled) {
      weatherRequestId.current += 1;
      setWeatherCoordinates(null);
      setWeatherCode(null);
      setWeatherStatus("off");
    }
  };

  const handleUseLocalWeather = () => {
    if (!navigator.geolocation) {
      setWeatherStatus("unavailable");
      return;
    }
    setWeatherStatus("requesting");
    const requestId = ++weatherRequestId.current;
    navigator.geolocation.getCurrentPosition(
      (coords) => {
        if (requestId !== weatherRequestId.current) return;
        setWeatherCoordinates({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
      },
      () => {
        if (requestId !== weatherRequestId.current) return;
        setWeatherCode(null);
        setWeatherStatus("unavailable");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 30 * 60 * 1000 }
    );
  };

  const handleSelectManualTheme = (name) => {
    weatherRequestId.current += 1;
    setTheme(name);
    setAutoThemeEnabled(false);
    setWeatherCoordinates(null);
    setWeatherCode(null);
    setWeatherStatus("off");
  };

  const [searchHistory, setSearchHistory] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("search_history") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape") {
        setShowHelp(false);
        setShowProfileModal(false);
        setShowGithubImport(false);
        setShowWebhookSettings(false);
        setShowShareModal(false);
        setShowProjectModal(false);
        return;
      }
      const target = e.target;
      const isTypingTarget =
        target instanceof HTMLElement &&
        target.matches(
          "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], button, a, [role='button']"
        );
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key === "0"
      ) {
        e.preventDefault();
        changeZoom(1);
        toast.info("Board zoom reset to 100%");
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        setShowPalette((v) => !v);
        return;
      }

      if (document.querySelector(".fixed.inset-0")) return;
      if (
        e.code === "Space" &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isTypingTarget &&
        !listeningRef.current
      ) {
        e.preventDefault();
        voiceHandlerRef.current?.();
        return;
      }
      if (isTypingTarget) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setIsCreatingFirstTask(true);
      }
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShowHelp((v) => !v);
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        document.getElementById("board-search-input")?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(
    () => () => {
      recognitionRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () =>
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
  }, []);

  useEffect(() => {
    const handleScroll = (event) => {
      let scrollTop = 0;
      if (event.target === document || event.target === window) {
        scrollTop = window.scrollY;
      } else if (event.target) {
        scrollTop = event.target.scrollTop;
      }
      setShowTop(scrollTop > 200);
    };
    window.addEventListener("scroll", handleScroll, true);
    return () => window.removeEventListener("scroll", handleScroll, true);
  }, []);

  const handleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch (error) {
      console.warn("Fullscreen toggle failed:", error);
    }
  };

  const handleLogout = () => {
    if (window.confirm("Sign out of DevBoard?")) {
      logout();
    }
  };

  const handleClearDone = async () => {
    const doneTasks = tasks.filter((t) => t.status === "done");
    if (doneTasks.length === 0) {
      toast.info("No completed tasks to archive");
      return;
    }
    if (window.confirm(`Archive all ${doneTasks.length} completed tasks?`)) {
      await Promise.all(doneTasks.map((t) => deleteTask(t._id)));
      toast.success(`Archived ${doneTasks.length} completed tasks`);
    }
  };

  const handleSessionComplete = async () => {
    if (selectedTask) {
      await updateTask(selectedTask._id, {
        pomodoroCount: (selectedTask.pomodoroCount || 0) + 1,
      });
    }
  };

  const handleSearch = (query) => {
    setSearchQuery(query);
    const trimmed = query.trim();
    if (!trimmed) return;
    const updated = [
      trimmed,
      ...searchHistory.filter(
        (h) => h.toLowerCase() !== trimmed.toLowerCase()
      ),
    ].slice(0, 5);
    setSearchHistory(updated);
    localStorage.setItem("search_history", JSON.stringify(updated));
  };

  const handleExportCSV = () => {
    const rows = tasks.map((t) => [
      t.title,
      t.status,
      t.priority,
      t.tags?.join("; ") || "",
      formatCsvDate(t.createdAt),
    ]);
    const csv = `\uFEFF${toCsv([CSV_HEADERS, ...rows])}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `devboard-tasks-${formatCsvDate(Date.now())}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const generateRetro = async () => {
    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    const completed = tasks.filter(
      (t) => t.status === "done" && new Date(t.updatedAt) > twoWeeksAgo
    );
    const stuck = tasks.filter(
      (t) =>
        t.status === "inprogress" &&
        Math.floor((Date.now() - new Date(t.updatedAt)) / 86400000) > 5
    );
    const highDone = completed.filter((t) => t.priority === "high");
    const retro = `# Sprint Retrospective
Generated: ${new Date().toLocaleDateString()}

## What went well
- Completed ${completed.length} tasks this sprint
- Closed ${highDone.length} high priority items
${completed
  .slice(0, 3)
  .map((t) => `- ${t.title}`)
  .join("\n")}

## What needs improvement
${
  stuck.length > 0
    ? `- ${stuck.length} tasks stuck in progress >5 days`
    : "- No stuck tasks this sprint!"
}
${stuck
  .slice(0, 3)
  .map((t) => `- ${t.title}`)
  .join("\n")}

## Action items for next sprint
- Review ${tasks.filter((t) => t.status === "backlog").length} backlog items
- Prioritize blocked tasks first`;

    try {
      await navigator.clipboard.writeText(retro);
      setRetroCopied(true);
      setTimeout(() => setRetroCopied(false), 2000);
    } catch {
      toast.error("Could not copy the retro to the clipboard");
    }
  };

  const handleExportPDF = () => {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 12;
    const contentWidth = pageWidth - margin * 2;
    const columnGap = 5;
    const columnWidth = (contentWidth - columnGap * 3) / 4;
    const boardTop = 65;
    const bottomLimit = pageHeight - 18;
    const columnHeight = bottomLimit - boardTop;

    const columns = [
      {
        status: "backlog",
        label: "TO DO",
        color: [145, 150, 160],
        light: [240, 242, 245],
      },
      {
        status: "inprogress",
        label: "IN PROGRESS",
        color: [65, 125, 220],
        light: [230, 239, 253],
      },
      {
        status: "review",
        label: "IN REVIEW",
        color: [205, 155, 55],
        light: [251, 243, 224],
      },
      {
        status: "done",
        label: "DONE",
        color: [55, 155, 105],
        light: [228, 245, 235],
      },
    ];

    const normalizeStatus = (value) =>
      String(value || "")
        .toLowerCase()
        .replace(/[\s_-]/g, "");

    const groupedTasks = columns.map((column) =>
      tasks.filter(
        (task) =>
          normalizeStatus(task.status) === normalizeStatus(column.status)
      )
    );

    const totalTasks = tasks.length;
    const completedTasks = groupedTasks[3].length;
    const inProgressTasks = groupedTasks[1].length;
    const completionRate = totalTasks
      ? Math.round((completedTasks / totalTasks) * 100)
      : 0;

    const priorityStyles = {
      high: { bg: [252, 226, 226], text: [185, 55, 55] },
      medium: { bg: [254, 249, 195], text: [146, 105, 25] },
      low: { bg: [219, 234, 254], text: [45, 90, 190] },
    };

    const tagColors = [
      { bg: [232, 240, 254], text: [55, 100, 175] },
      { bg: [237, 231, 250], text: [115, 80, 165] },
      { bg: [230, 244, 238], text: [55, 125, 90] },
    ];

    const getLimitedLines = (text, width, maxLines) => {
      const fullLines = doc.splitTextToSize(String(text || ""), width);
      if (fullLines.length <= maxLines) {
        return fullLines;
      }
      const result = fullLines.slice(0, maxLines);
      let lastLine = result[maxLines - 1];
      while (
        lastLine.length > 0 &&
        doc.getTextWidth(lastLine + "...") > width
      ) {
        lastLine = lastLine.slice(0, -1).trimEnd();
      }
      result[maxLines - 1] = lastLine + "...";
      return result;
    };

    const prepareTags = (tags, maxWidth) => {
      const tagList = Array.isArray(tags)
        ? tags
        : typeof tags === "string"
        ? tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean)
        : [];
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      const rows = [[]];
      let currentWidth = 0;
      tagList.forEach((tag) => {
        const label =
          String(tag).length > 16
            ? String(tag).slice(0, 15) + "..."
            : String(tag);
        const badgeWidth = Math.min(doc.getTextWidth(label) + 5, maxWidth);
        if (
          currentWidth + badgeWidth > maxWidth &&
          rows[rows.length - 1].length > 0
        ) {
          rows.push([]);
          currentWidth = 0;
        }
        rows[rows.length - 1].push({
          label,
          width: badgeWidth,
        });
        currentWidth += badgeWidth + 1.5;
      });
      return rows.filter((row) => row.length > 0);
    };

    const drawHeader = () => {
      let y = 18;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(21);
      doc.setTextColor(35, 40, 55);
      doc.text("DevBoard", margin, y);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(110, 115, 130);
      doc.text("PROJECT BOARD REPORT", margin, y + 7);
      doc.setFontSize(8);
      doc.text(
        `Generated: ${new Date().toLocaleDateString()}`,
        pageWidth - margin,
        y + 2,
        { align: "right" }
      );

      const summaryY = 30;
      const summaryHeight = 27;
      const metricWidth = contentWidth / 4;
      doc.setFillColor(247, 248, 251);
      doc.setDrawColor(235, 237, 242);
      doc.roundedRect(margin, summaryY, contentWidth, summaryHeight, 2.5, 2.5, "FD");

      const metrics = [
        { value: totalTasks, label: "TOTAL TASKS" },
        { value: completedTasks, label: "COMPLETED" },
        { value: `${completionRate}%`, label: "COMPLETION" },
        { value: inProgressTasks, label: "IN PROGRESS" },
      ];
      metrics.forEach((metric, index) => {
        const x = margin + index * metricWidth;
        if (index > 0) {
          doc.setDrawColor(225, 228, 234);
          doc.line(x, summaryY + 5, x, summaryY + summaryHeight - 5);
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);
        doc.setTextColor(40, 48, 65);
        doc.text(String(metric.value), x + 6, summaryY + 12);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(125, 130, 140);
        doc.text(metric.label, x + 6, summaryY + 21);
      });
    };

    const drawColumns = () => {
      columns.forEach((column, index) => {
        const x = margin + index * (columnWidth + columnGap);
        doc.setFillColor(248, 249, 251);
        doc.setDrawColor(233, 235, 240);
        doc.roundedRect(x, boardTop, columnWidth, columnHeight, 3, 3, "FD");
        doc.setFillColor(...column.color);
        doc.circle(x + 5, boardTop + 9, 1.5, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(45, 52, 65);
        doc.text(column.label, x + 9, boardTop + 10);

        const count = groupedTasks[index].length;
        const countText = String(count);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        const badgeWidth = doc.getTextWidth(countText) + 6;
        const badgeX = x + columnWidth - badgeWidth - 3;
        doc.setFillColor(...column.light);
        doc.roundedRect(badgeX, boardTop + 4.5, badgeWidth, 7, 2, 2, "F");
        doc.setTextColor(...column.color);
        doc.text(countText, badgeX + badgeWidth / 2, boardTop + 9.3, {
          align: "center",
        });
        doc.setDrawColor(230, 232, 237);
        doc.line(x + 3, boardTop + 15, x + columnWidth - 3, boardTop + 15);
      });
    };

    const prepareCard = (task, cardWidth) => {
      const padding = 3.5;
      const priority = String(task.priority || "normal").toLowerCase();
      const priorityStyle = priorityStyles[priority] || {
        bg: [235, 237, 241],
        text: [90, 95, 105],
      };
      const priorityLabel = priority.toUpperCase();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6);
      const priorityWidth = Math.max(
        13,
        doc.getTextWidth(priorityLabel) + 5
      );
      const titleWidth = cardWidth - padding * 2 - priorityWidth - 3;
      doc.setFontSize(8.5);
      const titleLines = getLimitedLines(
        task.title || "Untitled task",
        titleWidth,
        2
      );
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      const descriptionLines = task.description
        ? getLimitedLines(task.description, cardWidth - padding * 2, 3)
        : [];
      const tagRows = prepareTags(task.tags, cardWidth - padding * 2);
      const createdDate = task.createdAt ? formatCsvDate(task.createdAt) : "";

      const titleHeight = titleLines.length * 3.8;
      const descriptionHeight = descriptionLines.length * 3.2;
      const descriptionTagGap =
        descriptionLines.length > 0 && tagRows.length > 0 ? 3 : 0;
      const tagHeight = tagRows.length * 6;
      const separatorHeight =
        descriptionLines.length > 0 && (tagRows.length > 0 || createdDate)
          ? 3
          : 0;
      const dateHeight = createdDate ? 5 : 0;
      const cardHeight =
        7 +
        titleHeight +
        descriptionHeight +
        descriptionTagGap +
        separatorHeight +
        tagHeight +
        dateHeight;

      return {
        padding,
        priority,
        priorityLabel,
        priorityWidth,
        priorityStyle,
        titleLines,
        descriptionLines,
        tagRows,
        createdDate,
        titleHeight,
        descriptionHeight,
        descriptionTagGap,
        separatorHeight,
        tagHeight,
        dateHeight,
        cardHeight,
      };
    };

    const drawCard = (task, x, y, width, layout) => {
      const {
        padding,
        priorityLabel,
        priorityWidth,
        priorityStyle,
        titleLines,
        descriptionLines,
        tagRows,
        createdDate,
        titleHeight,
        descriptionHeight,
        separatorHeight,
      } = layout;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(225, 228, 234);
      doc.roundedRect(x, y, width, layout.cardHeight, 2, 2, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(35, 40, 50);
      doc.text(titleLines, x + padding, y + 6.5);

      const badgeX = x + width - priorityWidth - padding;
      doc.setFillColor(...priorityStyle.bg);
      doc.roundedRect(badgeX, y + 2.5, priorityWidth, 5.5, 1.8, 1.8, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6);
      doc.setTextColor(...priorityStyle.text);
      doc.text(priorityLabel, badgeX + priorityWidth / 2, y + 6.2, {
        align: "center",
      });

      let contentY = y + 6.5 + titleHeight;
      if (descriptionLines.length > 0) {
        contentY += 1;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(100, 105, 115);
        doc.text(descriptionLines, x + padding, contentY);
        contentY += descriptionHeight + 2;
      }

      if (tagRows.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        tagRows.forEach((row, rowIndex) => {
          let tagX = x + padding;
          const tagY = contentY + rowIndex * 6;
          row.forEach((tag, tagIndex) => {
            const color = tagColors[tagIndex % tagColors.length];
            doc.setFillColor(...color.bg);
            doc.roundedRect(tagX, tagY - 3.2, tag.width, 4.5, 1.3, 1.3, "F");
            doc.setTextColor(...color.text);
            doc.text(tag.label, tagX + tag.width / 2, tagY, {
              align: "center",
            });
            tagX += tag.width + 1.5;
          });
        });
        contentY += layout.tagHeight;
      }

      if (separatorHeight > 0) {
        contentY += 1.5;
        doc.setDrawColor(235, 237, 241);
        doc.line(x + padding, contentY, x + width - padding, contentY);
        contentY += 2;
      }

      if (createdDate) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(130, 135, 145);
        doc.text(`Created: ${createdDate}`, x + padding, contentY + 3);
      }
    };

    const taskIndexes = columns.map(() => 0);
    let pageNumber = 0;
    while (
      taskIndexes.some(
        (taskIndex, index) => taskIndex < groupedTasks[index].length
      ) ||
      pageNumber === 0
    ) {
      if (pageNumber > 0) {
        doc.addPage();
      }
      pageNumber += 1;
      drawHeader();
      drawColumns();

      columns.forEach((column, index) => {
        const columnX = margin + index * (columnWidth + columnGap);
        const cardWidth = columnWidth - 6;
        const cardX = columnX + 3;
        let cardY = boardTop + 19;
        const columnTasks = groupedTasks[index];
        let taskIndex = taskIndexes[index];

        if (columnTasks.length === 0) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.5);
          doc.setTextColor(150, 155, 165);
          doc.text("No tasks in this column", columnX + 4, boardTop + 27);
          return;
        }

        while (taskIndex < columnTasks.length) {
          const task = columnTasks[taskIndex];
          const layout = prepareCard(task, cardWidth);
          if (cardY + layout.cardHeight > bottomLimit) {
            break;
          }
          drawCard(task, cardX, cardY, cardWidth, layout);
          cardY += layout.cardHeight + 3.5;
          taskIndex += 1;
        }
        taskIndexes[index] = taskIndex;
      });
    }

    const totalPages = doc.internal.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(232, 234, 239);
      doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(140, 145, 155);
      doc.text("DevBoard | Project Board Export", margin, pageHeight - 8);
      doc.text(
        `Page ${page} of ${totalPages}`,
        pageWidth - margin,
        pageHeight - 8,
        { align: "right" }
      );
    }

    doc.save(`devboard-export-${formatCsvDate(Date.now())}.pdf`);
  };

  const enableSharing = async () => {
    if (!user?.token || user.token === "mock-token") {
      toast.info("Sign in to share your live board.");
      return;
    }
    setShareLoading(true);
    try {
      const { data } = await axios.post("/api/v1/share/enable", {}, webhookHeaders);
      const tokenVal = data?.token || String(data?.url || "").split("/").pop();
      const shareUrl = tokenVal
        ? `${window.location.origin}/share/board/${tokenVal}`
        : data?.url;
      if (!shareUrl) throw new Error("Share link unavailable");
      setShareRawToken(tokenVal || null);
      setShareIntakeEnabled(Boolean(data?.intakeEnabled));
      setShareToken(shareUrl);
      setShowShareModal(true);

      try {
        await navigator.clipboard?.writeText(shareUrl);
        toast.success("Board link copied — README badge & Bug Intake ready!");
      } catch {
        toast.info("Board sharing enabled.");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to enable board sharing");
    } finally {
      setShareLoading(false);
    }
  };

  const toggleIntake = async () => {
    if (!user?.token || user.token === "mock-token") return;
    setShareLoading(true);
    try {
      const { data } = await axios.post(
        "/api/v1/share/intake-toggle",
        { enabled: !shareIntakeEnabled },
        webhookHeaders
      );
      setShareIntakeEnabled(Boolean(data?.intakeEnabled));
      toast.success(
        data?.intakeEnabled
          ? "Public Bug Intake enabled — anyone with the link can drop bugs!"
          : "Public Bug Intake turned off"
      );
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update intake setting");
    } finally {
      setShareLoading(false);
    }
  };

  const disableSharing = async () => {
    if (!user?.token || user.token === "mock-token") return;
    setShareLoading(true);
    try {
      await axios.delete("/api/v1/share/disable", webhookHeaders);
      setShareToken(null);
      setShareRawToken(null);
      setShareIntakeEnabled(false);
      setShowShareModal(false);
      toast.info("Public board sharing turned off");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to disable board sharing");
    } finally {
      setShareLoading(false);
    }
  };

  const handleImportCSV = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Choose a csv file to import.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("CSV files must be smaller than 5 MB.");
      return;
    }
    setIsImporting(true);
    try {
      const text = (await file.text()).replace(/^\uFEFF/, "");
      const rows = parseCsvRows(text);
      const nonEmptyRows = rows.filter((cells) =>
        cells.some((cell) => cell.trim())
      );
      if (nonEmptyRows.length < 2) {
        throw new Error(
          "The CSV must include a header row and at least one task."
        );
      }
      const headers = nonEmptyRows[0].map((header) =>
        header.trim().toLowerCase()
      );
      const titleIndex = headers.indexOf("title");
      if (titleIndex === -1) {
        throw new Error(
          'The CSV needs a "Title" column. Export a DevBoard CSV for the supported format.'
        );
      }
      const statusIndex = headers.indexOf("status");
      const priorityIndex = headers.indexOf("priority");
      const tagsIndex = headers.indexOf("tags");
      const candidates = [];
      const invalidRows = [];

      nonEmptyRows.slice(1).forEach((cells, index) => {
        const rowNumber = index + 2;
        const title = (cells[titleIndex] || "").trim();
        const status =
          statusIndex === -1
            ? "backlog"
            : (cells[statusIndex] || "backlog").trim().toLowerCase() ||
              "backlog";
        const priority =
          priorityIndex === -1
            ? "medium"
            : (cells[priorityIndex] || "medium").trim().toLowerCase() ||
              "medium";

        if (!title) {
          invalidRows.push(`row ${rowNumber}: title is required`);
        } else if (!VALID_STATUSES.has(status)) {
          invalidRows.push(`row ${rowNumber}: invalid status "${status}"`);
        } else if (!VALID_PRIORITIES.has(priority)) {
          invalidRows.push(`row ${rowNumber}: invalid priority "${priority}"`);
        } else {
          candidates.push({
            rowNumber,
            task: {
              title,
              status,
              priority,
              tags:
                tagsIndex === -1
                  ? []
                  : (cells[tagsIndex] || "")
                      .split(";")
                      .map((tag) => tag.trim())
                      .filter(Boolean),
            },
          });
        }
      });

      if (!candidates.length) {
        throw new Error(
          invalidRows[0] || "No valid tasks were found in this CSV."
        );
      }

      let importedCount = 0;
      const failedRows = [];
      for (const { rowNumber, task } of candidates) {
        try {
          await addTask(task);
          importedCount += 1;
        } catch {
          failedRows.push(`row ${rowNumber}: could not be saved`);
        }
      }

      const skippedCount = invalidRows.length + failedRows.length;
      if (importedCount) {
        toast.success(
          `Imported ${importedCount} task${importedCount === 1 ? "" : "s"}.`
        );
      }
      if (skippedCount) {
        const firstIssue = invalidRows[0] || failedRows[0];
        toast.warn(
          `${skippedCount} row${skippedCount === 1 ? " was" : "s were"} skipped. ${firstIssue}`
        );
      }
    } catch (error) {
      toast.error(error.message || "Could not read this CSV file.");
    } finally {
      setIsImporting(false);
    }
  };

  const currentUserId = user?._id || user?.id;
  const assignedTasks = currentUserId
    ? tasks.filter((t) => (t.assignee?._id || t.assignee?.id) === currentUserId)
    : [];
  const myTasks = assignedTasks.length > 0 ? assignedTasks : tasks;
  const completionRate =
    myTasks.length > 0
      ? Math.round(
          (myTasks.filter((t) => t.status === "done").length /
            myTasks.length) *
            100
        )
      : 0;
  const daysRemaining = activeSprint
    ? Math.max(
        0,
        Math.ceil(
          (new Date(activeSprint.endDate).getTime() - Date.now()) / 86400000
        )
      )
    : 0;

  if (loading) {
    return (
      <div className="flex gap-4 p-6 min-h-screen bg-[#f8f9fc]">
        {[1, 2, 3, 4].map((col) => (
          <div key={col} className="flex flex-col w-72 gap-3">
            <div className="h-10 bg-zinc-200 rounded-xl animate-pulse" />
            {[1, 2, 3].map((card) => (
              <div
                key={card}
                className="animate-pulse bg-white border border-zinc-200 rounded-xl h-28 w-full"
              />
            ))}
          </div>
        ))}
      </div>
    );
  }

  const paletteActions = [
    {
      id: "new-task",
      label: "Create new task",
      hint: "N",
      run: () => setIsCreatingFirstTask(true),
    },
    {
      id: "search",
      label: "Search tasks",
      hint: "/",
      run: () => document.getElementById("board-search-input")?.focus(),
    },
    {
      id: "focus",
      label: focusMode ? "Exit focus mode" : "Enter focus mode",
      run: () => setFocusMode((v) => !v),
    },
    {
      id: "burndown",
      label: showBurndown ? "Hide burndown chart" : "Show burndown chart",
      run: () => setShowBurndown((v) => !v),
    },
    {
      id: "fullscreen",
      label: isFullscreen ? "Exit fullscreen" : "Enter fullscreen",
      run: handleFullscreen,
    },
    {
      id: "import-csv",
      label: "Import CSV",
      run: () => csvInputRef.current?.click(),
    },
    { id: "export-csv", label: "Export CSV", run: handleExportCSV },
    { id: "export-pdf", label: "Export PDF", run: handleExportPDF },
    { id: "retro", label: "Copy sprint retro", run: generateRetro },
    {
      id: "clear-done",
      label: "Archive completed tasks",
      run: handleClearDone,
    },
    {
      id: "github-sync",
      label: "Import GitHub issues",
      run: () => setShowGithubImport(true),
    },
    {
      id: "profile",
      label: "Open profile & settings",
      run: openProfileModal,
    },
    { id: "webhook", label: "Webhook settings", run: openWebhookSettings },
    {
      id: "shortcuts",
      label: "Keyboard shortcuts",
      hint: "?",
      run: () => setShowHelp(true),
    },
    {
      id: "auto-theme",
      label: autoThemeEnabled ? "Turn off auto theme" : "Turn on auto theme",
      run: handleToggleAutoTheme,
    },
    ...Object.keys(THEMES).map((name) => ({
      id: `theme-${name}`,
      label: `Theme: ${name}`,
      run: () => handleSelectManualTheme(name),
    })),
    { id: "logout", label: "Sign out", run: handleLogout },
  ];

  return (
    <div className="flex flex-col min-h-screen md:h-screen bg-[#f8f9fc] text-zinc-900 font-sans overflow-x-hidden md:overflow-hidden">
      {/* Top Navbar: Clean Light Theme (Wraps cleanly without horizontal clipping) */}
      <header className="flex flex-wrap items-center justify-between px-3 sm:px-4 py-2 sm:py-2.5 bg-white border-b border-zinc-200/90 gap-2 sm:gap-2.5 shrink-0 z-20">
        {/* Left: Brand & Stats */}
        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-base tracking-tight text-black uppercase font-sans">
              DEVBOARD
            </span>
            <span className="w-1.5 h-3 bg-black inline-block" />
            <span className="text-[10px] font-mono-code text-zinc-600 bg-zinc-100 border border-zinc-200 px-1.5 py-0.2 rounded">
              v1.2
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowTelemetryBar((v) => !v)}
            title="Toggle developer workspaces & system telemetry"
            className={`flex items-center gap-1.5 text-xs font-mono-code px-2.5 py-1 rounded-full border transition ${
              showTelemetryBar
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-zinc-100 text-zinc-700 border-zinc-200 hover:bg-zinc-200 hover:text-black"
            }`}
          >
            <LayersIcon className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Workspaces</span>
          </button>

          {/* Multi-Project Team Switcher */}
          <div className="inline-flex items-center gap-1 bg-zinc-100 border border-zinc-200 rounded-lg px-1.5 py-0.5 text-xs font-mono-code">
            <select
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
              aria-label="Switch project workspace"
              title="Switch between All Boards, Personal, and Shared Team Projects"
              className="bg-transparent text-zinc-800 text-[11px] font-medium focus:outline-none cursor-pointer max-w-[125px] truncate"
            >
              <option value="all">All Boards</option>
              <option value="personal">Personal</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowProjectModal(true)}
              title="Create shared team project workspace"
              className="px-1 text-zinc-600 hover:text-black font-bold"
            >
              +
            </button>
            {(() => {
              const activeProj = projects.find(
                (p) => String(p._id) === String(activeProjectId)
              );
              if (!activeProj?.inviteCode) return null;
              return (
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}/join/${activeProj.inviteCode}`;
                    await copyText(url);
                    toast.success(`Copied invite link for "${activeProj.name}"`);
                  }}
                  title="Copy team invite link"
                  className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px]"
                >
                  Invite
                </button>
              );
            })()}
          </div>
          <div className="h-4 w-[1px] bg-zinc-200" />
          {/* XP & Level Widget */}
          <XPWidget {...gamification} />
          <span
            className={`inline-block text-xs font-mono-code transition-all duration-300 ${
              countAnim ? "scale-125 text-purple-600 font-bold" : "text-zinc-600"
            }`}
          >
            {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
          </span>
          {lastVisit && (
            <span
              title={`You last opened this board on ${new Date(
                lastVisit
              ).toLocaleString()}`}
              className="text-xs font-mono-code text-zinc-400 no-print hidden 2xl:inline"
            >
              last visit ({timeAgo(lastVisit)})
            </span>
          )}
          {streak > 0 && (
            <span className="text-xs font-mono-code text-orange-600 font-medium">
              {streak} day streak
            </span>
          )}
          {debt.count > 0 && (
            <span
              title={`Tech Debt Level: ${debt.level} (${debt.count} active)`}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono-code border ${
                debt.level === "critical"
                  ? "bg-red-50 text-red-600 border-red-200"
                  : debt.level === "concerning"
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-blue-50 text-blue-600 border-blue-200"
              }`}
            >
              debt: {debt.score}
            </span>
          )}
          {activeTag && (
            <button
              onClick={() => setActiveTag(null)}
              className="text-[11px] font-mono-code bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md flex items-center gap-1.5 hover:bg-blue-100 transition"
            >
              <span>#{activeTag}</span>
              <XIcon className="w-3 h-3 text-blue-600" />
            </button>
          )}
        </div>

        {/* Center: Search & Filter */}
        <div className="flex-1 min-w-[140px] sm:min-w-[200px] max-w-sm mx-auto w-full no-print">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
              <SearchIcon className="w-3.5 h-3.5" />
            </div>
            <input
              id="board-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSearch(searchQuery);
                if (e.key === "Escape") {
                  setSearchFocused(false);
                  e.currentTarget.blur();
                }
              }}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => {
                setSearchFocused(false);
                handleSearch(searchQuery);
              }}
              placeholder="Search tasks, code, or tags..."
              aria-label="Search tasks, code, or tags"
              className="w-full bg-zinc-50 border border-zinc-200 rounded-lg pl-9 pr-8 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 transition font-mono-code"
            />
            {searchQuery && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition text-xs"
                aria-label="Clear search"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            )}
            {!searchQuery && (
              <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
                <kbd className="text-[10px] font-mono-code text-zinc-500 bg-white border border-zinc-200 px-1 rounded">
                  /
                </kbd>
              </div>
            )}
            {searchFocused && searchHistory.length > 0 && !searchQuery && (
              <div
                role="region"
                aria-label="Recent searches"
                className="absolute left-0 right-0 top-full mt-1.5 p-2 bg-white border border-zinc-200 rounded-xl shadow-lg z-30 flex flex-wrap gap-1.5"
              >
                <span className="text-[10px] font-mono-code text-zinc-400 w-full">
                  Recent searches
                </span>

                {searchHistory.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSearchQuery(term);
                    }}
                    className="text-[11px] font-mono-code px-2 py-0.5 rounded-md bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition"
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Team Activity Ticker */}
        <div
          className="hidden 2xl:flex items-center gap-2 min-w-0 max-w-xs px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 no-print"
          aria-live="polite"
          aria-label="Recent team activity"
        >
          <ActivityIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="text-[10px] uppercase tracking-wider text-emerald-600 shrink-0 font-mono-code font-semibold">
            Live
          </span>
          <div className="min-w-0 overflow-hidden">
            {recentActivity && recentActivity.length > 0 ? (
              <p
                key={recentActivity[0].id}
                className="ticker-item text-xs text-zinc-700 truncate font-mono-code"
                title={`${recentActivity[0].userName} ${recentActivity[0].action} ${recentActivity[0].taskTitle}`}
              >
                <span className="text-zinc-900 font-medium">
                  {recentActivity[0].userName}
                </span>{" "}
                {recentActivity[0].action}{" "}
                <span className="text-blue-600 font-medium">
                  {recentActivity[0].taskTitle}
                </span>
              </p>
            ) : (
              <p className="text-xs text-zinc-400 truncate font-mono-code">
                Waiting for team activity...
              </p>
            )}
          </div>
        </div>

        {/* Right: Actions, GitHub, User Profile */}
        <div className="flex items-center flex-wrap gap-1.5 no-print">
          {/* Import GitHub Issues */}
          <button
            type="button"
            onClick={() => setShowGithubImport(true)}
            title="Import open GitHub issues as tasks"
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200 px-2.5 py-1.5 rounded-full border border-zinc-200 transition"
          >
            <GithubIcon className="w-3.5 h-3.5 text-zinc-700" />
            <span className="hidden sm:inline">Import Issues</span>
          </button>

          {/* GitHub Stars */}
          <a
            href="https://github.com/anoopcodehack/DevBoard"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center gap-1.5 text-xs font-mono-code text-zinc-800 bg-zinc-100 hover:bg-zinc-200 px-2.5 py-1.5 rounded-full border border-zinc-200 transition"
            title="Star DevBoard on GitHub"
          >
            <StarIcon className="w-3 h-3 text-amber-500" />
            {!starsLoading && stars !== null && (
              <span className="font-semibold">{formatStars(stars)}</span>
            )}
            <span>Star</span>
          </a>

          {/* Analytics */}
          <Link
            to="/analytics"
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200 px-3 py-1.5 rounded-full border border-zinc-200 transition"
          >
            Analytics
          </Link>

          {/* Quick New Task Button */}
          <button
            type="button"
            onClick={() => setIsCreatingFirstTask(true)}
            title="Create new task (N)"
            className="btn-tactile flex items-center gap-1.5 text-xs font-medium text-white bg-black hover:bg-zinc-800 px-3.5 py-1.5 rounded-full shadow-sm hover:shadow-md font-mono-code"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>New Task</span>
          </button>

          {/* Voice Task Button */}
          <button
            type="button"
            onClick={handleVoice}
            aria-label={
              listening ? "Stop voice task recording" : "Create task with voice"
            }
            aria-pressed={listening}
            className={`p-1.5 rounded-lg border text-xs transition ${
              listening
                ? "border-red-500 text-red-500 bg-red-50 animate-pulse"
                : "border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100"
            }`}
            title={
              listening
                ? "Stop voice recording"
                : "Create task with voice (Space)"
            }
          >
            <MicIcon className="w-3.5 h-3.5" />
          </button>

          {/* Focus Mode */}
          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            title={focusMode ? "Disable focus mode" : "Focus mode (hide completed)"}
            className={`p-1.5 rounded-lg border text-xs transition ${
              focusMode
                ? "bg-blue-50 border-blue-500 text-blue-600"
                : "border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100"
            }`}
          >
            <TargetIcon className="w-3.5 h-3.5" />
          </button>

          {/* Board zoom */}
          <div
            role="group"
            aria-label="Board zoom"
            className="hidden md:flex items-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 font-mono-code text-[10px]"
          >
            <button
              type="button"
              onClick={() => changeZoom(zoom - ZOOM_STEP)}
              disabled={zoom <= ZOOM_MIN}
              title="Zoom out"
              aria-label="Zoom out"
              className="px-2 py-1 hover:text-black hover:bg-zinc-200 rounded-l-lg transition disabled:opacity-40"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => changeZoom(1)}
              title="Reset zoom"
              aria-label={`Zoom ${Math.round(
                zoom * 100
              )}%, reset to 100%`}
              className="px-1.5 py-1 min-w-[3.25rem] hover:text-black hover:bg-zinc-200 transition"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => changeZoom(zoom + ZOOM_STEP)}
              disabled={zoom >= ZOOM_MAX}
              title="Zoom in"
              aria-label="Zoom in"
              className="px-2 py-1 hover:text-black hover:bg-zinc-200 rounded-r-lg transition disabled:opacity-40"
            >
              +
            </button>
          </div>

          {/* CSV import and export */}
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCSV}
            className="hidden"
            aria-label="Choose a CSV file to import tasks"
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            disabled={isImporting}
            title="Import tasks from CSV"
            aria-label="Import tasks from CSV"
            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100 transition disabled:opacity-50"
          >
            <UploadIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            title="Export tasks as CSV"
            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100 transition"
          >
            <DownloadIcon className="w-3.5 h-3.5" />
          </button>

          {/* Sprint retrospective generator */}
          <button
            type="button"
            onClick={generateRetro}
            title="Copy a sprint retrospective to the clipboard"
            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs text-zinc-600 hover:text-black hover:bg-zinc-100 transition font-mono-code"
          >
            {retroCopied ? "Copied!" : "Retro"}
          </button>

          {/* Auto-generate Standup generator */}
          <button
            type="button"
            onClick={generateStandup}
            title="Copy daily standup report to the clipboard"
            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs text-zinc-600 hover:text-black hover:bg-zinc-100 transition flex items-center gap-1.5 font-mono-code"
          >
            {standupCopied ? (
              <>
                <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <MessageSquareIcon className="w-3.5 h-3.5" />
                <span>Standup</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={sendStandupWebhook}
            disabled={standupSending}
            title="Post Daily Standup directly to Discord / Slack / Webhook"
            className="px-2 py-1.5 rounded-lg border border-zinc-200 text-xs text-zinc-600 hover:text-black hover:bg-zinc-100 transition flex items-center gap-1 font-mono-code disabled:opacity-50"
          >
            <ExternalLinkIcon className="w-3 h-3" />
            <span>{standupSending ? "Sending..." : "Post"}</span>
          </button>

          {/* Export board as PDF */}
          <button
            type="button"
            onClick={handleExportPDF}
            title="Export board as PDF"
            aria-label="Export board as PDF"
            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100 transition"
          >
            <PrinterIcon className="w-3.5 h-3.5" />
          </button>

          {/* Clear Done */}
          <button
            type="button"
            onClick={handleClearDone}
            title="Archive completed tasks"
            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-rose-600 hover:bg-zinc-100 transition"
          >
            <TrashIcon className="w-3.5 h-3.5" />
          </button>

          {/* Shortcuts Help */}
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            title="Keyboard shortcuts (?)"
            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100 transition"
          >
            <KeyboardIcon className="w-3.5 h-3.5" />
          </button>

          {/* Burndown Chart Toggle */}
          <button
            type="button"
            onClick={() => setShowBurndown((prev) => !prev)}
            title="Toggle sprint burndown chart"
            aria-label="Toggle sprint burndown chart"
            className={`p-1.5 rounded-lg border transition ${
              showBurndown
                ? "border-purple-300 bg-purple-50 text-purple-600"
                : "border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100"
            }`}
          >
            <ActivityIcon className="w-3.5 h-3.5" />
          </button>

          {/* Outgoing Webhook Settings */}
          <button
            type="button"
            onClick={openWebhookSettings}
            title="Outgoing webhook settings (Zapier / n8n)"
            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100 transition"
          >
            <ExternalLinkIcon className="w-3.5 h-3.5" />
          </button>

          {/* Theme Palette Dots */}
          <div className="hidden lg:flex items-center gap-1 pl-1 border-l border-zinc-200">
            {Object.entries(THEMES).map(([name, t]) => (
              <button
                key={name}
                type="button"
                onClick={() => handleSelectManualTheme(name)}
                style={{ backgroundColor: t.accent }}
                title={`${t.name} theme`}
                className={`w-3 h-3 rounded-full transition-transform ${
                  !autoThemeEnabled && theme === name
                    ? "ring-2 ring-zinc-800 scale-110"
                    : "opacity-60 hover:opacity-100"
                }`}
              />
            ))}
          </div>

          <div className="h-4 w-[1px] bg-zinc-200 hidden md:block" />

          {/* User Avatar (Profile Modal) & Logout */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openProfileModal}
              title={`Profile: ${user?.name || "User"} (${completionRate}% completed)`}
              aria-label="Open profile"
              className="btn-tactile w-7 h-7 rounded-full bg-black text-white flex items-center justify-center text-xs font-bold font-mono-code shadow-xs hover:ring-2 hover:ring-blue-500/40"
            >
              {user?.name?.[0]?.toUpperCase() || "U"}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="btn-tactile p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-black hover:bg-zinc-100"
            >
              <LogoutIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Co-Focus Room */}
          <button
            type="button"
            onClick={() => navigate(`/focus/${Math.random().toString(36).slice(2, 8)}`)}
            title="Start a Live Co-Focus Room (Synced Pomodoro with teammates)"
            className="btn-tactile px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-xs font-mono-code text-indigo-700 transition inline-flex items-center gap-1 whitespace-nowrap"
          >
            <UsersIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Co-Focus</span>
          </button>

          {/* View-only Shareable Board Link, README Badge & Bug Intake */}
          {shareToken ? (
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              title="Manage shared board, GitHub README Badge & Public Bug Intake"
              className="btn-tactile px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-mono-code transition inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Shared &amp; Badge</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={enableSharing}
              disabled={shareLoading}
              title="Share board, get GitHub README SVG Badge, or enable Public Bug Intake"
              className="btn-tactile px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-mono-code text-zinc-700 hover:text-black hover:bg-zinc-100 transition disabled:opacity-50 whitespace-nowrap"
            >
              {shareLoading ? "Sharing..." : "Share / Badge"}
            </button>
          )}

        </div>
      </header>

      {/* Developer Workspaces & Infrastructure Telemetry Showcase (Light Pearl Style) */}
      {showTelemetryBar && (
        <div className="w-full bg-white border-b border-zinc-200 px-4 py-2.5 select-none no-print z-10 animate-fadeIn">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Workspaces Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono-code text-zinc-500 uppercase tracking-wider font-semibold">
                Workspaces:
              </span>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 font-medium">
                <VSCodeIcon className="w-3.5 h-3.5 text-blue-600" />
                <span>VS Code Desktop</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 font-medium">
                <ClaudeIcon className="w-3.5 h-3.5 text-amber-600" />
                <span>Claude Code</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 font-medium">
                <GoIcon className="w-3.5 h-3.5 text-cyan-600" />
                <span>GoLand</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 font-medium">
                <VSCodeIcon className="w-3.5 h-3.5 text-sky-600" />
                <span>VS Code Web</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 font-medium">
                <ZedIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span>Zed</span>
              </div>
            </div>

            {/* Live Infrastructure Resource Telemetry */}
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono-code text-zinc-600">
              <span className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded">
                CPU: <span className="text-zinc-900 font-medium">0.201 cores</span>
              </span>
              <span className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded">
                RAM: <span className="text-emerald-600 font-medium">0.903/32 GiB (3%)</span>
              </span>
              <span className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded">
                Host: <span className="text-emerald-600 font-medium">6.87/64 (11%)</span>
              </span>
              <span className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded">
                Swap: <span className="text-zinc-900 font-medium">4.6/8.0 GiB</span>
              </span>
              <span className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded">
                Load: <span className="text-zinc-900 font-medium">0.08</span>
              </span>
              <span className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded">
                Disk: <span className="text-zinc-900 font-medium">2597/3050 GiB</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {activeSprint && (
        <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border-b border-blue-200 text-xs font-mono-code">
          <TargetIcon className="w-3.5 h-3.5 text-blue-600" />
          <span className="font-medium text-blue-900">{activeSprint.name}</span>
          <span className="text-zinc-400">•</span>
          <span className="text-zinc-600">
            {daysRemaining} {daysRemaining === 1 ? "day" : "days"} remaining
          </span>
          <button
            type="button"
            onClick={() => setShowBurndown((prev) => !prev)}
            className="ml-auto text-[11px] text-blue-700 hover:text-blue-900 underline"
          >
            {showBurndown ? "Hide burndown" : "View burndown"}
          </button>
        </div>
      )}

      {showBurndown && (
        <div className="no-print px-4 py-3 bg-white border-b border-zinc-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 uppercase tracking-wider font-mono-code">
                Sprint Burndown
              </span>
              <span className="text-[11px] text-zinc-600">
                ({tasks.filter((t) => t.status === "done").length} /{" "}
                {tasks.length} done)
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-600">
              <span className="font-mono-code text-zinc-500">
                {tasks.filter((t) => t.status !== "done").length} remaining
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dashed border-zinc-500 inline-block" />
                Ideal
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-purple-600 inline-block" />
                Actual
              </span>
              <button
                type="button"
                onClick={() => setShowBurndown(false)}
                aria-label="Close sprint burndown"
                className="p-0.5 rounded text-zinc-400 hover:text-zinc-900"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <svg
            width="300"
            height="100"
            className="border border-zinc-200 rounded-lg p-2 bg-zinc-50"
            role="img"
            aria-label="Sprint burndown chart"
          >
            <polyline
              points={burndownData.idealPoints}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <polyline
              points={burndownData.actualPoints}
              fill="none"
              stroke="#7c3aed"
              strokeWidth="2"
            />
          </svg>
        </div>
      )}

      {/* Heatmap Section */}
      <div className="no-print">
        <Heatmap />
      </div>

      {/* Pomodoro Timer Bar */}
      <div className="no-print">
        <PomodoroTimer
          activeTaskTitle={selectedTask?.title}
          onSessionComplete={handleSessionComplete}
        />
      </div>

      {/* Resume Where You Left Off Banner */}
      {latestPausedTask && (
        <div className="no-print px-4 py-2 bg-gradient-to-r from-indigo-50 via-blue-50 to-purple-50 border-b border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-mono-code font-semibold uppercase tracking-wider shrink-0">
              Resume Flow
            </span>
            <span className="font-semibold text-zinc-900 truncate max-w-[240px]">
              {latestPausedTask.title}
            </span>
            {latestPausedTask.contextSnapshot?.branch && (
              <span className="px-1.5 py-0.5 rounded bg-white border border-indigo-200 text-[10px] font-mono-code text-indigo-700">
                {latestPausedTask.contextSnapshot.branch}
              </span>
            )}
            {latestPausedTask.contextSnapshot?.nextStep && (
              <span className="text-[11px] font-mono-code text-zinc-600 truncate max-w-[320px]">
                Next: {latestPausedTask.contextSnapshot.nextStep}
              </span>
            )}
            <span className="text-[10px] font-mono-code text-zinc-500">
              ({timeAgo(latestPausedTask.contextSnapshot.pausedAt)})
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFlowTask(latestPausedTask)}
              className="btn-tactile px-2.5 py-1 rounded-md bg-black hover:bg-zinc-800 text-white text-[11px] font-mono-code"
            >
              Resume →
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await copyText(buildAiPrompt(latestPausedTask));
                if (ok) toast.success("Copied AI Resume Prompt for Cursor / Claude");
              }}
              className="btn-tactile px-2.5 py-1 rounded-md bg-white hover:bg-zinc-50 border border-indigo-200 text-indigo-700 text-[11px] font-mono-code inline-flex items-center gap-1"
            >
              <SparklesIcon className="w-3 h-3" />
              <span>Copy AI Resume</span>
            </button>
            <button
              type="button"
              onClick={() => updateTask(latestPausedTask._id, { contextSnapshot: null })}
              title="Clear saved context banner"
              aria-label="Dismiss resume banner"
              className="p-1 rounded text-zinc-500 hover:text-zinc-900"
            >
              <XIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Zero-Form Quick Capture Bar (Paste Error / GitHub URL / TODO / Note) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleQuickCapture(quickInput);
        }}
        className="no-print px-4 py-2 bg-white border-b border-zinc-200 flex items-center gap-2"
      >
        <SparklesIcon className="w-3.5 h-3.5 text-purple-600 shrink-0" />
        <input
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData?.getData("text");
            if (pasted && (pasted.includes("\n") || /github\.com\/.+\/(issues|pull)\/\d+|Error:|Exception/i.test(pasted))) {
              e.preventDefault();
              handleQuickCapture(pasted);
            }
          }}
          placeholder="Quick Capture: paste an error log, GitHub issue URL, // TODO, or press Ctrl+V anywhere on the board..."
          className="flex-1 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-1.5 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-zinc-900 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!quickInput.trim() || quickCapturing}
          className="btn-tactile px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-black text-white text-[11px] font-mono-code disabled:opacity-40 shrink-0"
        >
          {quickCapturing ? "Saving..." : "Capture"}
        </button>
      </form>

      {/* Main Kanban Workspace */}
      <main className="flex-1 overflow-y-auto md:overflow-hidden relative">
        <BoardZoomContext.Provider value={boardZoom}>
          <KanbanBoard
            tasks={tasks}
            onSelectTask={setSelectedTask}
            onStartFlow={setFlowTask}
            focusMode={focusMode}
            onTaskCompleted={handleTaskCompleted}
          />
        </BoardZoomContext.Provider>
      </main>

      {/* Edit Modal */}
      {selectedTask && (
        <TaskModal
          mode="edit"
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          onStartFlow={(targetTask) => {
            setSelectedTask(null);
            setFlowTask(targetTask);
          }}
          onSave={async (data) => {
            if (data?.status === "done" && selectedTask?.status !== "done") {
              handleTaskCompleted({ ...selectedTask, ...data });
            }
            await updateTask(selectedTask._id, data);
            setSelectedTask(null);
          }}
          updateTask={updateTask}
        />
      )}

      {/* Flow Mode Modal */}
      {flowTask && (
        <FlowModeModal
          task={tasks.find((t) => t._id === flowTask._id) || flowTask}
          onClose={() => setFlowTask(null)}
          updateTask={updateTask}
          onTaskCompleted={handleTaskCompleted}
        />
      )}

      {/* Create Modal */}
      {isCreatingFirstTask && (
        <TaskModal
          mode="create"
          defaultStatus="backlog"
          onClose={() => setIsCreatingFirstTask(false)}
          onSave={async (data) => {
            await addTask(data);
            setIsCreatingFirstTask(false);
          }}
        />
      )}

      {/* Scroll to Top */}
      {showTop && (
        <button
          onClick={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            const scrollContainers = document.querySelectorAll(
              ".overflow-y-auto, .overflow-y-scroll, board"
            );
            scrollContainers.forEach((container) => {
              container.scrollTo({ top: 0, behavior: "smooth" });
            });
          }}
          className="no-print fixed bottom-6 right-6 bg-blue-600 hover:bg-blue-500 text-white rounded-lg p-2.5 shadow-xl transition z-50 border border-blue-400/30 shadow-blue-500/20"
          aria-label="Scroll to top"
        >
          <ChevronUpIcon className="w-4 h-4" />
        </button>
      )}

      {/* GitHub Issue Import Modal */}
      {showGithubImport && (
        <div
          className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGithubImport(false);
          }}
        >
          <div className="modal-panel bg-white border border-zinc-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 bg-zinc-50">
              <div className="flex items-center gap-2">
                <GithubIcon className="w-4 h-4 text-zinc-800" />
                <h3 className="font-semibold text-zinc-900 text-xs uppercase tracking-wider font-mono-code">
                  Import GitHub Issues
                </h3>
              </div>
              <button
                onClick={() => setShowGithubImport(false)}
                className="text-zinc-500 hover:text-zinc-900"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <form onSubmit={handleFetchGithubIssues} className="flex gap-2">
                <input
                  autoFocus
                  type="text"
                  value={githubRepo}
                  onChange={(e) => {
                    setGithubRepo(e.target.value);
                    if (githubError) setGithubError("");
                  }}
                  placeholder="owner/repo (e.g. facebook/react)"
                  className="flex-1 bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={githubLoading}
                  className="px-3.5 py-2 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-mono-code font-medium transition disabled:opacity-50"
                >
                  {githubLoading ? "Loading..." : "Fetch"}
                </button>
              </form>

              {githubError && (
                <p className="text-xs text-rose-600 font-mono-code">{githubError}</p>
              )}

              <div className="max-h-72 overflow-y-auto space-y-2">
                {githubIssues.length === 0 && !githubLoading && !githubError && (
                  <div className="text-center py-6 font-mono-code">
                    <p className="text-xs text-zinc-500">
                      Enter a public GitHub repo and click Fetch to import open issues.
                    </p>
                    <button
                      type="button"
                      onClick={() => setGithubRepo("anoopcodehack/DevBoard")}
                      className="mt-2 text-[11px] font-mono-code text-blue-600 hover:underline"
                    >
                      Try anoopcodehack/DevBoard
                    </button>
                  </div>
                )}
                {githubIssues.map((issue) => (
                  <div
                    key={issue.number}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-zinc-200 bg-zinc-50/70"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-900 truncate">
                        #{issue.number} {issue.title}
                      </p>
                      {issue.labels?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {issue.labels.slice(0, 3).map((label) => (
                            <span
                              key={label}
                              className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-zinc-200/80 text-zinc-700"
                            >
                              {label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleImportGithubIssue(issue)}
                      disabled={importingIssueId === issue.number}
                      className="shrink-0 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-mono-code transition disabled:opacity-50"
                    >
                      {importingIssueId === issue.number ? "Adding..." : "Import"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Outgoing Webhook Settings Modal */}
      {showWebhookSettings && (
        <div
          className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowWebhookSettings(false);
          }}
        >
          <div className="modal-panel bg-white border border-zinc-200 rounded-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 rounded-t-xl">
              <div className="flex items-center gap-2">
                <ExternalLinkIcon className="w-4 h-4 text-blue-600" />
                <h3 className="font-semibold text-zinc-900 text-xs uppercase tracking-wider font-mono-code">
                  Outgoing Webhook
                </h3>
              </div>
              <button
                onClick={() => setShowWebhookSettings(false)}
                className="text-zinc-500 hover:text-zinc-900"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3">
              <label
                htmlFor="webhook-url"
                className="text-xs text-zinc-700 font-mono-code font-medium"
              >
                Webhook URL
              </label>
              <input
                id="webhook-url"
                type="url"
                autoFocus
                placeholder="Webhook URL (optional)"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:outline-none focus:border-blue-600 font-mono-code"
              />
              <p className="text-[10px] text-zinc-500 leading-relaxed font-mono-code">
                DevBoard POSTS{" "}
                <span className="text-zinc-700 font-medium">
                  {"{ event, task, timestamp }"}
                </span>{" "}
                to this URL when one of your tasks is updated. Use Zapier, n8n or
                your own endpoint. Leave empty to turn it off.
              </p>
              <div className="flex items-center justify-end gap-2">
                {webhookUrl && (
                  <button
                    type="button"
                    onClick={() => setWebhookUrl("")}
                    disabled={webhookSaving}
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-900 px-3 py-1.5 rounded-lg hover:bg-zinc-100 transition font-mono-code disabled:opacity-50"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveWebhook}
                  disabled={webhookSaving}
                  className="text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 px-3 py-1.5 rounded-lg shadow-sm shadow-blue-500/20 transition font-mono-code disabled:opacity-50"
                >
                  {webhookSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={showPalette}
        onClose={() => setShowPalette(false)}
        actions={paletteActions}
        tasks={tasks}
        onSelectTask={handleSelectTask}
      />

      {/* Keyboard Shortcuts Modal */}
      {showHelp && (
        <div
          className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowHelp(false);
          }}
        >
          <div className="modal-panel bg-white border border-zinc-200 rounded-xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 bg-zinc-50">
              <div className="flex items-center gap-2">
                <KeyboardIcon className="w-4 h-4 text-blue-600" />
                <h3 className="font-semibold text-zinc-900 text-xs uppercase tracking-wider font-mono-code">
                  Keyboard Shortcuts
                </h3>
              </div>
              <button
                onClick={() => setShowHelp(false)}
                className="text-zinc-500 hover:text-zinc-900"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs font-mono-code">
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Command palette</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  Ctrl K
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Create new task</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  N
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Create task with voice</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  Space
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Search tasks</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  /
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Move focus between cards</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  ↑ ↓ ← →
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Open focused task</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  Enter
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Set priority (in modal)</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  1 / 2 / 3
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Close modal</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  ESC
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Toggle shortcuts help</span>
                <kbd className="bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded text-zinc-800">
                  ?
                </kbd>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Developer Profile Modal */}
      {showProfileModal && (
        <div
          className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowProfileModal(false);
          }}
        >
          <div className="modal-panel bg-white border border-zinc-200 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 bg-zinc-50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-black text-white flex items-center justify-center text-sm font-bold font-mono-code">
                  {(profileForm.name || user?.name || "U")[0].toUpperCase()}
                </div>
                <div>
                  <h3 className="font-semibold text-zinc-900 text-sm">
                    {profileForm.name || user?.name || "Developer Profile"}
                  </h3>
                  <p className="text-[11px] font-mono-code text-zinc-500">
                    {profileForm.email || user?.email || ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="text-zinc-500 hover:text-zinc-900 p-1 rounded-md"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 px-5 pt-4">
              <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                <span className="text-[10px] font-mono-code text-zinc-500 uppercase">Level</span>
                <p className="text-sm font-bold text-purple-600 font-mono-code">
                  Lv.{gamification.level}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                <span className="text-[10px] font-mono-code text-zinc-500 uppercase">XP</span>
                <p className="text-sm font-bold text-zinc-900 font-mono-code">
                  {gamification.currentXp}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-center">
                <span className="text-[10px] font-mono-code text-zinc-500 uppercase">Done Rate</span>
                <p className="text-sm font-bold text-emerald-600 font-mono-code">
                  {completionRate}%
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="p-5 space-y-3.5">
              {profileLoading && (
                <p className="text-[11px] font-mono-code text-zinc-500">
                  Syncing profile from server...
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, name: e.target.value })
                  }
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  GitHub Username
                </label>
                <input
                  type="text"
                  placeholder="e.g. anoopcodehack"
                  value={profileForm.githubUsername}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      githubUsername: e.target.value,
                    })
                  }
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Outgoing Webhook URL
                </label>
                <input
                  type="url"
                  placeholder="https://hooks.example.com/..."
                  value={profileForm.webhookUrl}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      webhookUrl: e.target.value,
                    })
                  }
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              {(profileForm.createdAt || profileForm.lastActive) && (
                <div className="flex items-center justify-between text-[10px] font-mono-code text-zinc-500 pt-1">
                  {profileForm.createdAt && (
                    <span>
                      Joined {new Date(profileForm.createdAt).toLocaleDateString()}
                    </span>
                  )}
                  {profileForm.lastActive && (
                    <span>Active {timeAgo(profileForm.lastActive)}</span>
                  )}
                </div>
              )}

              {/* Personal CLI & Automation API Token */}
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <CodeIcon className="w-3.5 h-3.5 text-zinc-700" />
                    <span className="text-xs font-medium text-zinc-800">
                      CLI &amp; API Token
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateCliToken}
                    disabled={cliTokenLoading}
                    className="btn-tactile px-2.5 py-1 rounded-md bg-white border border-zinc-300 hover:border-zinc-400 text-[11px] font-mono-code text-zinc-800 disabled:opacity-50"
                  >
                    {cliTokenLoading
                      ? "Generating..."
                      : cliTokenPrefix
                        ? "Rotate Token"
                        : "Generate Token"}
                  </button>
                </div>

                {cliToken ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 bg-zinc-900 text-emerald-300 px-2.5 py-1.5 rounded-lg text-[11px] font-mono-code">
                      <span className="truncate select-all" data-testid="cli-token-value">
                        {cliToken}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(cliToken);
                          setCliTokenCopied(true);
                          setTimeout(() => setCliTokenCopied(false), 1800);
                        }}
                        className="shrink-0 text-zinc-300 hover:text-white flex items-center gap-1"
                        title="Copy token"
                      >
                        {cliTokenCopied ? (
                          <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <CopyIcon className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="text-[10px] font-mono-code text-zinc-500">
                      CLI setup: <code>node cli/index.js init --token={cliToken}</code>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const apiOrigin =
                          import.meta.env.VITE_API_URL?.trim()?.replace(/\/+$/, "") ||
                          window.location.origin;
                        const mcpConfig = JSON.stringify(
                          {
                            mcpServers: {
                              devboard: {
                                command: "node",
                                args: ["devboard/cli/mcp.js"],
                                env: {
                                  DEVBOARD_URL: apiOrigin,
                                  DEVBOARD_TOKEN: cliToken,
                                },
                              },
                            },
                          },
                          null,
                          2
                        );
                        navigator.clipboard?.writeText(mcpConfig);
                        toast.success("Copied Cursor / Claude MCP config");
                      }}
                      className="btn-tactile w-full py-1.5 px-2.5 rounded-lg bg-white border border-zinc-300 hover:border-zinc-400 text-[11px] font-mono-code text-zinc-800"
                    >
                      Copy MCP Config (Cursor / Claude / Antigravity)
                    </button>
                  </div>
                ) : (
                  <p className="text-[10px] font-mono-code text-zinc-500">
                    {cliTokenPrefix
                      ? `Active token: ${cliTokenPrefix} — rotate to copy CLI/MCP config.`
                      : "Generate a token for CLI capture, // TODO scan, and AI Agent MCP tools."}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileModal(false);
                      handleLogout();
                    }}
                    className="text-xs font-mono-code text-zinc-600 hover:text-zinc-900 px-2 py-1.5 rounded-lg hover:bg-zinc-100 transition"
                  >
                    Sign Out
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.confirm("Sign out from all devices?")) {
                        await logoutAll();
                      }
                    }}
                    className="text-xs font-mono-code text-rose-600 hover:text-rose-700 px-2 py-1.5 rounded-lg hover:bg-rose-50 transition"
                  >
                    Logout All
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={profileSaving}
                  className="btn-tactile px-4 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-medium font-mono-code disabled:opacity-50"
                >
                  {profileSaving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Public Board Share, GitHub README Badge, Bug Intake & Bookmarklet Modal */}
      {showShareModal && shareToken && (
        <div
          className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowShareModal(false);
          }}
        >
          <div className="modal-panel bg-white border border-zinc-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 bg-zinc-50">
              <div className="flex items-center gap-2">
                <SparklesIcon className="w-4 h-4 text-emerald-600" />
                <h3 className="font-semibold text-zinc-900 text-xs uppercase tracking-wider font-mono-code">
                  Public Board, README Badge &amp; Bug Intake
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="text-zinc-500 hover:text-zinc-900"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Public URL */}
              <div className="space-y-1.5">
                <span className="font-mono-code text-[11px] font-semibold uppercase text-zinc-600">
                  Public Board &amp; Proof-of-Work URL
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareToken}
                    className="flex-1 bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-code text-zinc-800"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await copyText(shareToken);
                      toast.success("Copied public board link");
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white text-[11px] font-mono-code"
                  >
                    Copy
                  </button>
                  <a
                    href={shareToken}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-[11px] font-mono-code"
                  >
                    Open
                  </a>
                </div>
              </div>

              {/* Public Bug Intake Toggle */}
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-zinc-900 text-xs">
                    Zero-Signup Public Bug Intake
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Let testers &amp; users drop bug reports/errors straight into your Backlog without signing up.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleIntake}
                  disabled={shareLoading}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-mono-code font-medium border transition shrink-0 ${
                    shareIntakeEnabled
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100"
                  }`}
                >
                  {shareIntakeEnabled ? "Enabled" : "Enable"}
                </button>
              </div>

              {/* Embeddable GitHub README SVG Badge */}
              {shareRawToken && (() => {
                const apiOrigin =
                  import.meta.env.VITE_API_URL?.trim()?.replace(/\/+$/, "") ||
                  window.location.origin;
                const badgeUrl = `${apiOrigin}/api/v1/share/badge/${shareRawToken}.svg`;
                const mdSnippet = `[![DevBoard Velocity](${badgeUrl})](${shareToken})`;
                return (
                  <div className="p-3 rounded-xl bg-zinc-950 text-zinc-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono-code font-semibold text-emerald-400 uppercase">
                        GitHub README Velocity Badge
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await copyText(mdSnippet);
                          toast.success("Copied GitHub README Markdown!");
                        }}
                        className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-mono-code text-white"
                      >
                        Copy Markdown
                      </button>
                    </div>
                    <img
                      src={badgeUrl}
                      alt="DevBoard Velocity Badge"
                      className="rounded-lg max-w-full"
                    />
                    <code className="block text-[10px] text-zinc-400 break-all">
                      {mdSnippet}
                    </code>
                  </div>
                );
              })()}

              {/* 1-Click Bug Bookmarklet */}
              {(() => {
                const bookmarkletCode = `javascript:(()=>{const t=window.getSelection().toString().trim();const u=location.href;const q=t?t+"\\nURL: "+u:document.title+"\\nURL: "+u;window.open("${window.location.origin}/?capture="+encodeURIComponent(q),"_blank");})();`;
                return (
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-blue-950 text-xs">
                        1-Click Bug Capture Bookmarklet
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await copyText(bookmarkletCode);
                          toast.success("Copied Bookmarklet URL! Save as a browser bookmark URL.");
                        }}
                        className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-mono-code"
                      >
                        Copy Bookmarklet
                      </button>
                    </div>
                    <p className="text-[11px] text-blue-800 leading-relaxed">
                      Save as a Chrome/Edge bookmark URL. On any broken website, highlight an error and click the bookmark to capture it straight onto your DevBoard!
                    </p>
                  </div>
                );
              })()}

              <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={disableSharing}
                  disabled={shareLoading}
                  className="text-xs font-mono-code text-rose-600 hover:text-rose-700"
                >
                  Turn Off Public Sharing
                </button>
                <button
                  type="button"
                  onClick={() => setShowShareModal(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-mono-code"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Shared Project Workspace Modal */}
      {showProjectModal && (
        <div
          className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowProjectModal(false);
          }}
        >
          <div className="modal-panel bg-white border border-zinc-200 rounded-2xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 bg-zinc-50">
              <h3 className="font-semibold text-zinc-900 text-xs uppercase tracking-wider font-mono-code">
                New Team Project Workspace
              </h3>
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="text-zinc-500 hover:text-zinc-900"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newProjectName.trim() || creatingProject) return;
                setCreatingProject(true);
                try {
                  const created = await createProject({
                    name: newProjectName.trim(),
                    description: newProjectDesc.trim(),
                  });
                  setActiveProjectId(created._id);
                  setNewProjectName("");
                  setNewProjectDesc("");
                  setShowProjectModal(false);
                  toast.success(`Created workspace "${created.name}"`);
                } catch (err) {
                  toast.error(err.response?.data?.message || "Could not create project");
                } finally {
                  setCreatingProject(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="e.g. Backend API or Hackathon"
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  placeholder="Shared team board"
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProjectModal(false)}
                  className="px-3 py-1.5 text-xs text-zinc-600 hover:text-zinc-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingProject || !newProjectName.trim()}
                  className="btn-tactile px-4 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-mono-code disabled:opacity-50"
                >
                  {creatingProject ? "Creating..." : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
