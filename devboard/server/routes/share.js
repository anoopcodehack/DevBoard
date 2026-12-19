const crypto = require("crypto");
const express = require("express");
const router = express.Router();
const Task = require("../models/Task");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const { emitToTaskUsers } = require("../utils/taskRoom");

const resolveFrontendBase = (req) => {
  const configured = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean)[0];
  const origin = req.get("origin")?.trim()?.replace(/\/+$/, "");
  return configured || origin || "https://dev-board-kappa.vercel.app";
};

const escapeXml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const buildVelocityStats = (tasks) => {
  const completed = tasks.filter((t) => t.status === "done");
  const level = Math.floor((completed.length * 25) / 50) + 1;
  const countsByDate = {};
  for (const t of completed) {
    const dt = t.updatedAt || t.createdAt;
    if (!dt) continue;
    const key = new Date(dt).toISOString().slice(0, 10);
    countsByDate[key] = (countsByDate[key] || 0) + 1;
  }

  // Last 14 days activity sparkline & streak
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, count: countsByDate[key] || 0 });
  }

  let streak = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (days[i].count > 0) streak += 1;
    else if (i < days.length - 1) break;
  }

  return {
    totalTasks: tasks.length,
    completedCount: completed.length,
    inProgressCount: tasks.filter((t) => t.status === "inprogress").length,
    level,
    streak,
    recentDays: days,
  };
};

