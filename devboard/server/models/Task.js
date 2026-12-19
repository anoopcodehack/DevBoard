const mongoose = require("mongoose");

const snippetSchema = new mongoose.Schema({
  language: { type: String, default: "javascript" },
  code: { type: String, required: true },
});

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    notes: { type: String, default: "" },
    status: {
      type: String,
      trim: true,
      lowercase: true,
      default: "backlog",
    },
    // Column the task was in before its last status change
    previousStatus: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    labelColor: { type: String, default: "" },
    tags: [{ type: String }],
    snippets: [snippetSchema],
    githubIssueUrl: { type: String, default: "" },
    githubIssueNumber: { type: Number },
    githubCommitSha: { type: String, default: undefined },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    assigneeHistory: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        assignedAt: { type: Date, default: Date.now },
      },
    ],
    pairProgramming: {
      enabled: { type: Boolean, default: false },
      partner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      // Rendered as a link on the card, so only http(s) gets in: a
      // "javascript:" URL would run on click.
      sessionUrl: {
        type: String,
        default: "",
        trim: true,
        validate: {
          validator: (value) => !value || /^https?:\/\//i.test(value),
          message: "Session URL must start with http:// or https://",
        },
      },
    },
    // Earlier titles, oldest first; the current one stays in `title`
    titleHistory: [
      {
        title: String,
        changedAt: { type: Date, default: Date.now },
      },
    ],
    dueDate: { type: Date },
    taskType: {
      type: String,
      enum: ["general", "dsa", "lab", "exam"],
      default: "general",
    },
    pattern: { type: String, default: "", trim: true, maxlength: 80 },
    complexity: { type: String, default: "", trim: true, maxlength: 80 },
    problemUrl: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (value) => !value || /^https?:\/\//i.test(value),
        message: "Problem URL must start with http:// or https://",
      },
    },
    revisionAt: { type: Date, default: null },
    revisionIntervalDays: { type: Number, default: 0 },
    pomodoroCount: { type: Number, default: 0 },
    order: { type: Number, default: 0 },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project" },
    estimate: { type: String, default: '' },
    reactions: [{
      emoji: String,
      count: { type: Number, default: 1 },
      users: [{ type: mongoose.Schema.Types.ObjectId,
      ref: 'User' }]
    }],
    seenBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    activity: [
      {
        action: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
    // Tasks that have to be finished before this one
    blockedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "Task" }],
    subtasks: [
      {
        text: { type: String, required: true, trim: true },
        done: { type: Boolean, default: false },
      },
    ],
    isPublic: { type: Boolean, default: false },
    shareId: { type: String, default: undefined },
    contextSnapshot: {
      branch: { type: String, default: "", trim: true },
      repo: { type: String, default: "", trim: true },
      dirtyFiles: [{ type: String }],
      lastError: { type: String, default: "" },
      nextStep: { type: String, default: "", trim: true },
      pausedAt: { type: Date, default: null },
    },
  },
  { timestamps: true },
);

// GET /api/tasks returns every task sorted by order; without an index MongoDB
// sorts the whole collection in memory on each board load.
taskSchema.index({ order: 1 });
taskSchema.index({ owner: 1, order: 1 });
taskSchema.index({ owner: 1, "contextSnapshot.pausedAt": -1 });
taskSchema.index({ githubCommitSha: 1 }, { unique: true, sparse: true });
taskSchema.index({ shareId: 1 }, { unique: true, sparse: true });

// Normalize tags at the API boundary: trim whitespace, drop empties, dedupe.
// Tags arrive from the modal, GitHub import, and AI suggestions — whitespace
// differences must not create distinct tags (e.g. "react " vs "react").
const sanitizeTags = (tags) => {
  if (!Array.isArray(tags)) return [];
  return tags
    .filter((t) => typeof t === "string")
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
    .filter((t, i, arr) => arr.indexOf(t) === i);
};

module.exports = mongoose.model("Task", taskSchema);
module.exports.sanitizeTags = sanitizeTags;
