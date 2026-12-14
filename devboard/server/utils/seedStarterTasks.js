const Task = require("../models/Task");

/**
 * Seeds 3 interactive onboarding tasks for a newly registered user
 * so their private workspace immediately showcases DevBoard's core features.
 */
const seedStarterTasks = async (userId) => {
  if (!userId) return;
  try {
    const starterTasks = [
      {
        owner: userId,
        title: "Try Live Snippet Runner (Click Run)",
        description:
          "Expand the attached JavaScript snippet and click Run to execute code safely in DevBoard's sandboxed iframe.",
        status: "inprogress",
        priority: "medium",
        tags: ["javascript", "snippet", "onboarding"],
        estimate: "30m",
        order: 0,
        snippets: [
          {
            language: "javascript",
            code: `const sprintPoints = [5, 8, 3, 13];\nconst total = sprintPoints.reduce((sum, n) => sum + n, 0);\nconsole.log("Velocity points:", total);\nconsole.log("DevBoard sandbox ready!");`,
          },
        ],
        subtasks: [
          { text: "Click the snippet bar below to expand", done: true },
          { text: "Press Run to see live console output", done: false },
        ],
      },
      {
        owner: userId,
        title: "Test Flow Mode & Subtasks Checklist",
        description:
          "Click Flow on this card (or Start Flow in Edit) for distraction-free focus + Pomodoro + automatic Standup logging. Tip: reference #DB-xxxx in commits to auto-move cards.",
        status: "backlog",
        priority: "high",
        tags: ["workflow", "focus"],
        estimate: "1h",
        order: 1,
        subtasks: [
          { text: "Click Flow to open Focus Mode", done: false },
          { text: "Check off a subtask step", done: false },
          { text: "Log session with Complete & Log to Standup", done: false },
        ],
      },
      {
        owner: userId,
        title: "Sample Stack Trace: Null token crash in auth middleware",
        description:
          "Example bug card created via New Task -> From Stack Trace. Paste any Node/React/Python error log to auto-fill bug cards like this.",
        status: "review",
        priority: "high",
        tags: ["bug", "auth"],
        estimate: "1h",
        order: 2,
        snippets: [
          {
            language: "javascript",
            code: `TypeError: Cannot read properties of undefined (reading 'userId')\n    at verifyToken (server/middleware/auth.js:24:15)`,
          },
        ],
        subtasks: [
          { text: "Inspect server/middleware/auth.js:24", done: true },
          { text: "Add null check before reading token payload", done: false },
        ],
      },
    ];

    await Task.insertMany(starterTasks);
  } catch (err) {
    console.warn("Starter task seed skipped:", err.message);
  }
};

module.exports = { seedStarterTasks };
