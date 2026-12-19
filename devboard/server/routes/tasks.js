const crypto = require("crypto");
const express = require("express");
const router = express.Router();
const Task = require("../models/Task");
const Project = require("../models/Project");
const { protect } = require("../middleware/auth");
const { validateBody, taskCreateSchema } = require("../middleware/validate");
const { canAccessTask, emitToTaskUsers } = require("../utils/taskRoom");
const { STUDENT_STARTER_PACKS } = require("../utils/studentPacks");

const getMemberProjectIds = async (userId) => {
  const projects = await Project.find({
    $or: [{ owner: userId }, { "members.user": userId }],
  })
    .select("_id")
    .lean();
  return projects.map((p) => p._id);
};

/** Best-effort outgoing webhook POST (Zapier / n8n / custom tools). */
const fireWebhook = async (url, payload) => {
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error("Webhook failed:", err.message);
  }
};

/** Broadcast a team activity event strictly to authorized task participants. */
const broadcastActivity = (req, task, action, taskTitle) => {
  emitToTaskUsers(req.app, task, "activity:new", {
    id: `${Date.now()}-${Math.random()}`,
    action,
    taskTitle: taskTitle || "Untitled task",
    userName: req.user?.name || "A teammate",
    timestamp: new Date().toISOString(),
  });
};

