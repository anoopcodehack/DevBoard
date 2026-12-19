import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { useBoard } from "../../context/BoardContext";
import { timeAgo } from "../../utils/timeAgo";
import { isSessionUrl } from "../../utils/sessionUrl";
import {
  activeMention,
  hasMentions,
  insertMention,
  mentionSuggestions,
  renderMentions,
} from "../../utils/mentions";
import { columnLimit, isColumnFull } from "../../utils/columnLimits";
import { parseStackTrace } from "../../utils/parseStackTrace";
import { buildAiPrompt } from "../../utils/buildAiPrompt";
import { copyText } from "../../utils/copyText";
import SnippetRunner, { isRunnableLanguage } from "../common/SnippetRunner";
import { QRCodeSVG } from "qrcode.react";
import {
  SparklesIcon,
  DownloadIcon,
  CodeIcon,
  CopyIcon,
  QrCodeIcon,
  ExternalLinkIcon,
  PinIcon,
  XIcon,
  CheckIcon,
  BugIcon,
  FileTextIcon,
  BrainIcon,
  LoaderIcon,
  UsersIcon,
  TerminalIcon,
  EditIcon,
  AlertTriangleIcon,
  AlertCircleIcon,
  ThumbsUpIcon,
  FlameIcon,
  StarIcon,
  ZapIcon,
  ClockIcon,
} from "../common/Icons";

const TEMPLATES = [
  {
    icon: BugIcon,
    label: "Bug",
    title: "Bug: ",
    tags: "bug",
    priority: "high",
  },
  {
    icon: SparklesIcon,
    label: "Feature",
    title: "Feat: ",
    tags: "enhancement",
    priority: "medium",
  },
  {
    icon: FileTextIcon,
    label: "Docs",
    title: "Docs: ",
    tags: "documentation",
    priority: "low",
  },
];
const TITLE_MAX_LENGTH = 100;
// The tags field holds the whole comma separated list, not one tag, so its
// budget has to be sized for a list. The placeholder alone is 39 characters.
// Other paths into the same field are not bound by it at all: the suggested
// tags on the card write through updateTask and the GitHub import writes on
// the server, and neither goes through this input.
const TAGS_MAX_LENGTH = 120;
// The AI generator asks Gemini for "2-3 sentences", which lands around 150 to
// 400 characters. A budget has to hold that plus a note typed afterwards,
// otherwise the field cuts off the text the button just produced.
const DESCRIPTION_MAX_LENGTH = 500;
// Where the counter starts warning. Kept as fractions so both follow the
// budget above instead of drifting when it changes.
const DESCRIPTION_WARN_AT = Math.round(DESCRIPTION_MAX_LENGTH * 0.8);
const DESCRIPTION_ALERT_AT = Math.round(DESCRIPTION_MAX_LENGTH * 0.92);
const COPY_SUFFIX = " (copy)";
const GIST_TOKEN_KEY = "gh_gist_token";
const GIST_EXTENSIONS = {
  javascript: "js",
  typescript: "ts",
  python: "py",
  bash: "sh",
  sql: "sql",
  json: "json",
  css: "css",
  html: "html",
};
const PRIORITY_BY_SHORTCUT = {
  "1": "high",
  "2": "medium",
  "3": "low",
};

const COLORS = [
  "#7F77DD",
  "#E85D75",
  "#27AE60",
  "#F39C12",
  "#2980B9",
  "#E74C3C",
  "",
];
const REACTIONS = [
  { id: "like", icon: ThumbsUpIcon, label: "Like" },
  { id: "fire", icon: FlameIcon, label: "Fire" },
  { id: "star", icon: StarIcon, label: "Star" },
  { id: "zap", icon: ZapIcon, label: "Fast" },
];

const detectSmells=(code,language)=>{
  if(!code || typeof code!=='string')return [];

  const smells=[];
  const langLower=language? String(language).toLowerCase():'';

  if(code.includes('console.log')){
    smells.push('console.log found — remove before PR');
  }
  if(code.includes('TODO') || code.includes('FIXME')){
    smells.push('TODO/FIXME comment — resolve first');
  }
  if (/\bvar\s/.test(code) && (langLower === 'javascript' || langLower === 'js')) {
    smells.push('var used — prefer const/let');
  }
  if (code.split('\n').length > 50) {
    smells.push('Long function — consider splitting');
  }
  if (
    code.includes('password') && !code.includes('hash') && !code.includes('bcrypt')){
    smells.push('Possible plain-text password!');
  }
  if (code.includes('SELECT *')) {
    smells.push('SELECT * — specify columns');
  }

  return smells;
};

