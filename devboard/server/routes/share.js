const crypto = require("crypto");
const express = require("express");
const router = express.Router();
const Task = require("../models/Task");
const User = require("../models/User");
const { protect } = require("../middleware/auth");

const resolveFrontendBase = (req) => {
  const configured = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean)[0];
  const origin = req.get("origin")?.trim()?.replace(/\/+$/, "");
  return configured || origin || "https://dev-board-kappa.vercel.app";
};

// GET /api/share/status — protected: check whether public board sharing is active
router.get("/status", protect, async (req, res) => {
  try {
    const token = req.user?.shareToken || null;
    res.json({
      token,
      url: token ? `${resolveFrontendBase(req)}/share/board/${token}` : null,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/share/enable — protected: generate token and save to user
router.post("/enable", protect, async (req, res) => {
  try {
    const token = crypto.randomBytes(16).toString("hex");
    await User.findByIdAndUpdate(req.user._id, { shareToken: token });
    res.json({
      token,
      url: `${resolveFrontendBase(req)}/share/board/${token}`,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/share/disable — protected: clear token
router.delete("/disable", protect, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { shareToken: null });
    res.json({ message: "Sharing disabled" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/share/:token — public: no auth middleware
router.get("/:token", async (req, res) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token) return res.status(404).json({ message: "Not found" });

    const user = await User.findOne({ shareToken: token }).select("name");
    if (!user) return res.status(404).json({ message: "Not found" });

    const tasks = await Task.find({
      $or: [{ owner: user._id }, { assignee: user._id }],
    })
      .select("title status priority tags createdAt")
      .sort("order")
      .lean();

    res.json({ owner: user.name, tasks });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;