// GET /api/tasks — get all tasks belonging to the signed-in user's personal or shared workspaces
router.get("/", protect, async (req, res) => {
  try {
    const projectIds = await getMemberProjectIds(req.user._id);
    const filter = projectIds.length
      ? {
          $or: [
            { owner: req.user._id },
            { assignee: req.user._id },
            { project: { $in: projectIds } },
          ],
        }
      : { $or: [{ owner: req.user._id }, { assignee: req.user._id }] };

    const tasks = await Task.find(filter)
      .populate("assignee", "name email avatar")
      .populate("assigneeHistory.user", "name email avatar")
      .sort("order");
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/tasks/public/:shareId — unauthenticated read-only shared Repro Card
router.get("/public/:shareId", async (req, res) => {
  try {
    const shareId = String(req.params.shareId || "").trim();
    if (!shareId || !/^[a-f0-9]{12,32}$/i.test(shareId)) {
      return res.status(404).json({ message: "Shared card not found" });
    }

    const task = await Task.findOne({ shareId, isPublic: true })
      .populate("owner", "name")
      .lean();
    if (!task) {
      return res.status(404).json({ message: "Shared card not found or sharing is disabled" });
    }

    // Strictly return safe public repro fields (never emails, webhooks, tokens, or notes)
    return res.json({
      _id: task._id,
      shareId: task.shareId,
      title: task.title,
      description: task.description || "",
      status: task.status,
      priority: task.priority,
      tags: Array.isArray(task.tags) ? task.tags : [],
      snippets: Array.isArray(task.snippets) ? task.snippets : [],
      subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
      authorName: task.owner?.name || "DevBoard Developer",
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/tasks/pause — save "where I left off" context snapshot on an existing or new task
router.post("/pause", protect, async (req, res) => {
  try {
    const {
      taskId,
      title,
      branch = "",
      repo = "",
      dirtyFiles = [],
      lastError = "",
      nextStep = "",
    } = req.body || {};

    const snapshot = {
      branch: String(branch || "").trim().slice(0, 120),
      repo: String(repo || "").trim().slice(0, 120),
      dirtyFiles: Array.isArray(dirtyFiles)
        ? dirtyFiles
            .map((f) => String(f || "").trim())
            .filter(Boolean)
            .slice(0, 20)
        : [],
      lastError: String(lastError || "").trim().slice(0, 2000),
      nextStep: String(nextStep || "").trim().slice(0, 300),
      pausedAt: new Date(),
    };

    let task = null;
    if (taskId) {
      const candidate = await Task.findById(taskId);
      if (candidate && (await canAccessTask(candidate, req.user._id))) {
        task = candidate;
      }
    }

    if (!task) {
      task = await Task.findOne({
        $or: [{ owner: req.user._id }, { assignee: req.user._id }],
        status: "inprogress",
      }).sort({ updatedAt: -1 });
    }

    if (!task) {
      const fallbackTitle =
        String(title || "").trim() ||
        (snapshot.nextStep
          ? `WIP: ${snapshot.nextStep}`
          : snapshot.branch
            ? `WIP on ${snapshot.branch}`
            : "Paused coding session");
      task = await Task.create({
        owner: req.user._id,
        title: fallbackTitle.slice(0, 120),
        status: "inprogress",
        priority: "high",
        tags: Task.sanitizeTags(["resume", snapshot.branch ? "git" : ""].filter(Boolean)),
        contextSnapshot: snapshot,
        activity: [{ action: "paused with context snapshot" }],
      });
      await task.populate("assignee", "name email avatar");
      emitToTaskUsers(req.app, task, "task:created", task);
      broadcastActivity(req, task, "paused", task.title);
      return res.status(201).json(task);
    }

    task.contextSnapshot = snapshot;
    if (task.status === "backlog") {
      task.previousStatus = task.status;
      task.status = "inprogress";
    }
    task.activity.push({
      action: snapshot.nextStep
        ? `paused: ${snapshot.nextStep}`
        : "paused with context snapshot",
    });
    await task.save();
    await task.populate("assignee", "name email avatar");
    await task.populate("assigneeHistory.user", "name email avatar");
    emitToTaskUsers(req.app, task, "task:updated", task);
    broadcastActivity(req, task, "paused", task.title);
    return res.json(task);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// GET /api/tasks/resume/latest — fetch the most recently paused task with context snapshot
router.get("/resume/latest", protect, async (req, res) => {
  try {
    const task = await Task.findOne({
      $or: [{ owner: req.user._id }, { assignee: req.user._id }],
      "contextSnapshot.pausedAt": { $ne: null },
      status: { $ne: "done" },
    })
      .sort({ "contextSnapshot.pausedAt": -1 })
      .populate("assignee", "name email avatar")
      .populate("assigneeHistory.user", "name email avatar");

    return res.json(task || null);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// GET /api/tasks/:id — get one task and record the viewer once
router.get("/:id", protect, async (req, res) => {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing || !(await canAccessTask(existing, req.user._id))) {
      return res.status(404).json({ message: "Task not found" });
    }

    let task = await Task.findOneAndUpdate(
      { _id: req.params.id, seenBy: { $ne: req.user._id } },
      { $addToSet: { seenBy: req.user._id } },
      { new: true, timestamps: false },
    );
    const viewerWasAdded = Boolean(task);

    if (!task) task = existing;

    await task.populate("assignee", "name email avatar");
    await task.populate("assigneeHistory.user", "name email avatar");

    if (viewerWasAdded) {
      emitToTaskUsers(req.app, task, "task:updated", task);
    }

    res.json(task);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/tasks/starter-pack — install an engineering student starter workspace & cards
router.post("/starter-pack", protect, async (req, res) => {
  try {
    const packId = String(req.body?.packId || "").trim().toLowerCase();
    const pack = STUDENT_STARTER_PACKS[packId];
    if (!pack) {
      return res.status(400).json({ message: "Unknown starter pack" });
    }

    let project = await Project.findOne({
      owner: req.user._id,
      name: pack.projectName,
    });
    let createdProject = false;
    if (!project) {
      project = await Project.create({
        name: pack.projectName,
        description: `${pack.name} workspace`,
        color: pack.projectColor,
        owner: req.user._id,
        members: [{ user: req.user._id, role: "owner" }],
        inviteCode: crypto.randomBytes(6).toString("hex"),
      });
      createdProject = true;
    }

    const specs = pack.tasks();
    const createdTasks = [];
    for (let i = 0; i < specs.length; i += 1) {
      const spec = specs[i];
      const task = await Task.create({
        ...spec,
        owner: req.user._id,
        project: project._id,
        order: i,
        tags: Task.sanitizeTags(spec.tags),
        activity: [{ action: `installed from ${pack.name} pack` }],
      });
      await task.populate("assignee", "name email avatar");
      emitToTaskUsers(req.app, task, "task:created", task);
      createdTasks.push(task);
    }

    return res.status(201).json({
      pack: { id: pack.id, name: pack.name },
      project,
      createdProject,
      tasks: createdTasks,
    });
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// POST /api/tasks — create task
router.post("/", protect, validateBody(taskCreateSchema), async (req, res) => {
  try {
    const taskData = { ...req.body };
    delete taskData.seenBy;
    delete taskData.owner;
    delete taskData.isPublic;
    delete taskData.shareId;
    if (taskData.project) {
      const hasProj = await Project.exists({
        _id: taskData.project,
        $or: [{ owner: req.user._id }, { "members.user": req.user._id }],
      });
      if (!hasProj) {
        return res.status(403).json({ message: "You do not have access to this project workspace" });
      }
    } else {
      taskData.project = null;
    }
    const task = await Task.create({
      ...taskData,
      owner: req.user._id,
      tags: Task.sanitizeTags(req.body.tags),
    });
    await task.populate("assignee", "name email avatar");
    emitToTaskUsers(req.app, task, "task:created", task);
    broadcastActivity(req, task, "created", task.title);
    res.status(201).json(task);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT /api/tasks/:id — update task (status, content, etc.)
router.put("/:id", protect, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task || !(await canAccessTask(task, req.user._id))) {
      return res.status(404).json({ message: "Task not found" });
    }

    // Track assignee history if assignee changes
    if (
      req.body.assignee &&
      task.assignee &&
      req.body.assignee !== task.assignee.toString()
    ) {
      if (!task.assigneeHistory) {
        task.assigneeHistory = [];
      }
      task.assigneeHistory.push({
        user: task.assignee,
        assignedAt: new Date(),
      });
    }

    // Keep the old title when it is replaced by a different one
    if (
      typeof req.body.title === "string" &&
      req.body.title.trim() &&
      req.body.title.trim() !== task.title
    ) {
      task.titleHistory.push({ title: task.title, changedAt: new Date() });
    }

    const statusChanged = req.body.status && req.body.status !== task.status;
    const previousStatus = task.status;
    if (statusChanged) {
      task.activity.push({
        action: `status changed to ${req.body.status}`,
      });
    }

    const updates = { ...req.body };
    delete updates.seenBy;
    delete updates.owner;
    delete updates.isPublic;
    delete updates.shareId;
    delete updates.previousStatus;
    delete updates.titleHistory;
    Object.assign(task, updates);
    if (statusChanged) task.previousStatus = previousStatus;
    if (req.body.tags !== undefined) {
      task.tags = Task.sanitizeTags(req.body.tags);
    }

    await task.save();
    await task.populate("assignee", "name email avatar");
    await task.populate("assigneeHistory.user", "name email avatar");

    // Broadcast strictly to this task's authorized participants
    emitToTaskUsers(req.app, task, "task:updated", task);

    // Live activity for the navbar ticker
    broadcastActivity(
      req,
      task,
      statusChanged ? `moved to ${task.status}` : "updated",
      task.title,
    );

    // Outgoing webhook: never block the response on it
    if (req.user.webhookUrl) {
      fireWebhook(req.user.webhookUrl, {
        event: "task.updated",
        task,
        timestamp: new Date().toISOString(),
      });
    }

    res.json(task);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});



// DELETE /api/tasks/:id — delete task
router.delete("/:id", protect, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task || !(await canAccessTask(task, req.user._id))) {
      return res.status(404).json({ message: "Task not found" });
    }
    await Task.findByIdAndDelete(req.params.id);
    // A deleted task can't block anything anymore
    await Task.updateMany(
      { blockedBy: task._id },
      { $pull: { blockedBy: task._id } },
    );
    emitToTaskUsers(req.app, task, "task:deleted", { _id: task._id });
    broadcastActivity(req, task, "deleted", task.title);
    res.json({ message: "Task deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/tasks/:id/snippets — add code snippet to task
router.post("/:id/snippets", protect, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task || !(await canAccessTask(task, req.user._id))) {
      return res.status(404).json({ message: "Task not found" });
    }
    task.snippets.push(req.body);
    await task.save();
    emitToTaskUsers(req.app, task, "task:updated", task);
    res.status(201).json(task);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PATCH /api/tasks/:id/pomodoro — increment pomodoro count
router.patch("/:id/pomodoro", protect, async (req, res) => {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing || !(await canAccessTask(existing, req.user._id))) {
      return res.status(404).json({ message: "Task not found" });
    }
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      { $inc: { pomodoroCount: 1 } },
      { new: true },
    );
    emitToTaskUsers(req.app, task, "task:updated", task);
    res.json(task);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/tasks/:id/share — enable or disable public read-only Repro link
router.post("/:id/share", protect, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task || !(await canAccessTask(task, req.user._id))) {
      return res.status(404).json({ message: "Task not found" });
    }

    const nextPublic =
      typeof req.body?.enabled === "boolean" ? req.body.enabled : !task.isPublic;
    task.isPublic = nextPublic;
    if (nextPublic && !task.shareId) {
      task.shareId = crypto.randomBytes(8).toString("hex");
    }

    await task.save();
    await task.populate("assignee", "name email avatar");
    await task.populate("assigneeHistory.user", "name email avatar");
    emitToTaskUsers(req.app, task, "task:updated", task);

    res.json({
      isPublic: task.isPublic,
      shareId: task.shareId,
      task,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/tasks/clone/:shareId — clone a public Repro Card into signed-in user's board
router.post("/clone/:shareId", protect, async (req, res) => {
  try {
    const shareId = String(req.params.shareId || "").trim();
    if (!shareId || !/^[a-f0-9]{12,32}$/i.test(shareId)) {
      return res.status(404).json({ message: "Shared card not found" });
    }

    const source = await Task.findOne({ shareId, isPublic: true }).lean();
    if (!source) {
      return res.status(404).json({ message: "Shared card not found or sharing is disabled" });
    }

    const cloned = await Task.create({
      owner: req.user._id,
      title: source.title,
      description: source.description || "",
      status: "backlog",
      priority: source.priority || "medium",
      tags: Task.sanitizeTags([...(source.tags || []), "cloned"]),
      snippets: (source.snippets || []).map(({ language, code }) => ({
        language: language || "javascript",
        code,
      })),
      subtasks: (source.subtasks || []).map(({ text }) => ({
        text,
        done: false,
      })),
    });

    await cloned.populate("assignee", "name email avatar");
    emitToTaskUsers(req.app, cloned, "task:created", cloned);
    broadcastActivity(req, cloned, "cloned", cloned.title);

    res.status(201).json(cloned);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;