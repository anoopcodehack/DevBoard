const crypto = require("crypto");
const express = require("express");
const router = express.Router();
const Project = require("../models/Project");
const Task = require("../models/Task");
const { protect } = require("../middleware/auth");
const { validateBody, projectCreateSchema } = require("../middleware/validate");

// GET /api/projects — list all workspaces the user owns or belongs to
router.get("/", protect, async (req, res) => {
  try {
    const projects = await Project.find({
      $or: [{ owner: req.user._id }, { "members.user": req.user._id }],
    })
      .populate("owner", "name email")
      .populate("members.user", "name email")
      .sort({ createdAt: 1 });
    res.json(projects);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/projects — create a shared project workspace
router.post("/", protect, validateBody(projectCreateSchema), async (req, res) => {
  try {
    const { name, description = "", color = "#3b82f6" } = req.validatedBody;
    const project = await Project.create({
      name,
      description,
      color,
      owner: req.user._id,
      members: [{ user: req.user._id, role: "owner" }],
    });
    await project.populate("owner", "name email");
    await project.populate("members.user", "name email");

    const io = req.app?.get?.("io");
    if (io) {
      io.in(`user:${req.user._id}`).socketsJoin(`project:${project._id}`);
    }
    res.status(201).json(project);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/projects/invite/:inviteCode — public preview of a project workspace
router.get("/invite/:inviteCode", async (req, res) => {
  try {
    const code = String(req.params.inviteCode || "").trim();
    if (!code) return res.status(404).json({ message: "Invite not found" });
    const project = await Project.findOne({ inviteCode: code })
      .populate("owner", "name")
      .lean();
    if (!project) return res.status(404).json({ message: "Invite link not found" });
    res.json({
      _id: project._id,
      name: project.name,
      description: project.description || "",
      color: project.color || "#3b82f6",
      ownerName: project.owner?.name || "DevBoard Member",
      memberCount: Array.isArray(project.members) ? project.members.length : 1,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/projects/join/:inviteCode — join workspace via invite code
router.post("/join/:inviteCode", protect, async (req, res) => {
  try {
    const code = String(req.params.inviteCode || "").trim();
    const project = await Project.findOne({ inviteCode: code });
    if (!project) return res.status(404).json({ message: "Invalid or expired invite link" });

    const uid = String(req.user._id);
    const already =
      String(project.owner) === uid ||
      project.members.some((m) => String(m.user) === uid);

    if (!already) {
      project.members.push({ user: req.user._id, role: "member" });
      await project.save();
    }

    await project.populate("owner", "name email");
    await project.populate("members.user", "name email");

    const io = req.app?.get?.("io");
    if (io) {
      io.in(`user:${uid}`).socketsJoin(`project:${project._id}`);
    }
    res.json(project);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/projects/:id/rotate-invite — owner regenerates invite link
router.post("/:id/rotate-invite", protect, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project || String(project.owner) !== String(req.user._id)) {
      return res.status(404).json({ message: "Project not found" });
    }
    project.inviteCode = crypto.randomBytes(6).toString("hex");
    await project.save();
    res.json({ inviteCode: project.inviteCode });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /api/projects/:id — owner deletes project (keeps tasks in personal board)
router.delete("/:id", protect, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project || String(project.owner) !== String(req.user._id)) {
      return res.status(404).json({ message: "Project not found" });
    }
    await Task.updateMany({ project: project._id }, { $set: { project: null } });
    await Project.findByIdAndDelete(project._id);
    res.json({ message: "Project deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