const TaskModal = ({
  task,
  mode = "create",
  defaultStatus = "backlog",
  onClose,
  onSave,
  updateTask,
  onStartFlow,
}) => {
  const initialForm = {
    title: task?.title || "",
    description: task?.description || "",
    status: task?.status || defaultStatus,
    priority: task?.priority || "medium",
    labelColor: task?.labelColor || "",
    tags: task?.tags?.join(", ") || "",
    githubIssueUrl: task?.githubIssueUrl || "",
    githubIssueNumber: task?.githubIssueNumber || "",
    // stored as an ISO timestamp; <input type="date"> needs YYYY-MM-DD
    dueDate: task?.dueDate ? String(task.dueDate).slice(0, 10) : "",
    notes: task?.notes || "",
    assignee:
      typeof task?.assignee === "object"
        ? String(task.assignee?._id || "")
        : String(task?.assignee || ""),
   blockedBy: Array.isArray(task?.blockedBy) ? task.blockedBy .map((item) => typeof item === "object" && item !== null ? String(item._id ?? item.id ?? "") : String(item), ) .filter(Boolean) : [],
    // Older tasks may come without the field at all
    pairProgramming: {
      enabled: task?.pairProgramming?.enabled || false,
      sessionUrl: task?.pairProgramming?.sessionUrl || "",
    },
    subtasks: Array.isArray(task?.subtasks) ? task.subtasks : [],
  };

  const [form, setForm] = useState(initialForm);
  const [showTraceParser, setShowTraceParser] = useState(false);
  const [traceInput, setTraceInput] = useState("");
  const [newSubtaskText, setNewSubtaskText] = useState("");

  const applyStackTrace = (raw) => {
    const parsed = parseStackTrace(raw);
    if (!parsed) return;
    setForm((prev) => ({
      ...prev,
      title: parsed.title,
      description: parsed.description,
      priority: parsed.priority,
      tags: parsed.tags.join(", "),
      subtasks: parsed.subtasks,
    }));
    setSnippetLang(parsed.snippet.language);
    setSnippetCode(parsed.snippet.code);
    setShowTraceParser(false);
    setTraceInput("");
    toast.success("Bug card auto-filled from stack trace");
  };
  const applyTemplate = (template) => {
    setForm((prev) => ({
      ...prev,
      title: template.title,
      tags: template.tags,
      priority: template.priority,
    }));
  };
  const [confirmClose, setConfirmClose] = useState(false);
  const [reassigningTo, setReassigningTo] = useState("");
  const [showQR, setShowQR] = useState(false);
  const [sharingLoading, setSharingLoading] = useState(false);
  const [showDiffReview, setShowDiffReview] = useState(false);
  const [diffInput, setDiffInput] = useState("");
  const [diffReviewLoading, setDiffReviewLoading] = useState(false);
  const [diffReviewResult, setDiffReviewResult] = useState(null);
  const [diffReviewError, setDiffReviewError] = useState("");
  const { deleteTask, addTask, allTasks, user, toggleShareTask } = useBoard();
  const liveTask = task?._id
    ? allTasks.find((item) => String(item._id) === String(task._id)) || task
    : task;
  const isPublicShared = Boolean(liveTask?.isPublic && liveTask?.shareId);
  const publicShareUrl = isPublicShared
    ? `${window.location.origin}/share/${liveTask.shareId}`
    : "";
  const taskShareUrl = isPublicShared
    ? publicShareUrl
    : task
      ? `${window.location.origin}/task/${task._id}`
      : "";
  const teamMembers = useMemo(() => {
    const members = new Map();
    (allTasks || []).forEach((item) => {
      const member = item.assignee;
      if (member && typeof member === "object" && member._id && member.name) {
        members.set(String(member._id), member);
      }
    });
    return [...members.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [allTasks]);
  const [mention, setMention] = useState(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const descriptionRef = useRef(null);
  const pendingCaret = useRef(null);
  const suggestions = useMemo(
    () => (mention ? mentionSuggestions(teamMembers, mention.query) : []),
    [mention, teamMembers],
  );

  // A controlled textarea drops the caret to the end when its value is replaced.
  useLayoutEffect(() => {
    if (pendingCaret.current === null || !descriptionRef.current) return;
    descriptionRef.current.setSelectionRange(
      pendingCaret.current,
      pendingCaret.current,
    );
    pendingCaret.current = null;
  }, [form.description]);

  const syncMention = (textarea) => {
    const caret = textarea.selectionStart;
    const next =
      caret === textarea.selectionEnd
        ? activeMention(textarea.value, caret)
        : null;
    if (mention?.start === next?.start && mention?.query === next?.query) return;
    setMention(next);
    setMentionIndex(0);
  };

  const pickMention = (member) => {
    const textarea = descriptionRef.current;
    const result = insertMention(
      form.description,
      mention,
      textarea.selectionStart,
      member.handle,
    );
    setMention(null);
    if (result.text.length > DESCRIPTION_MAX_LENGTH) return;
    pendingCaret.current = result.caret;
    setForm((current) => ({ ...current, description: result.text }));
  };

  const handleDescriptionKeyDown = (e) => {
    if (!suggestions.length || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setMentionIndex(
        (index) => (index + step + suggestions.length) % suggestions.length,
      );
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      pickMention(suggestions[Math.min(mentionIndex, suggestions.length - 1)]);
    } else if (e.key === "Escape") {
      // Closes the list only. Without this the window listener closes the modal.
      e.stopPropagation();
      setMention(null);
    }
  };

  const isDirty = Object.keys(initialForm).some(
    (key) =>
      key !== "assignee" &&
      JSON.stringify(form[key]) !== JSON.stringify(initialForm[key]),
  );
  const isDuplicate = allTasks.some(
    (t) =>
      t.title?.toLowerCase().trim() === form.title.toLowerCase().trim() &&
      t._id !== task?._id,
  );
  const invalidSessionUrl =
    form.pairProgramming.enabled &&
    Boolean(form.pairProgramming.sessionUrl.trim()) &&
    !isSessionUrl(form.pairProgramming.sessionUrl.trim());
  // Both counters were computed inline before, the word count twice in a row:
  // once for the number and once for the plural of "word".
  const descriptionLength = form.description.length;
  const descriptionWords = form.description
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  // Tags are stored the way they were typed, so the list keeps the first
  // spelling it sees and matches case insensitively: typing "rea" should still
  // find an existing "React" rather than nothing.
  const existingTags = useMemo(() => {
    const firstSpelling = new Map();
    (allTasks || []).forEach((t) => {
      (t.tags || []).forEach((tag) => {
        const key = tag.toLowerCase();
        if (!firstSpelling.has(key)) firstSpelling.set(key, tag);
      });
    });
    return [...firstSpelling.values()];
  }, [allTasks]);

  const tagSegments = form.tags.split(",");
  const typedTag = tagSegments[tagSegments.length - 1].trim().toLowerCase();
  const chosenTags = new Set(
    tagSegments
      .slice(0, -1)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  );
  const tagSuggestions = typedTag
    ? existingTags
        .filter((tag) => {
          const key = tag.toLowerCase();
          return (
            key.includes(typedTag) && key !== typedTag && !chosenTags.has(key)
          );
        })
        .slice(0, 6)
    : [];

  const applyTagSuggestion = (tag) => {
    const segments = form.tags.split(",").map((t) => t.trim());
    segments[segments.length - 1] = tag;
    setForm({ ...form, tags: `${segments.filter(Boolean).join(", ")}, ` });
  };

  const [snippetCode, setSnippetCode] = useState('');
  const [snippetLang, setSnippetLang] = useState("javascript");
  const [runDraftSnippet, setRunDraftSnippet] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState(false);

  // AI Loading & Error States
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiError, setAiError] = useState("");
  const [complexity, setComplexity] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [complexityError, setComplexityError] = useState("");
  const complexityRequestId = useRef(0);
  const [duplicating, setDuplicating] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [gistToken, setGistToken] = useState(() => {
    try {
      return sessionStorage.getItem(GIST_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  });
  const [gistTokenFor, setGistTokenFor] = useState(null);
  const [gistLoading, setGistLoading] = useState(null);
  const [gistLinks, setGistLinks] = useState({});

  const handlePublishGist = async (snippet, index) => {
    const token = gistToken.trim();
    if (!token) {
      setGistTokenFor(index);
      return;
    }

    try {
      sessionStorage.setItem(GIST_TOKEN_KEY, token);
    } catch {
      toast.error("Could not store the GitHub token for this browser tab");
      return;
    }

    const extension =
      GIST_EXTENSIONS[String(snippet.language || "").toLowerCase()] || "txt";
    setGistLoading(index);
    try {
      const response = await fetch("https://api.github.com/gists", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        body: JSON.stringify({
          description: `DevBoard snippet: ${task?.title || form.title}`,
          public: false,
          files: { [`snippet.${extension}`]: { content: snippet.code } },
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          sessionStorage.removeItem(GIST_TOKEN_KEY);
          setGistToken("");
          setGistTokenFor(index);
        }
        throw new Error(result.message || "GitHub could not create the gist");
      }
      setGistLinks((previous) => ({ ...previous, [index]: result.html_url }));
      setGistTokenFor(null);
      toast.success("Secret GitHub Gist created");
    } catch (error) {
      toast.error(error.message || "Could not publish the GitHub Gist");
    } finally {
      setGistLoading(null);
    }
  };

  const handleCopyGistLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Gist link copied to clipboard");
    } catch {
      toast.error("Could not copy the Gist link");
    }
  };

  const handleClose = useCallback(() => {
    if (isDirty) {
      setConfirmClose(true);
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  useEffect(() => {
    const handlePriorityShortcut = (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea, select"))
      ) {
        return;
      }

      if (
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }

      const priority = PRIORITY_BY_SHORTCUT[event.key];
      if (!priority) return;

      setForm((current) => ({ ...current, priority }));
    };

    window.addEventListener("keydown", handlePriorityShortcut);
    return () => window.removeEventListener("keydown", handlePriorityShortcut);
  }, []);

  useEffect(() => {
    complexityRequestId.current += 1;
    setComplexity(null);
    setComplexityError("");
  }, [form.title, form.description]);

  const handleGenerateAI = async () => {
    if (!form.title.trim()) {
      setAiError("Please enter a task title first.");
      return;
    }

    const token = user?.token || user?.jwt;
    setIsGenerating(true);
    setAiError("");

    try {
      const { data } = await axios.post(
        "/api/v1/ai/generate-description",
        { title: form.title },
        token && token !== "mock-token"
          ? { headers: { Authorization: `Bearer ${token}` } }
          : undefined
      );

      setForm((prev) => ({
        ...prev,
        description: data.description,
      }));
    } catch (err) {
      const apiErr = err.response?.data;
      const msg =
        typeof apiErr?.error === "string"
          ? apiErr.error
          : apiErr?.error?.message || apiErr?.message;
      setAiError(msg || err.message || "Error generating AI description.");
    } finally {
      setIsGenerating(false);
    }
  };

  const analyzeComplexity = async () => {
    if (!form.title.trim()) return;

    const requestId = complexityRequestId.current;
    const token = user?.token || user?.jwt;
    setIsAnalyzing(true);
    setComplexityError("");

    try {
      const { data } = await axios.post(
        "/api/v1/ai/complexity",
        {
          title: form.title,
          description: form.description,
        },
        token && token !== "mock-token"
          ? { headers: { Authorization: `Bearer ${token}` } }
          : undefined
      );

      if (requestId === complexityRequestId.current) {
        setComplexity(data);
      }
    } catch (err) {
      if (requestId === complexityRequestId.current) {
        const apiErr = err.response?.data;
        const msg =
          typeof apiErr?.error === "string"
            ? apiErr.error
            : apiErr?.error?.message || apiErr?.message;
      setComplexityError(
        msg || err.message || "Could not analyze task complexity."
      );
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReviewDiff = async () => {
    if (!diffInput.trim()) {
      setDiffReviewError("Paste a git diff or code change first.");
      return;
    }
    const token = user?.token || user?.jwt;
    setDiffReviewLoading(true);
    setDiffReviewError("");
    try {
      const { data } = await axios.post(
        "/api/v1/ai/review-diff",
        { title: form.title, diff: diffInput },
        token && token !== "mock-token"
          ? { headers: { Authorization: `Bearer ${token}` } }
          : undefined
      );
      setDiffReviewResult(data);
      const existing = new Set(
        form.subtasks.map((s) => String(s.text || "").trim().toLowerCase())
      );
      const freshChecks = (Array.isArray(data?.checks) ? data.checks : [])
        .filter((c) => !existing.has(String(c).trim().toLowerCase()))
        .map((c) => ({ text: c, done: false }));
      if (freshChecks.length > 0) {
        setForm((prev) => ({
          ...prev,
          subtasks: [...prev.subtasks, ...freshChecks],
        }));
      }
      toast.success(`Added ${freshChecks.length} AI code review checks`);
    } catch (err) {
      const msg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Could not generate AI diff review.";
      setDiffReviewError(msg);
    } finally {
      setDiffReviewLoading(false);
    }
  };

  const handleDeleteSnippet = async (indexToRemove) => {
    const updatedSnippets = task.snippets.filter((_, i) => i !== indexToRemove);
    await updateTask(task._id, { snippets: updatedSnippets });
  };

  const handleCopySnippet = async (snippet) => {
    try {
      await navigator.clipboard.writeText(snippet.code || "");
      toast.success("Snippet copied");
    } catch {
      toast.error("Could not copy the snippet");
    }
  };

  // Copying snippets one by one gets tedious once a task carries a few of
  // them. The header keeps each block apart so the result stays readable
  // after pasting.
  const handleCopyAllSnippets = async () => {
    const snippets = task?.snippets || [];
    const allCode = snippets
      .map((s, i) => `// Snippet ${i + 1} (${s.language})\n${s.code}`)
      .join("\n\n---\n\n");

    try {
      await navigator.clipboard.writeText(allCode);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
      toast.success(`${snippets.length} snippets copied to clipboard`);
    } catch {
      // The clipboard is refused without a secure context or permission.
      // Saying "Copied all!" then would be a lie.
      toast.error("Could not copy the snippets");
    }
  };

  const handleExportJSON = () => {
    const data = JSON.stringify(
      {
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        tags: task.tags,
        snippets: task.snippets,
        createdAt: task.createdAt,
      },
      null,
      2,
    );
    navigator.clipboard.writeText(data);
    toast.success("Task JSON copied to clipboard");
  };

  const handleExportMD = () => {
    const md = `# ${task.title}

**Status:** ${task.status}
**Priority:** ${task.priority}
**Tags:** ${task.tags?.join(", ") || "none"}
**Created:** ${task.createdAt ? new Date(task.createdAt).toLocaleDateString() : "unknown"}

## Description
${task.description || "No description"}

${
  task.snippets?.length > 0
    ? `## Code Snippets
${task.snippets
  .map((s) => `\`\`\`${s.language || ""}\n${s.code}\n\`\`\``)
  .join("\n\n")}`
    : ""
}
`;
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(task.title || "task").replace(/\s+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Task exported as Markdown");
  };

  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    const handlePop = () => {
      if (isDirty) {
        setConfirmClose(true);
      } else {
        onClose();
      }
    };
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, [isDirty, onClose]);

  const buildPayload = () => {
    const existingSnippets = mode === "edit" ? task?.snippets || [] : [];
    const nextSnippets = snippetCode.trim()
      ? [...existingSnippets, { language: snippetLang, code: snippetCode }]
      : existingSnippets;

    return {
      ...form,
      tags: form.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      githubIssueNumber: form.githubIssueNumber
        ? Number(form.githubIssueNumber)
        : undefined,
      ...(nextSnippets.length > 0 ? { snippets: nextSnippets } : {}),
      assignee: form.assignee || undefined,
      blockedBy: Array.isArray(form.blockedBy) ? form.blockedBy : [],
      subtasks: Array.isArray(form.subtasks) ? form.subtasks : [],
    };
  };

  const handleSave = async () => {
    if (!form.title.trim()) return;
    setLoading(true);
    try {
      await onSave(buildPayload());
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to save task");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") {
        handleClose();
        return;
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        event.key === "Enter" &&
        !event.repeat &&
        form.title.trim() &&
        !loading &&
        !isDuplicate &&
        !invalidSessionUrl
      ) {
        event.preventDefault();
        void handleSave();
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [
    form.title,
    handleClose,
    handleSave,
    invalidSessionUrl,
    isDuplicate,
    loading,
  ]);

  const handleReassign = async (member) => {
    const memberId = String(member._id);
    if (memberId === form.assignee || !task?._id || !updateTask) return;

    setReassigningTo(memberId);
    try {
      await updateTask(task._id, { assignee: memberId });
      setForm((current) => ({ ...current, assignee: memberId }));
      toast.success(`Reassigned to ${member.name}`);
    } catch {
      toast.error("Could not reassign task. Try again.");
    } finally {
      setReassigningTo("");
    }
  };

  // The copy carries over everything the modal shows, snippets included —
  // those are usually the reason for duplicating in the first place. The
  // GitHub link is deliberately left behind: it points at one specific issue
  // and would be wrong on a second card. Status stays as it is so the copy
  // shows up next to the original instead of silently landing in Backlog.
  const handleDuplicate = async () => {
    const base = form.title.trim();
    if (!base) return;
    if (isColumnFull(allTasks, form.status)) {
      const limit = columnLimit(form.status);
      toast.error(`That column is full (${limit}/${limit}), the copy has nowhere to go`);
      return;
    }
    const room = TITLE_MAX_LENGTH - COPY_SUFFIX.length;
    const title =
      (base.length > room ? base.slice(0, room).trim() : base) + COPY_SUFFIX;

    setDuplicating(true);
    try {
      const { githubIssueUrl, githubIssueNumber, ...payload } = buildPayload();
      payload.blockedBy = [];
      await addTask({
        ...payload,
        title,
        // Drop the subdocument _ids so the copy gets its own snippets.
        snippets: [
          ...(task.snippets || []).map(({ language, code }) => ({
            language,
            code,
          })),
          ...(payload.snippets || []),
        ],
      });
      toast.success("Task duplicated");
      onClose();
    } catch {
      toast.error("Could not duplicate task");
    } finally {
      setDuplicating(false);
    }
  };

  const handleSaveTemplate = () => {
    const templates = JSON.parse(
      localStorage.getItem("task_templates") || "[]",
    );
    const newTemplate = {
      id: Date.now(),
      name: form.title,
      title: form.title,
      description: form.description,
      priority: form.priority,
      tags: form.tags,
    };
    localStorage.setItem(
      "task_templates",
      JSON.stringify([...templates, newTemplate]),
    );
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };
  const handleReact = async (emoji) => {
    if (!task?._id || !updateTask) {
      toast.info("Save the task first to add reactions");
      return;
    }
    try {
      const current = Array.isArray(task.reactions) ? [...task.reactions] : [];
      const existingIdx = current.findIndex((r) => r.emoji === emoji);
      const updated =
        existingIdx >= 0
          ? current.map((r, i) =>
              i === existingIdx ? { ...r, count: (r.count || 1) + 1 } : r,
            )
          : [...current, { emoji, count: 1 }];
      await updateTask(task._id, { reactions: updated });
    } catch (err) {
      console.error("Failed to react", err);
    }
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="modal-panel bg-white border border-zinc-200 rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden text-zinc-900">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 bg-zinc-50">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-zinc-900 text-sm font-mono-code">
              {mode === "create" ? "New Task" : "Edit Task"}
            </h2>
            {task?._id && (
              <span className="text-[10px] font-mono-code text-zinc-600 bg-white border border-zinc-200 px-1.5 py-0.5 rounded">
                #DB-{String(task._id).slice(-4)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {mode === "edit" && task && onStartFlow && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartFlow(task);
                }}
                className="btn-tactile px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-mono-code font-medium"
              >
                Start Flow
              </button>
            )}
            <button
              onClick={handleClose}
              className="text-zinc-500 hover:text-zinc-900 transition"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
        {mode !== "create" && task && (
          <div className="px-5 py-2 border-b border-zinc-200 bg-zinc-50/70 text-xs text-zinc-500 flex flex-wrap items-center justify-between gap-2">
            <span>
              Updated {timeAgo(task.updatedAt)} · Created {timeAgo(task.createdAt)}
            </span>
            <div className="flex items-center flex-wrap gap-1.5">
              {toggleShareTask && (
                <>
                  <button
                    type="button"
                    disabled={sharingLoading}
                    onClick={async () => {
                      setSharingLoading(true);
                      try {
                        const res = await toggleShareTask(task._id, !isPublicShared);
                        if (res?.isPublic && res?.shareId) {
                          const url = `${window.location.origin}/share/${res.shareId}`;
                          await navigator.clipboard?.writeText(url).catch(() => {});
                          toast.success("Public Repro Link enabled & copied");
                        } else {
                          toast.info("Public sharing turned off");
                        }
                      } catch {
                        toast.error("Could not update sharing state");
                      } finally {
                        setSharingLoading(false);
                      }
                    }}
                    title={
                      isPublicShared
                        ? "Public link is active (click to make private)"
                        : "Generate a read-only public link anyone can view & run"
                    }
                    className={`text-[10px] font-mono-code px-2 py-0.5 rounded border transition ${
                      isPublicShared
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium"
                        : "bg-white text-zinc-600 hover:text-zinc-900 border-zinc-200"
                    }`}
                  >
                    {sharingLoading
                      ? "Sharing..."
                      : isPublicShared
                        ? "Public: ON"
                        : "Share Public Link"}
                  </button>
                  {isPublicShared && (
                    <a
                      href={publicShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] font-mono-code text-blue-600 hover:underline bg-blue-50 border border-blue-200 px-2 py-0.5 rounded"
                    >
                      Open Repro ↗
                    </a>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(buildAiPrompt(liveTask));
                  if (ok) toast.success("Copied AI prompt for Cursor / Claude");
                  else toast.error("Could not copy to clipboard");
                }}
                title="Copy structured AI agent prompt (for Cursor / Claude / Antigravity)"
                className="text-[10px] font-mono-code text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2 py-0.5 rounded"
              >
                Copy AI Prompt
              </button>
              <button
                type="button"
                onClick={() => {
                  const ref = `#DB-${String(task._id).slice(-4)}`;
                  navigator.clipboard.writeText(`wip ${ref}: ${task.title}`);
                  toast.success(`Copied: wip ${ref}`);
                }}
                title="Copy Git commit keyword to auto-move this card via webhook"
                className="text-[10px] font-mono-code text-zinc-600 hover:text-zinc-900 bg-white border border-zinc-200 px-2 py-0.5 rounded"
              >
                git: wip #DB-{String(task._id).slice(-4)}
              </button>
            </div>
          </div>
        )}

        <div className="p-5 flex flex-col gap-3 max-h-[70vh] overflow-y-auto">
            {mode === "create" && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {TEMPLATES.map((template) => {
                    const Icon = template.icon;
                    return (
                      <button
                        key={template.label}
                        type="button"
                        onClick={() => applyTemplate(template)}
                        className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition flex items-center gap-1.5"
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{template.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowTraceParser((v) => !v)}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition flex items-center gap-1.5 font-mono-code ${
                      showTraceParser
                        ? "border-rose-300 bg-rose-50 text-rose-700"
                        : "border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-rose-300"
                    }`}
                  >
                    <TerminalIcon className="w-3.5 h-3.5" />
                    <span>From Stack Trace</span>
                  </button>
                </div>

                {showTraceParser && (
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                    <textarea
                      rows={4}
                      value={traceInput}
                      onChange={(e) => setTraceInput(e.target.value)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData?.getData("text");
                        if (pasted && pasted.length > 15) {
                          e.preventDefault();
                          applyStackTrace(pasted);
                        }
                      }}
                      placeholder="Paste a JS, Node, React, or Python error / stack trace — auto-extracts title, location, tags, subtasks & snippet..."
                      className="w-full bg-white border border-zinc-300 rounded-lg px-3 py-2 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-rose-500 resize-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowTraceParser(false)}
                        className="text-xs text-zinc-500 hover:text-zinc-900 px-2 py-1"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!traceInput.trim()}
                        onClick={() => applyStackTrace(traceInput)}
                        className="px-3 py-1 rounded-lg bg-zinc-900 text-white text-xs font-mono-code disabled:opacity-40"
                      >
                        Parse Error → Bug Card
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          <input
            autoFocus
            type="text"
            placeholder="Task title *"
            maxLength={TITLE_MAX_LENGTH}
            value={form.title}
            onChange={(e) => {
              setForm({ ...form, title: e.target.value });
              if (aiError) setAiError("");
            }}
            className="w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          <div className="text-xs text-[var(--text-muted)] text-right -mt-2">
            {form.title.length}/{TITLE_MAX_LENGTH}
          </div>
          {isDuplicate && (
            <p className="text-xs text-red-400 -mt-2">
              A task with this title already exists!
            </p>
          )}

          {/* Description Section with AI Button */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-[var(--text-secondary)]">
                Description
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateAI}
                  disabled={isGenerating || !form.title.trim()}
                  className="text-[11px] font-mono-code font-medium text-blue-600 hover:text-blue-700 disabled:opacity-40 transition flex items-center gap-1.5 bg-blue-50 border border-blue-200 hover:border-blue-300 px-2.5 py-1 rounded-md"
                >
                  <SparklesIcon className="w-3 h-3 text-blue-600" />
                  <span>{isGenerating ? "Generating..." : "Generate AI Description"}</span>
                </button>
                <button
                  type="button"
                  onClick={analyzeComplexity}
                  disabled={!form.title.trim() || isAnalyzing}
                  className="text-[11px] font-mono-code font-medium text-purple-600 hover:text-purple-700 disabled:opacity-40 transition flex items-center gap-1.5 bg-purple-50 border border-purple-200 hover:border-purple-300 px-2.5 py-1 rounded-md"
                >
                  {isAnalyzing ? (
                    <>
                      <LoaderIcon className="w-3.5 h-3.5 animate-spin text-purple-600" />
                      <span>Analyzing...</span>
                    </>
                  ) : (
                    <>
                      <BrainIcon className="w-3.5 h-3.5 text-purple-600" />
                      <span>Score complexity</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="relative">
              <textarea
                ref={descriptionRef}
                placeholder="Description (optional) or generate with AI..."
                maxLength={DESCRIPTION_MAX_LENGTH}
                value={form.description}
                onChange={(e) => {
                  setForm({ ...form, description: e.target.value });
                  syncMention(e.target);
                }}
                onSelect={(e) => syncMention(e.target)}
                onKeyDown={handleDescriptionKeyDown}
                onBlur={() => setMention(null)}
                rows={3}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={suggestions.length > 0}
                className="w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />
              {suggestions.length > 0 && (
                <ul
                  role="listbox"
                  aria-label="Mention suggestions"
                  className="absolute left-0 right-0 top-full z-20 -mt-1 max-h-48 overflow-y-auto bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-lg shadow-lg py-1"
                >
                  {suggestions.map((member, index) => (
                    <li key={member._id} role="option" aria-selected={index === mentionIndex}>
                      <button
                        type="button"
                        // mousedown would blur the textarea and close the list first
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pickMention(member);
                        }}
                        onMouseEnter={() => setMentionIndex(index)}
                        className={`w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 ${
                          index === mentionIndex
                            ? "bg-[var(--accent-15)] text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        <span className="font-medium">@{member.handle}</span>
                        {member.handle !== member.name && (
                          <span className="text-[var(--text-muted)] truncate">
                            {member.name}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between mt-1">
              <p className="text-[10px] text-[var(--text-secondary)]">
                {descriptionWords} word{descriptionWords !== 1 ? "s" : ""}
              </p>
              <p
                className={`text-[10px] transition-colors ${
                  descriptionLength >= DESCRIPTION_ALERT_AT
                    ? "text-red-400 font-medium"
                    : descriptionLength >= DESCRIPTION_WARN_AT
                      ? "text-yellow-400"
                      : "text-[var(--text-muted)]"
                }`}
              >
                {descriptionLength}/{DESCRIPTION_MAX_LENGTH}
                {descriptionLength >= DESCRIPTION_ALERT_AT && " almost full"}
              </p>
            </div>

            {hasMentions(form.description) && (
              <p
                className="mt-1.5 text-xs text-[var(--text-secondary)] whitespace-pre-wrap break-words line-clamp-3"
                aria-label="Description preview with mentions"
              >
                {renderMentions(form.description)}
              </p>
            )}

            {aiError && <p className="text-xs text-red-400 mt-1">{aiError}</p>}
            {complexity && (
              <div
                className={`mt-2 text-xs ${
                  complexity.score >= 7
                    ? "text-red-400"
                    : complexity.score >= 4
                      ? "text-yellow-400"
                      : "text-green-400"
                }`}
                role="status"
              >
                <span className="font-medium">{complexity.score}/10</span>
                <span className="ml-2 text-[var(--text-secondary)]">
                  {complexity.reason}
                </span>
              </div>
            )}
            {complexityError && (
              <p className="text-xs text-red-400 mt-1">{complexityError}</p>
            )}
          </div>

          <div>
            <label className="text-xs text-[var(--text-secondary)] mb-1.5 block">
              Private Notes
            </label>
            <div className="flex justify-end items-center gap-2 text-[10px] font-mono-code text-[var(--text-muted)]">
              {form.notes.length > 0 && (
                <button
                type="button"
                onClick={() => setForm({ ...form, notes: "" })}
                className="text-rose-500 hover:text-rose-700"
                >
                  Clear
                </button>
              )}
              <span>{form.notes.length} chars</span>
            </div>
            <textarea
              placeholder="Private notes (only visible to you)"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={2}
              className="w-full bg-[var(--bg-primary)] border border-dashed border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
            />
          </div>

          {mode === "edit" && (
            <section aria-labelledby="assignee-label" className="space-y-2">
              <div className="flex items-center justify-between">
                <h3
                  id="assignee-label"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Reassign task
                </h3>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {form.assignee
                    ? `Assigned to ${teamMembers.find((member) => String(member._id) === form.assignee)?.name || task?.assignee?.name || "team member"}`
                    : "Unassigned"}
                </span>
              </div>
              {teamMembers.length > 0 ? (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Team members">
                  {teamMembers.map((member) => {
                    const memberId = String(member._id);
                    const selected = form.assignee === memberId;
                    return (
                      <button
                        key={memberId}
                        type="button"
                        onClick={() => handleReassign(member)}
                        disabled={Boolean(reassigningTo)}
                        aria-pressed={selected}
                        className={`rounded-full border px-2.5 py-1 text-[10px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-wait disabled:opacity-60 ${
                          selected
                            ? "border-purple-500 text-purple-300 bg-purple-500/10"
                            : "border-[var(--border-primary)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {reassigningTo === memberId ? "Assigning…" : member.name}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  No team members have been assigned to tasks yet.
                </p>
              )}
            </section>
          )}

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 cursor-pointer w-fit">
              <input
                type="checkbox"
                checked={form.pairProgramming.enabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    pairProgramming: {
                      ...form.pairProgramming,
                      enabled: e.target.checked,
                    },
                  })
                }
                className="accent-purple-500"
              />
              <span className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                <UsersIcon className="w-3.5 h-3.5" />
                <span>Pair programming</span>
              </span>
            </label>

            {form.pairProgramming.enabled && (
              <>
                <input
                  type="url"
                  placeholder="VS Code Live Share / CodeTogether URL"
                  value={form.pairProgramming.sessionUrl}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pairProgramming: {
                        ...form.pairProgramming,
                        sessionUrl: e.target.value,
                      },
                    })
                  }
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
                {invalidSessionUrl ? (
                  <p className="text-xs text-red-400 -mt-1">
                    The URL must start with http:// or https://
                  </p>
                ) : (
                  <p className="text-[10px] leading-relaxed text-[var(--text-muted)] -mt-1">
                    The card shows a link to join this session.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="flex gap-2">
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              {(() => {
                const baseColumns = [
                  ["backlog", "Backlog"],
                  ["inprogress", "In Progress"],
                  ["review", "Review"],
                  ["done", "Done"],
                ];
                let customCols = [];
                try {
                  const saved = JSON.parse(localStorage.getItem("columns") || "[]");
                  if (Array.isArray(saved)) {
                    customCols = saved.filter(
                      (c) => !baseColumns.some(([val]) => val === c),
                    );
                  }
                } catch {
                  // ignore
                }
                if (
                  form.status &&
                  !baseColumns.some(([val]) => val === form.status) &&
                  !customCols.includes(form.status)
                ) {
                  customCols.push(form.status);
                }
                const allOptions = [
                  ...baseColumns,
                  ...customCols.map((c) => [c, c]),
                ];
                return allOptions.map(([value, label]) => {
                  // The column the task already sits in stays selectable
                  const full =
                    value !== task?.status && isColumnFull(allTasks, value);
                  return (
                    <option key={value} value={value} disabled={full}>
                      {label}
                      {full
                        ? ` (full, ${columnLimit(value)}/${columnLimit(value)})`
                        : ""}
                    </option>
                  );
                });
              })()}
            </select>

            <div className="flex-1">
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="low">Low Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="high">High Priority</option>
              </select>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Press 1/2/3 to set priority quickly
              </p>
            </div>
          </div>

          
<div className="space-y-2">
  <div className="flex items-center justify-between gap-2">
    <label
      htmlFor="blockedBy"
      className="text-xs font-medium text-[var(--text-secondary)]"
    >
      Blocked by
    </label>

    <span className="text-[10px] font-mono-code text-[var(--text-muted)]">
      {(form.blockedBy || []).length} selected
    </span>
  </div>

  <div
    id="blockedBy"
    className="overflow-hidden rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)]"
  >
    <div className="max-h-40 overflow-y-auto p-1.5">
      {allTasks.filter(
        (item) =>
          String(item._id) !== String(task?._id)
      ).length === 0 ? (
        <p className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
          No other tasks available
        </p>
      ) : (
        allTasks
          .filter(
            (item) =>
              String(item._id) !== String(task?._id)
          )
          .map((item) => {
            const id = String(item._id);
            const selected = (form.blockedBy || []).includes(id);

            return (
              <label
                key={id}
                className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 transition ${
                  selected
                    ? "bg-rose-500/10"
                    : "hover:bg-[var(--bg-card)]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={(event) => {
                    setForm((prev) => {
                      const current = prev.blockedBy || [];

                      return {
                        ...prev,
                        blockedBy: event.target.checked
                          ? [...current, id]
                          : current.filter((value) => value !== id),
                      };
                    });
                  }}
                  className="h-3.5 w-3.5 shrink-0 accent-rose-500"
                />

                <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-primary)]">
                  {item.title}
                </span>

                <span className="shrink-0 rounded border border-[var(--border-primary)] px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-[var(--text-muted)]">
                  {String(item.status || "backlog").replace(
                    /inprogress|in_progress/i,
                    "In Progress"
                  ).replace(/^backlog$/i, "Backlog").replace(/^review$/i, "Review").replace(/^done$/i, "Done")}
                </span>
              </label>
            );
          })
      )}
    </div>
  </div>

  <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
    Select tasks that must be completed first. Uncheck a task to remove its dependency.
  </p>
</div>

          <div>
            <label className="text-xs text-[var(--text-secondary)] mb-1.5 block">
              Label color
            </label>
            <div className="flex items-center gap-2">
              {COLORS.map((color) => (
                <button
                  key={color || "none"}
                  type="button"
                  title={color || "No color"}
                  onClick={() => setForm({ ...form, labelColor: color })}
                  style={{ background: color || "transparent" }}
                  className={`w-5 h-5 rounded-full border-2 ${
                    form.labelColor === color ? "border-white" : "border-[#444]"
                  }`}
                />
              ))}
            </div>
          </div>

          <input
            type="text"
            maxLength={TAGS_MAX_LENGTH}
            placeholder="e.g. bug, frontend, api, auth"
            value={form.tags}
            onChange={(e) => setForm({ ...form, tags: e.target.value })}
            className="w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />

          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Separate tags with commas · Press Enter to add
          </p>

          {tagSuggestions.length > 0 && (
            <div className="flex gap-1 flex-wrap -mt-1">
              {tagSuggestions.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => applyTagSuggestion(tag)}
                  title={`Use the existing tag ${tag}`}
                  className="text-[10px] px-2 py-0.5 bg-[var(--bg-muted)] text-[var(--text-secondary)] rounded-full hover:text-[var(--accent)] transition"
                >
                  + {tag}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="GitHub Issue URL"
              value={form.githubIssueUrl}
              onChange={(e) => {
                const url = e.target.value;
                const match = url.match(/\/issues\/(\d+)/);
                setForm({
                  ...form,
                  githubIssueUrl: url,
                  ...(match ? { githubIssueNumber: match[1] } : {}),
                });  
              }}
              className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            
{/^https?:\/\//i.test(form.githubIssueUrl.trim()) && (
  <a
    href={form.githubIssueUrl.trim()}
    target="_blank"
    rel="noopener noreferrer"
    title="Open GitHub issue in new tab"
    className="px-2.5 flex items-center justify-center rounded-lg border border-[var(--border-primary)] bg-zinc-50 hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900 transition"
  >
    <ExternalLinkIcon className="w-4 h-4" />
  </a>
)}

            <input
              type="number"
              placeholder="#"
              value={form.githubIssueNumber}
              onChange={(e) =>
                setForm({ ...form, githubIssueNumber: e.target.value })
              }
              className="w-16 bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {/* Existing Snippets */}
          {(!task?.snippets || task.snippets.length === 0) && (
            <div className="text-center py-4 bg-zinc-50 border border-dashed border-zinc-200 rounded-lg">
              <div className="w-9 h-9 rounded-xl bg-white border border-zinc-200 flex items-center justify-center text-zinc-500 mx-auto mb-2">
                <TerminalIcon className="w-4 h-4" />
              </div>
              <p className="font-medium text-xs text-zinc-800">No code snippets yet</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Add one below to attach code to this task
              </p>
            </div>
          )}
          {task?.snippets?.length > 1 && (
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={handleCopyAllSnippets}
                title="Copy every snippet of this task at once"
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--accent)] transition outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded flex items-center gap-1.5"
              >
                {copiedAll ? (
                  <>
                    <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied all</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="w-3.5 h-3.5" />
                    <span>Copy all snippets</span>
                  </>
                )}
              </button>
            </div>
          )}
          {task?.snippets?.map((snippet, index) => (
            <div
              key={index}
              className="flex items-center justify-between bg-[var(--bg-primary)] rounded-lg px-3 py-2 mb-2"
            >
              <span className="text-xs font-mono text-[var(--text-secondary)]">
                {snippet.language} snippet
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCopySnippet(snippet)}
                  className="text-zinc-500 hover:text-zinc-900 text-xs flex items-center gap-1"
                >
                  <CopyIcon className="w-3 h-3" />
                  <span>Copy</span>
                </button>
                <button
                  onClick={() => handleDeleteSnippet(index)}
                  className="text-red-400 hover:text-red-300 text-xs flex items-center gap-1"
                >
                  <XIcon className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ))}

          {task?.snippets?.map((snippet, index) => (
            <div
              key={`gist-${index}`}
              className="-mt-2 mb-2 px-3 flex flex-wrap items-center justify-end gap-3"
            >
              <span className="mr-auto text-[10px] text-[var(--text-muted)]">
                {snippet.language} snippet
              </span>
              {gistLinks[index] ? (
                <>
                  <a
                    href={gistLinks[index]}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 truncate text-xs text-emerald-400 hover:text-emerald-300"
                  >
                    {gistLinks[index]}
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopyGistLink(gistLinks[index])}
                    className="text-xs text-emerald-400 hover:text-emerald-300"
                  >
                    Copy link
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handlePublishGist(snippet, index)}
                  disabled={gistLoading === index}
                  className="text-xs text-[var(--accent)] hover:opacity-80 disabled:opacity-50"
                >
                  {gistLoading === index
                    ? "Publishing…"
                    : "Publish as secret Gist"}
                </button>
              )}
              {gistTokenFor === index && !gistLinks[index] && (
                <div className="basis-full rounded border border-[var(--border-primary)] p-3 space-y-2">
                  <label className="block text-[11px] text-[var(--text-secondary)]">
                    GitHub personal access token with the <code>gist</code> scope
                    <input
                      type="password"
                      autoComplete="off"
                      value={gistToken}
                      onChange={(event) => setGistToken(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") handlePublishGist(snippet, index);
                      }}
                      placeholder="Paste your GitHub token"
                      className="mt-1 w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Token stays in this browser tab only; it is sent directly to GitHub.
                    </p>
                    <button
                      type="button"
                      onClick={() => handlePublishGist(snippet, index)}
                      disabled={!gistToken.trim() || gistLoading === index}
                      className="shrink-0 rounded bg-[var(--accent)] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                    >
                      {gistLoading === index ? "Publishing…" : "Create secret Gist"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Activity Log */}
          {task?.activity?.length > 0 && (
            <div className="border border-[var(--border-primary)] rounded-lg px-3 py-2">
              <span className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mb-1.5 font-medium">
                <ClockIcon className="w-3.5 h-3.5 text-zinc-400" />
                <span>Recent activity</span>
              </span>
              <ul className="flex flex-col gap-1">
                {task.activity
                  .slice(-3)
                  .reverse()
                  .map((a, i) => (
                    <li
                      key={i}
                      className="text-xs text-[var(--text-muted)] flex justify-between"
                    >
                      <span>{a.action}</span>
                      <span className="text-[var(--text-secondary)]">
                        {timeAgo(a.timestamp)}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Assignee History */}
          {task?.assigneeHistory?.length > 0 && (
            <div className="border border-[var(--border-primary)] rounded-lg px-3 py-2">
              <span className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mb-1.5 font-medium">
                <UsersIcon className="w-3.5 h-3.5 text-zinc-400" />
                <span>Previously: {task.assigneeHistory.length} assignee{task.assigneeHistory.length === 1 ? "" : "s"}</span>
              </span>
              <ul className="flex flex-col gap-1">
                {task.assigneeHistory
                  .slice(-3)
                  .reverse()
                  .map((h, i) => (
                    <li
                      key={i}
                      className="text-xs text-[var(--text-muted)] flex justify-between"
                    >
                      <span>{h.user?.name || "Previous assignee"}</span>
                      {h.assignedAt && (
                        <span className="text-[var(--text-secondary)]">
                          {timeAgo(h.assignedAt)}
                        </span>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Title History */}
          {task?.titleHistory?.length > 0 && (
            <div className="border border-[var(--border-primary)] rounded-lg px-3 py-2">
              <span className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mb-1.5 font-medium">
                <EditIcon className="w-3.5 h-3.5 text-zinc-400" />
                <span>Previous title{task.titleHistory.length === 1 ? "" : "s"}</span>
              </span>
              <ul className="flex flex-col gap-1">
                {task.titleHistory
                  .slice(-5)
                  .reverse()
                  .map((h, i) => (
                    <li
                      key={i}
                      className="text-xs text-[var(--text-muted)] flex justify-between gap-3"
                    >
                      <span className="truncate" title={h.title}>{h.title}</span>
                      {h.changedAt && (
                        <span className="text-[var(--text-secondary)] shrink-0">
                          {timeAgo(h.changedAt)}
                        </span>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
          )}


          {/* Add Code Snippet */}
          <div className="border border-[var(--border-primary)] rounded-lg overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-zinc-50 border-b border-[var(--border-primary)]">
              <span className="text-xs text-[var(--text-secondary)] font-medium">
                {"</>"} Code Snippet
              </span>
              <div className="flex items-center gap-2">
                {snippetCode && (
                  <div className="flex items-center gap-2 text-[11px] font-mono-code">
                    <span className="text-zinc-500">{snippetCode.split("\n").length} lines</span>
                    {isRunnableLanguage(snippetLang) && (
                      <button
                        type="button"
                        onClick={() => setRunDraftSnippet((r) => !r)}
                        className="text-emerald-600 hover:text-emerald-700 font-medium"
                      >
                        {runDraftSnippet ? "Hide Output" : "Run"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSnippetCode("");
                        setRunDraftSnippet(false);
                      }}
                      className="text-rose-600 hover:text-rose-700"
                    >
                      Clear
                    </button>
                  </div>
                )}
                <select
                  value={snippetLang}
                  onChange={(e) => setSnippetLang(e.target.value)}
                  className="bg-white border border-[var(--border-primary)] rounded text-xs text-[var(--text-secondary)] px-2 py-1 focus:outline-none"
                >
                  {[
                    "javascript",
                    "typescript",
                    "python",
                    "bash",
                    "sql",
                    "json",
                    "css",
                    "html",
                  ].map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <textarea
              placeholder="// paste your code snippet here..."
              value={snippetCode}
              onChange={(e) => setSnippetCode(e.target.value)}
              rows={4}
              className="w-full bg-[var(--bg-primary)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none resize-none"
            />
            {runDraftSnippet && snippetCode.trim() && isRunnableLanguage(snippetLang) && (
              <SnippetRunner
                code={snippetCode}
                language={snippetLang}
                onClose={() => setRunDraftSnippet(false)}
              />
            )}

            {snippetCode && (
              <div className="mt-2 space-y-1">
                {detectSmells(snippetCode, snippetLang).map((smell, index) => (
                  <div
                    key={index}
                    className="text-xs font-mono-code text-amber-300 bg-amber-950/30 px-2.5 py-1.5 rounded-lg border border-amber-800/40 flex items-center gap-2"
                  >
                    <AlertTriangleIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{smell}</span>
                  </div>
                ))}
              </div>
            )}

          </div>

          {/* Subtasks Checklist */}
          <div className="border border-[var(--border-primary)] rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Subtasks ({form.subtasks.filter((s) => s.done).length}/{form.subtasks.length})
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowDiffReview((v) => !v)}
                  className="text-[11px] font-mono-code text-purple-600 hover:text-purple-700 hover:underline inline-flex items-center gap-1"
                >
                  <SparklesIcon className="w-3 h-3" />
                  <span>{showDiffReview ? "Hide Diff Review" : "AI Diff → Checks"}</span>
                </button>
                {form.subtasks.some((s) => s.done) && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        subtasks: prev.subtasks.filter((s) => !s.done),
                      }))
                    }
                    className="text-[11px] font-mono-code text-rose-600 hover:text-rose-700 hover:underline"
                  >
                    Clear done
                  </button>
                )}
              </div>
            </div>
            {showDiffReview && (
              <div className="p-2.5 rounded-lg bg-purple-50/70 border border-purple-200 space-y-2">
                <textarea
                  rows={3}
                  value={diffInput}
                  onChange={(e) => {
                    setDiffInput(e.target.value);
                    if (diffReviewError) setDiffReviewError("");
                  }}
                  placeholder="Paste `git diff` or changed code here to auto-generate AI review checks..."
                  className="w-full bg-white border border-purple-200 rounded-lg px-2.5 py-1.5 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-purple-500 resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono-code text-purple-700">
                    Generates 3–5 targeted review checks into Subtasks
                  </span>
                  <button
                    type="button"
                    onClick={handleReviewDiff}
                    disabled={diffReviewLoading || !diffInput.trim()}
                    className="px-2.5 py-1 rounded-md bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-mono-code disabled:opacity-40"
                  >
                    {diffReviewLoading ? "Reviewing..." : "Generate Checks"}
                  </button>
                </div>
                {diffReviewError && (
                  <p className="text-[11px] font-mono-code text-rose-600">{diffReviewError}</p>
                )}
                {diffReviewResult && (
                  <div className="text-[11px] bg-white border border-purple-200 rounded-md p-2 space-y-1">
                    <span className="inline-block px-1.5 py-0.5 rounded font-mono-code uppercase text-[10px] font-semibold bg-zinc-100 text-zinc-800 mr-2">
                      Risk: {diffReviewResult.risk}
                    </span>
                    <span className="text-zinc-700">{diffReviewResult.summary}</span>
                  </div>
                )}
              </div>
            )}
            {form.subtasks.length > 0 && (
              <div className="space-y-1">
                {form.subtasks.map((sub, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 flex-1 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(sub.done)}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            subtasks: prev.subtasks.map((s, i) =>
                              i === idx ? { ...s, done: !s.done } : s,
                            ),
                          }))
                        }
                        className="accent-emerald-600"
                      />
                      <span className={`truncate ${sub.done ? "line-through text-zinc-400" : "text-zinc-800"}`}>
                        {sub.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          subtasks: prev.subtasks.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <XIcon className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={newSubtaskText}
                onChange={(e) => setNewSubtaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newSubtaskText.trim()) {
                    e.preventDefault();
                    setForm((prev) => ({
                      ...prev,
                      subtasks: [...prev.subtasks, { text: newSubtaskText.trim(), done: false }],
                    }));
                    setNewSubtaskText("");
                  }
                }}
                placeholder="Add subtask step..."
                className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                disabled={!newSubtaskText.trim()}
                onClick={() => {
                  if (!newSubtaskText.trim()) return;
                  setForm((prev) => ({
                    ...prev,
                    subtasks: [...prev.subtasks, { text: newSubtaskText.trim(), done: false }],
                  }));
                  setNewSubtaskText("");
                }}
                className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-xs font-mono-code disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Due date"
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              className="w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            {form.dueDate && (
              <button
                type="button"
                aria-label="Clear due date"
                onClick={() => setForm({ ...form, dueDate: "" })}
                className="text-xs text-rose-600 hover:text-rose-700 font-mono-code px-2"
              >
                Clear
              </button>
            )}
          </div>

          <select
            value={form.estimate || ""}
            onChange={(e) => setForm({ ...form, estimate: e.target.value })}
            className="w-full bg-[var(--bg-primary)] border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          >
            <option value="">No estimate</option>
            <option value="30m">30 minutes</option>
            <option value="1h">1 hour</option>
            <option value="2h">2 hours</option>
            <option value="4h">4 hours</option>
            <option value="1d">1 day</option>
          </select>
          <div className="flex items-center gap-1.5 border-t border-[var(--border-primary)] pt-3 mt-2">
            <span className="text-xs text-[var(--text-secondary)] mr-1">
              Reactions:
            </span>
            {REACTIONS.map((item) => {
              const Icon = item.icon;
              const reaction = task?.reactions?.find((r) => r.emoji === item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleReact(item.id)}
                  title={item.label}
                  className="text-xs px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-200 text-zinc-700 flex items-center gap-1.5 transition"
                >
                  <Icon className="w-3.5 h-3.5 text-zinc-500" />
                  {reaction?.count ? <span className="font-mono-code text-[11px] font-semibold">{reaction.count}</span> : null}
                </button>
              );
            })}
          </div>
          {task && showQR && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
              <QRCodeSVG value={taskShareUrl} size={160} />
              <p className="text-xs text-zinc-600">Scan to open task</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-zinc-200 bg-zinc-50">
          <div className="flex items-center gap-1">
            {task && (
              <button
                type="button"
                onClick={handleExportJSON}
                title="Export as JSON"
                className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-lg transition"
              >
                <DownloadIcon className="w-3.5 h-3.5" />
              </button>
            )}
            {task && (
              <button
                type="button"
                onClick={handleExportMD}
                title="Export as Markdown"
                className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-lg transition"
              >
                <CodeIcon className="w-3.5 h-3.5" />
              </button>
            )}
            {task && (
              <button
                onClick={handleDuplicate}
                disabled={duplicating || !form.title.trim()}
                title="Duplicate task"
                className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-lg transition disabled:opacity-40"
              >
                <CopyIcon className="w-3.5 h-3.5" />
              </button>
            )}
            {task && (
              <button
                type="button"
                onClick={() => setShowQR((value) => !value)}
                title={showQR ? "Hide QR code" : "Show QR code"}
                className={`p-1.5 rounded-lg transition ${showQR ? "bg-blue-50 text-blue-600" : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70"}`}
              >
                <QrCodeIcon className="w-3.5 h-3.5" />
              </button>
            )}
            {task && (
              <button
                onClick={async () => {
                  await copyText(taskShareUrl);
                  toast.success(
                    isPublicShared
                      ? "Public Repro Link copied to clipboard"
                      : "Share link copied to clipboard",
                  );
                }}
                title="Copy share link"
                className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-lg transition"
              >
                <ExternalLinkIcon className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={!form.title.trim()}
              title={saved ? "Saved template!" : "Save as reusable template"}
              className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-lg transition disabled:opacity-40"
            >
              {saved ? <CheckIcon className="w-3.5 h-3.5 text-emerald-600" /> : <PinIcon className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center flex-wrap justify-end gap-2">
            <button
              onClick={handleClose}
              className="shrink-0 whitespace-nowrap px-3 py-1.5 text-xs text-zinc-600 hover:text-zinc-900 transition font-mono-code"
            >
              Cancel
            </button>
            {confirmDelete ? (
              <div className="shrink-0 flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1">
                <span className="text-xs text-rose-700 whitespace-nowrap font-mono-code">
                  Delete task?
                </span>
                <button
                  onClick={async () => {
                    await deleteTask(task._id);
                    onClose();
                  }}
                  className="text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 px-2 py-0.5 rounded transition whitespace-nowrap font-mono-code"
                >
                  Confirm Delete
                </button>
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-zinc-600 hover:text-zinc-900 px-1 py-0.5 rounded transition whitespace-nowrap font-mono-code"
                >
                  Cancel
                </button>
              </div>
            ) : (
              mode === "edit" && (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="shrink-0 whitespace-nowrap px-3 py-1.5 text-xs text-rose-600 hover:text-rose-700 transition font-mono-code"
                >
                  Delete
                </button>
              )
            )}
            <button
              onClick={handleSave}
              disabled={
                loading || !form.title.trim() || isDuplicate || invalidSessionUrl
              }
              className="btn-tactile shrink-0 whitespace-nowrap px-4 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium disabled:opacity-40 shadow-sm shadow-blue-500/20 font-mono-code"
            >
              {loading
                ? "Saving..."
                : mode === "create"
                  ? "Create Task"
                  : "Save Changes"}
            </button>
          </div>
        </div>
      </div>

      {confirmClose && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-50">
          <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-xl p-6 max-w-sm shadow-2xl">
            <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-2">
              Unsaved Changes
            </h3>
            <p className="text-sm text-[var(--text-secondary)] mb-4">
              You have unsaved changes. Are you sure you want to discard them?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmClose(false)}
                className="px-4 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              >
                Keep Editing
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm bg-red-600 hover:bg-red-500 text-white rounded-lg font-medium transition"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TaskModal;
