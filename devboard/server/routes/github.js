const express = require("express");
const crypto = require("crypto");
const router = express.Router();
const { protect } = require("../middleware/auth");
const Task = require("../models/Task");
const User = require("../models/User");
const { emitToTaskUsers } = require("../utils/taskRoom");

const verifyWebhookSignature = (rawBody, signature, secret) => {
  if (!Buffer.isBuffer(rawBody) || !/^sha256=[a-f0-9]{64}$/i.test(signature || "")) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest();
  const received = Buffer.from(signature.slice("sha256=".length), "hex");

  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
};

const STATUS_TRANSITION_RULES = [
  {
    status: "done",
    regex: /\b(?:fix|fixes|fixed|close|closes|closed|done|resolve|resolves)\s+#(?:DB-)?([a-f0-9]{4,24}|\d+)\b/gi,
  },
  {
    status: "review",
    regex: /\b(?:review|pr)\s+#(?:DB-)?([a-f0-9]{4,24}|\d+)\b/gi,
  },
  {
    status: "inprogress",
    regex: /\b(?:wip|start|doing)\s+#(?:DB-)?([a-f0-9]{4,24}|\d+)\b/gi,
  },
];

const extractTransitions = (text) => {
  if (typeof text !== "string" || !text.trim()) return [];
  const found = [];
  for (const rule of STATUS_TRANSITION_RULES) {
    rule.regex.lastIndex = 0;
    let match;
    while ((match = rule.regex.exec(text)) !== null) {
      found.push({ ref: match[1], status: rule.status });
    }
  }
  return found;
};

// In Pull Requests, mentioning #DB-xxxx (or keyword #123 / #id) transitions automatically
const extractPrRefs = (text) => {
  if (typeof text !== "string" || !text.trim()) return [];
  const refs = new Set();
  for (const item of extractTransitions(text)) {
    refs.add(item.ref);
  }
  const dbRegex = /#DB-([a-f0-9]{4,24})\b/gi;
  let match;
  while ((match = dbRegex.exec(text)) !== null) {
    refs.add(match[1]);
  }
  return [...refs];
};

const findTaskByRef = async (ref) => {
  if (!ref) return null;
  if (/^[a-f0-9]{24}$/i.test(ref)) {
    const exact = await Task.findById(ref);
    if (exact) return exact;
  }
  if (/^\d+$/.test(ref)) {
    const byIssue = await Task.findOne({ githubIssueNumber: Number(ref) });
    if (byIssue) return byIssue;
  }
  if (/^[a-f0-9]{4,23}$/i.test(ref)) {
    const suffix = ref.toLowerCase();
    const all = await Task.find({}, { _id: 1 }).lean();
    const hit = all.find((doc) => String(doc._id).toLowerCase().endsWith(suffix));
    if (hit) return Task.findById(hit._id);
  }
  return null;
};

const applyTaskTransition = async (req, task, targetStatus, sourceLabel, linkUrl) => {
  if (!task || task.status === targetStatus) return false;
  task.previousStatus = task.status;
  task.status = targetStatus;
  if (!task.githubIssueUrl && linkUrl) {
    task.githubIssueUrl = linkUrl;
  }
  task.activity.push({ action: `${sourceLabel} → ${targetStatus}` });
  await task.save();
  await task.populate("assignee", "name email avatar");
  await task.populate("assigneeHistory.user", "name email avatar");

  emitToTaskUsers(req.app, task, "task:updated", task);
  emitToTaskUsers(req.app, task, "activity:new", {
    id: `${Date.now()}-${Math.random()}`,
    action: `${sourceLabel} moved to ${targetStatus}`,
    taskTitle: task.title,
    userName: "GitHub",
    timestamp: new Date().toISOString(),
  });
  return true;
};

