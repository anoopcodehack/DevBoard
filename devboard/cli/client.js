const fs = require("fs");
const path = require("path");

const DEFAULT_API_URL = process.env.DEVBOARD_URL || "http://localhost:5000";

function getConfigPath(cwd = process.cwd()) {
  return path.join(cwd, ".devboardrc.json");
}

function loadConfig(cwd = process.cwd()) {
  const envToken = process.env.DEVBOARD_TOKEN || "";
  const configPath = getConfigPath(cwd);
  let fileConfig = {};
  if (fs.existsSync(configPath)) {
    try {
      fileConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    } catch {
      fileConfig = {};
    }
  }
  return {
    apiUrl: (process.env.DEVBOARD_URL || fileConfig.apiUrl || DEFAULT_API_URL).replace(/\/+$/, ""),
    token: envToken || fileConfig.token || "",
  };
}

async function apiRequest(config, endpoint, options = {}) {
  if (!config?.token) {
    throw new Error(
      "Missing API token. Run `node cli/index.js init` or set DEVBOARD_TOKEN=db_live_..."
    );
  }
  const url = `${config.apiUrl}${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.token}`,
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.message || `HTTP ${res.status} from ${endpoint}`);
  }
  return data;
}

async function resolveTaskByRef(config, refInput) {
  const clean = String(refInput || "")
    .trim()
    .replace(/^#DB-/i, "")
    .replace(/^#/, "")
    .toLowerCase();
  if (!clean) throw new Error("Task reference (e.g. #DB-4f2a or full ID) is required");

  const tasks = await apiRequest(config, "/api/v1/tasks");
  const match =
    tasks.find((t) => String(t._id).toLowerCase() === clean) ||
    tasks.find((t) => String(t._id).toLowerCase().endsWith(clean));
  if (!match) throw new Error(`Task matching "${refInput}" not found`);
  return match;
}

module.exports = {
  DEFAULT_API_URL,
  getConfigPath,
  loadConfig,
  apiRequest,
  resolveTaskByRef,
};
