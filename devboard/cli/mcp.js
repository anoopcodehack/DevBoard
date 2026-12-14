#!/usr/bin/env node
/*
 * DevBoard MCP Server — zero-dependency Model Context Protocol server over stdio
 * for Cursor, Claude Code, Antigravity, Windsurf, and VS Code Copilot.
 *
 * Usage:
 *   DEVBOARD_TOKEN=db_live_xxx node cli/mcp.js
 *   (or configure in MCP client with command: "node", args: ["<path>/devboard/cli/mcp.js"])
 */
const readline = require("readline");
const { loadConfig, apiRequest, resolveTaskByRef } = require("./client");

const TOOLS = [
  {
    name: "list_tasks",
    description: "List tasks on the user's private DevBoard workspace, optionally filtered by status or priority.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["backlog", "inprogress", "review", "done"],
          description: "Filter by board column status",
        },
        priority: {
          type: "string",
          enum: ["low", "medium", "high"],
          description: "Filter by priority",
        },
      },
    },
  },
  {
    name: "get_task",
    description: "Fetch full details (description, code snippets, subtasks) for a DevBoard task by #DB-xxxx or full ID.",
    inputSchema: {
      type: "object",
      properties: {
        ref: {
          type: "string",
          description: "Task reference such as #DB-4f2a, 4f2a, or full Mongo ObjectId",
        },
      },
      required: ["ref"],
    },
  },
  {
    name: "create_task",
    description: "Create a new task card on DevBoard with optional priority, tags, code snippet, and subtasks.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short task title" },
        description: { type: "string", description: "Task description or error context" },
        status: { type: "string", enum: ["backlog", "inprogress", "review", "done"] },
        priority: { type: "string", enum: ["low", "medium", "high"] },
        tags: { type: "array", items: { type: "string" } },
        code: { type: "string", description: "Optional code snippet to attach" },
        language: { type: "string", description: "Snippet language (default javascript)" },
        subtasks: { type: "array", items: { type: "string" }, description: "Checklist item labels" },
      },
      required: ["title"],
    },
  },
  {
    name: "move_task_status",
    description: "Move an existing DevBoard task to backlog, inprogress, review, or done.",
    inputSchema: {
      type: "object",
      properties: {
        ref: { type: "string", description: "Task ref (#DB-xxxx or full ID)" },
        status: {
          type: "string",
          enum: ["backlog", "inprogress", "review", "done"],
        },
      },
      required: ["ref", "status"],
    },
  },
  {
    name: "toggle_subtask",
    description: "Mark a task's subtask step as completed or incomplete by 0-based index.",
    inputSchema: {
      type: "object",
      properties: {
        ref: { type: "string", description: "Task ref (#DB-xxxx or full ID)" },
        subtaskIndex: { type: "number", description: "0-based index of the subtask" },
        done: { type: "boolean", description: "Target checked state (optional, toggles if omitted)" },
      },
      required: ["ref", "subtaskIndex"],
    },
  },
];

async function executeTool(name, args = {}) {
  const config = loadConfig();

  if (name === "list_tasks") {
    const tasks = await apiRequest(config, "/api/v1/tasks");
    const filtered = tasks.filter((t) => {
      if (args.status && t.status !== args.status) return false;
      if (args.priority && t.priority !== args.priority) return false;
      return true;
    });
    const summary = filtered.map((t) => ({
      ref: `#DB-${String(t._id).slice(-4)}`,
      _id: t._id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      tags: t.tags || [],
      snippetsCount: t.snippets?.length || 0,
      subtasksDone: (t.subtasks || []).filter((s) => s.done).length,
      subtasksTotal: (t.subtasks || []).length,
    }));
    return JSON.stringify(summary, null, 2);
  }

  if (name === "get_task") {
    const task = await resolveTaskByRef(config, args.ref);
    return JSON.stringify(
      {
        ref: `#DB-${String(task._id).slice(-4)}`,
        _id: task._id,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        tags: task.tags,
        subtasks: task.subtasks,
        snippets: task.snippets,
      },
      null,
      2
    );
  }

  if (name === "create_task") {
    if (!args.title || !String(args.title).trim()) {
      throw new Error("title is required");
    }
    const payload = {
      title: String(args.title).trim(),
      description: args.description || "",
      status: args.status || "backlog",
      priority: args.priority || "medium",
      tags: Array.isArray(args.tags) ? args.tags : ["mcp"],
      subtasks: Array.isArray(args.subtasks)
        ? args.subtasks.map((text) => ({ text: String(text), done: false }))
        : [],
    };
    if (args.code) {
      payload.snippets = [{ language: args.language || "javascript", code: String(args.code) }];
    }
    const created = await apiRequest(config, "/api/v1/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return JSON.stringify(
      {
        ref: `#DB-${String(created._id).slice(-4)}`,
        _id: created._id,
        title: created.title,
        status: created.status,
        priority: created.priority,
      },
      null,
      2
    );
  }

  if (name === "move_task_status") {
    const task = await resolveTaskByRef(config, args.ref);
    const updated = await apiRequest(config, `/api/v1/tasks/${task._id}`, {
      method: "PUT",
      body: JSON.stringify({ status: args.status }),
    });
    return `Moved #DB-${String(updated._id).slice(-4)} "${updated.title}" -> ${updated.status}`;
  }

  if (name === "toggle_subtask") {
    const task = await resolveTaskByRef(config, args.ref);
    const subtasks = Array.isArray(task.subtasks) ? [...task.subtasks] : [];
    const idx = Number(args.subtaskIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= subtasks.length) {
      throw new Error(`Invalid subtaskIndex ${args.subtaskIndex} (task has ${subtasks.length} subtasks)`);
    }
    subtasks[idx] = {
      ...subtasks[idx],
      done: typeof args.done === "boolean" ? args.done : !subtasks[idx].done,
    };
    const updated = await apiRequest(config, `/api/v1/tasks/${task._id}`, {
      method: "PUT",
      body: JSON.stringify({ subtasks }),
    });
    return JSON.stringify(
      {
        ref: `#DB-${String(updated._id).slice(-4)}`,
        subtasks: updated.subtasks,
      },
      null,
      2
    );
  }

  throw new Error(`Unknown tool: ${name}`);
}

function writeMessage(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function handleRequest(req) {
  const { id, method, params } = req || {};
  // Notifications have no id and expect no response
  if (id === undefined || id === null) return;

  if (method === "initialize") {
    writeMessage({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "devboard-mcp", version: "1.0.0" },
      },
    });
    return;
  }

  if (method === "ping") {
    writeMessage({ jsonrpc: "2.0", id, result: {} });
    return;
  }

  if (method === "tools/list") {
    writeMessage({
      jsonrpc: "2.0",
      id,
      result: { tools: TOOLS },
    });
    return;
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    executeTool(toolName, toolArgs)
      .then((output) => {
        writeMessage({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: output }], isError: false },
        });
      })
      .catch((err) => {
        writeMessage({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true },
        });
      });
    return;
  }

  writeMessage({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    handleRequest(JSON.parse(trimmed));
  } catch (err) {
    writeMessage({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: `Parse error: ${err.message}` },
    });
  }
});