// POST /api/github/webhook - create tasks & auto-transition statuses from commits / PRs
router.post("/webhook", async (req, res) => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(503).json({ message: "GitHub webhook is not configured" });
  }

  if (!verifyWebhookSignature(req.rawBody, req.get("x-hub-signature-256"), secret)) {
    return res.status(401).json({ message: "Invalid GitHub webhook signature" });
  }

  const event = req.get("x-github-event");
  const repository = req.body.repository?.full_name;
  const repositoryPath =
    typeof repository === "string" && /^[^/]+\/[^/]+$/.test(repository)
      ? repository
      : null;

  if (event === "pull_request") {
    const pr = req.body?.pull_request;
    const action = req.body?.action;
    let targetStatus = null;
    if (action === "opened" || action === "reopened" || action === "ready_for_review") {
      targetStatus = "review";
    } else if (action === "closed" && pr?.merged === true) {
      targetStatus = "done";
    }
    if (!targetStatus || !pr) {
      return res.json({ ok: true, ignored: true });
    }

    const text = `${pr.title || ""}\n${pr.body || ""}`;
    const refs = extractPrRefs(text);
    let updated = 0;
    for (const ref of refs) {
      const task = await findTaskByRef(ref);
      const changed = await applyTaskTransition(
        req,
        task,
        targetStatus,
        `PR #${pr.number || ""}`,
        pr.html_url || "",
      );
      if (changed) updated += 1;
    }
    return res.json({ ok: true, updated });
  }

  if (event !== "push") {
    return res.json({ ok: true, ignored: true });
  }

  const commits = req.body?.commits;
  if (!Array.isArray(commits)) {
    return res.status(400).json({ message: "Invalid GitHub push payload" });
  }

  const candidateHandles = [
    req.body?.sender?.login,
    req.body?.repository?.owner?.login,
    req.body?.pusher?.name,
  ]
    .filter((v) => typeof v === "string" && v.trim())
    .map((v) => v.trim());

  const webhookOwner = candidateHandles.length
    ? await User.findOne({
        githubUsername: { $in: candidateHandles.map((h) => new RegExp(`^${h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")) },
      }).select("_id")
    : null;

  const seenShas = new Set();
  const taskCandidates = commits.flatMap((commit) => {
    if (typeof commit?.message !== "string" || typeof commit.id !== "string") {
      return [];
    }

    const sha = commit.id;
    const message = commit.message.trim();
    const taskMarker = /(?:^|\s)#(?:task|todo|urgent)\b/i;
    if (
      !/^[a-f0-9]{40,64}$/i.test(sha) ||
      seenShas.has(sha) ||
      !taskMarker.test(message)
    ) {
      return [];
    }
    seenShas.add(sha);

    const title = message
      .replace(/(?:^|\s)#(?:task|todo|urgent)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!title) return [];

    return [{
      sha,
      task: {
        ...(webhookOwner?._id ? { owner: webhookOwner._id } : {}),
        title,
        status: "backlog",
        priority: /(?:^|\s)#urgent\b/i.test(message) ? "high" : "medium",
        tags: ["git", "auto-created"],
        githubIssueUrl: repositoryPath
          ? `https://github.com/${repositoryPath}/commit/${sha}`
          : "",
        githubCommitSha: sha,
      },
    }];
  });

  try {
    const outcomes = await Promise.all(
      taskCandidates.map(async ({ sha, task }) => {
        try {
          const result = await Task.updateOne(
            { githubCommitSha: sha },
            { $setOnInsert: task },
            { upsert: true, timestamps: false },
          );
          return result.upsertedCount > 0 ? "created" : "duplicate";
        } catch (err) {
          if (err.code === 11000) return "duplicate";
          throw err;
        }
      }),
    );

    let transitioned = 0;
    for (const commit of commits) {
      if (typeof commit?.message !== "string") continue;
      const sha7 = typeof commit.id === "string" ? commit.id.slice(0, 7) : "commit";
      const commitUrl =
        repositoryPath && typeof commit.id === "string"
          ? `https://github.com/${repositoryPath}/commit/${commit.id}`
          : "";
      for (const item of extractTransitions(commit.message)) {
        const task = await findTaskByRef(item.ref);
        const changed = await applyTaskTransition(
          req,
          task,
          item.status,
          `git ${sha7}`,
          commitUrl,
        );
        if (changed) transitioned += 1;
      }
    }

    const created = outcomes.filter((outcome) => outcome === "created").length;
    res.json({
      ok: true,
      created,
      transitioned,
      duplicates: outcomes.length - created,
    });
  } catch (err) {
    console.error("GitHub webhook task creation failed:", err);
    res.status(500).json({ message: "Failed to create tasks from push" });
  }
});

// GET /api/github/issues?repo=owner/repo
// Fetches open issues from a GitHub repo and optionally imports them as tasks
router.get("/issues", protect, async (req, res) => {
  const { repo } = req.query;
  if (!repo) return res.status(400).json({ message: "repo query param required (owner/repo)" });

  try {
    const headers = {
      Accept: "application/vnd.github.v3+json",
    };
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `token ${process.env.GITHUB_TOKEN}`;
    }

    const response = await fetch(
      `https://api.github.com/repos/${repo}/issues?state=open`,
      { headers }
    );
    if (!response.ok) throw new Error("GitHub API error");
    const issues = await response.json();
    res.json(
      issues.map((i) => ({
        number: i.number,
        title: i.title,
        url: i.html_url,
        labels: i.labels.map((l) => l.name),
        body: i.body,
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/github/import — import a GitHub issue as a task
router.post("/import", protect, async (req, res) => {
  const { title, githubIssueUrl, githubIssueNumber, tags } = req.body;
  try {
    const task = await Task.create({
      owner: req.user._id,
      title,
      githubIssueUrl,
      githubIssueNumber,
      tags: Task.sanitizeTags(tags),
      status: "backlog",
    });
    emitToTaskUsers(req.app, task, "task:created", task);
    res.status(201).json(task);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
