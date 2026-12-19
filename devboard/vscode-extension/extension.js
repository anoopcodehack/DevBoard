const vscode = require("vscode");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

function loadDevboardConfig() {
  const cfg = vscode.workspace.getConfiguration("devboard");
  let apiUrl = String(cfg.get("apiUrl") || "").trim();
  let token = String(cfg.get("token") || "").trim();

  const folders = vscode.workspace.workspaceFolders || [];
  if (folders.length > 0) {
    const rcPath = path.join(folders[0].uri.fsPath, ".devboardrc.json");
    if (fs.existsSync(rcPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(rcPath, "utf8"));
        if (!token && parsed.token) token = parsed.token;
        if ((!apiUrl || apiUrl === "http://localhost:5000") && parsed.apiUrl) {
          apiUrl = parsed.apiUrl;
        }
      } catch {
        // Ignore malformed .devboardrc.json
      }
    }
  }

  return {
    apiUrl: (apiUrl || "http://localhost:5000").replace(/\/+$/, ""),
    token,
  };
}

async function apiFetch(endpoint, options = {}) {
  const { apiUrl, token } = loadDevboardConfig();
  if (!token) {
    throw new Error("Set DevBoard token first (`DevBoard: Configure URL & API Token`).");
  }
  const res = await fetch(`${apiUrl}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `HTTP ${res.status}`);
  }
  return data;
}

function getGitBranch(cwd) {
  try {
    return execSync("git rev-parse --abbrev-ref HEAD", { cwd, encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

function activate(context) {
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = "devboard.pauseContext";
  statusBar.text = "$(layers) DevBoard";
  statusBar.tooltip = "Click to Pause & Save Context Snapshot to DevBoard";
  statusBar.show();
  context.subscriptions.push(statusBar);

  const refreshActiveTask = async () => {
    const { token } = loadDevboardConfig();
    if (!token) {
      statusBar.text = "$(layers) DevBoard (unlinked)";
      return;
    }
    try {
      const tasks = await apiFetch("/api/v1/tasks");
      const active =
        tasks.find((t) => t.status === "inprogress") ||
        tasks.find((t) => t.status !== "done");
      if (active) {
        const ref = `#DB-${String(active._id).slice(-4)}`;
        statusBar.text = `$(target) ${ref}: ${String(active.title).slice(0, 28)}`;
        statusBar.tooltip = `${active.title}\nClick to pause & save context`;
      } else {
        statusBar.text = "$(check) DevBoard: Ready";
      }
    } catch {
      statusBar.text = "$(warning) DevBoard offline";
    }
  };

  refreshActiveTask();

  context.subscriptions.push(
    vscode.commands.registerCommand("devboard.refreshTask", refreshActiveTask),

    vscode.commands.registerCommand("devboard.configure", async () => {
      const current = loadDevboardConfig();
      const apiUrl = await vscode.window.showInputBox({
        prompt: "DevBoard Backend URL",
        value: current.apiUrl,
      });
      if (apiUrl === undefined) return;
      const token = await vscode.window.showInputBox({
        prompt: "Personal API Token (db_live_... from DevBoard Profile)",
        password: true,
        value: current.token,
      });
      if (token === undefined) return;

      const cfg = vscode.workspace.getConfiguration("devboard");
      await cfg.update("apiUrl", apiUrl.trim(), vscode.ConfigurationTarget.Global);
      await cfg.update("token", token.trim(), vscode.ConfigurationTarget.Global);
      vscode.window.showInformationMessage("DevBoard settings saved!");
      refreshActiveTask();
    }),

    vscode.commands.registerCommand("devboard.pauseContext", async () => {
      try {
        const editor = vscode.window.activeTextEditor;
        const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
        const file = editor
          ? vscode.workspace.asRelativePath(editor.document.uri)
          : "";
        const line = editor ? editor.selection.active.line + 1 : null;
        const nextStep = await vscode.window.showInputBox({
          prompt: "Next step when you resume (saved to DevBoard)",
          placeHolder: file ? `Continue at ${file}:${line}` : "Finish current feature",
        });
        if (nextStep === undefined) return;

        const saved = await apiFetch("/api/v1/tasks/pause", {
          method: "POST",
          body: JSON.stringify({
            branch: getGitBranch(folder),
            repo: path.basename(folder),
            dirtyFiles: file ? [`${file}${line ? `:${line}` : ""}`] : [],
            nextStep: nextStep.trim() || (file ? `Inspect ${file}:${line}` : ""),
          }),
        });
        const ref = `#DB-${String(saved._id).slice(-4)}`;
        vscode.window.showInformationMessage(`Saved context snapshot to ${ref}`);
        refreshActiveTask();
      } catch (err) {
        vscode.window.showErrorMessage(`DevBoard: ${err.message}`);
      }
    }),

    vscode.commands.registerCommand("devboard.captureSelection", async () => {
      try {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
          vscode.window.showWarningMessage("Open a file and select code or an error first.");
          return;
        }
        const selected = editor.document.getText(editor.selection).trim();
        if (!selected) {
          vscode.window.showWarningMessage("Highlight code or an error log to capture.");
          return;
        }
        const file = vscode.workspace.asRelativePath(editor.document.uri);
        const line = editor.selection.active.line + 1;
        const title = await vscode.window.showInputBox({
          prompt: "DevBoard card title",
          value: `Inspect ${file}:${line}`,
        });
        if (!title) return;

        const created = await apiFetch("/api/v1/tasks", {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            description: `Captured from VS Code (${file}:${line})`,
            priority: /error|exception|fixme/i.test(selected) ? "high" : "medium",
            status: "backlog",
            tags: ["vscode"],
            snippets: [
              {
                language: editor.document.languageId || "javascript",
                code: selected.slice(0, 4000),
              },
            ],
          }),
        });
        const ref = `#DB-${String(created._id).slice(-4)}`;
        vscode.window.showInformationMessage(`Created DevBoard card ${ref}: ${created.title}`);
        refreshActiveTask();
      } catch (err) {
        vscode.window.showErrorMessage(`DevBoard: ${err.message}`);
      }
    }),
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