// GET /api/share/status — protected: check whether public board sharing & bug intake are active
router.get("/status", protect, async (req, res) => {
  try {
    const token = req.user?.shareToken || null;
    res.json({
      token,
      intakeEnabled: Boolean(req.user?.shareIntakeEnabled),
      url: token ? `${resolveFrontendBase(req)}/share/board/${token}` : null,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/share/enable — protected: generate token and save to user
router.post("/enable", protect, async (req, res) => {
  try {
    const token = req.user?.shareToken || crypto.randomBytes(16).toString("hex");
    await User.findByIdAndUpdate(req.user._id, { shareToken: token });
    res.json({
      token,
      intakeEnabled: Boolean(req.user?.shareIntakeEnabled),
      url: `${resolveFrontendBase(req)}/share/board/${token}`,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/share/intake-toggle — protected: enable or disable public bug intake on shared board
router.post("/intake-toggle", protect, async (req, res) => {
  try {
    const enabled =
      typeof req.body?.enabled === "boolean"
        ? req.body.enabled
        : !Boolean(req.user?.shareIntakeEnabled);
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { shareIntakeEnabled: enabled },
      { new: true },
    ).select("shareToken shareIntakeEnabled");

    res.json({
      token: updated?.shareToken || null,
      intakeEnabled: Boolean(updated?.shareIntakeEnabled),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/share/disable — protected: clear token and turn off intake
router.delete("/disable", protect, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      shareToken: null,
      shareIntakeEnabled: false,
    });
    res.json({ message: "Sharing disabled" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/share/badge/:token.svg — public embeddable GitHub README SVG Velocity Badge
router.get("/badge/:tokenFile", async (req, res) => {
  try {
    const token = String(req.params.tokenFile || "")
      .replace(/\.svg$/i, "")
      .trim();
    const user = await User.findOne({ shareToken: token }).select("name");
    if (!user) {
      return res.status(404).type("image/svg+xml").send(
        `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="44"><rect width="260" height="44" rx="8" fill="#18181b"/><text x="14" y="27" fill="#a1a1aa" font-family="monospace" font-size="12">DevBoard · badge unavailable</text></svg>`,
      );
    }

    const tasks = await Task.find({
      $or: [{ owner: user._id }, { assignee: user._id }],
    })
      .select("status createdAt updatedAt")
      .lean();
    const stats = buildVelocityStats(tasks);
    const ownerName = escapeXml(String(user.name || "Developer").slice(0, 22));
    const metric = `${stats.completedCount} shipped · Lv.${stats.level}`;

    const squares = stats.recentDays
      .map((d, idx) => {
        const fill =
          d.count === 0
            ? "#27272a"
            : d.count === 1
              ? "#065f46"
              : d.count <= 3
                ? "#10b981"
                : "#34d399";
        return `<rect x="${242 + idx * 10}" y="19" width="7" height="14" rx="2" fill="${fill}" />`;
      })
      .join("");

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="396" height="52" role="img" aria-label="DevBoard Velocity">
  <rect width="396" height="52" rx="10" fill="#090a0e" stroke="#27272a" />
  <rect x="14" y="14" width="6" height="24" rx="2" fill="#3b82f6" />
  <text x="28" y="23" fill="#ffffff" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" font-weight="700">DEVBOARD · ${ownerName}</text>
  <text x="28" y="39" fill="#a1a1aa" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10">${escapeXml(metric)}${stats.streak > 0 ? ` · ${stats.streak}d active` : ""}</text>
  ${squares}
</svg>`;

    res.setHeader("Cache-Control", "no-cache, max-age=0");
    return res.type("image/svg+xml").send(svg);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/share/:token/intake — public bug submission into owner's backlog when enabled
router.post("/:token/intake", async (req, res) => {
  try {
    const token = String(req.params.token || "").trim();
    const user = await User.findOne({ shareToken: token }).select("_id name shareIntakeEnabled");
    if (!user || !user.shareIntakeEnabled) {
      return res.status(403).json({ message: "Public bug intake is not enabled for this board" });
    }

    const rawTitle = String(req.body?.title || "").trim();
    const errorLog = String(req.body?.errorLog || "").trim().slice(0, 4000);
    const details = String(req.body?.description || "").trim().slice(0, 1200);
    const reporter = String(req.body?.reporterName || "").trim().slice(0, 60);
    const pageUrl = String(req.body?.url || "").trim().slice(0, 300);

    if (!rawTitle && !errorLog) {
      return res.status(400).json({ message: "Please provide a bug title or error log" });
    }

    const headline = rawTitle || errorLog.split(/\r?\n/)[0].slice(0, 100) || "Public Bug Report";
    const descLines = [];
    if (reporter) descLines.push(`Reported by: ${reporter}`);
    if (pageUrl) descLines.push(`Page: ${pageUrl}`);
    if (details) descLines.push("", details);

    const snippets = errorLog
      ? [{ language: "javascript", code: errorLog }]
      : [];

    const created = await Task.create({
      owner: user._id,
      title: headline.slice(0, 100),
      description: descLines.join("\n").trim().slice(0, 500),
      status: "backlog",
      priority: errorLog ? "high" : "medium",
      tags: Task.sanitizeTags(["bug", "public-intake"]),
      snippets,
      subtasks: [
        { text: "Reproduce submitted issue", done: false },
        { text: "Verify fix against reported environment", done: false },
      ],
      activity: [
        {
          action: reporter
            ? `submitted publicly by ${reporter}`
            : "submitted via public intake",
        },
      ],
    });

    await created.populate("assignee", "name email avatar");
    emitToTaskUsers(req.app, created, "task:created", created);
    emitToTaskUsers(req.app, created, "activity:new", {
      id: `${Date.now()}-${Math.random()}`,
      action: "submitted bug via intake",
      taskTitle: created.title,
      userName: reporter || "External tester",
      timestamp: new Date().toISOString(),
    });

    return res.status(201).json({
      ok: true,
      id: created._id,
      ref: `#DB-${String(created._id).slice(-4)}`,
      title: created.title,
    });
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// GET /api/share/:token — public: no auth middleware
router.get("/:token", async (req, res) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token) return res.status(404).json({ message: "Not found" });

    const user = await User.findOne({ shareToken: token }).select(
      "name shareIntakeEnabled headline bio college branch graduationYear skills githubUsername leetcodeUsername linkedinUrl portfolioUrl"
    );
    if (!user) return res.status(404).json({ message: "Not found" });

    const tasks = await Task.find({
      $or: [{ owner: user._id }, { assignee: user._id }],
    })
      .select("title status priority tags taskType pattern complexity createdAt updatedAt")
      .sort("order")
      .lean();

    const stats = buildVelocityStats(tasks);
    const dsaSolved = tasks.filter(
      (t) => (t.taskType === "dsa" || (t.tags || []).includes("dsa")) && ["done", "completed"].includes(t.status)
    ).length;

    res.json({
      owner: user.name,
      profile: {
        headline: user.headline || "",
        bio: user.bio || "",
        college: user.college || "",
        branch: user.branch || "",
        graduationYear: user.graduationYear || "",
        skills: Array.isArray(user.skills) ? user.skills : [],
        githubUsername: user.githubUsername || "",
        leetcodeUsername: user.leetcodeUsername || "",
        linkedinUrl: user.linkedinUrl || "",
        portfolioUrl: user.portfolioUrl || "",
      },
      intakeEnabled: Boolean(user.shareIntakeEnabled),
      stats: { ...stats, dsaSolved },
      tasks,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;