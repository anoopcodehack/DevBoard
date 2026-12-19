/**
 * Builds a structured AI coding agent prompt (for Cursor, Claude Code, Antigravity, or ChatGPT)
 * containing the task's context, subtasks checklist, code snippets, and commit keyword.
 */
export const buildAiPrompt = (task) => {
  if (!task) return "";
  const ref = task._id ? `#DB-${String(task._id).slice(-4)}` : "";
  const lines = [
    `Fix DevBoard task${ref ? ` ${ref}` : ""} (${task.priority || "medium"} priority):`,
    `Title: ${task.title || "Untitled task"}`,
  ];

  if (task.description?.trim()) {
    lines.push("", "Context / Description:", task.description.trim());
  }

  const snap = task.contextSnapshot;
  if (snap && (snap.nextStep || snap.branch || snap.lastError || snap.dirtyFiles?.length)) {
    lines.push("", "Paused Context Snapshot:");
    if (snap.branch) lines.push(`- Branch: ${snap.branch}${snap.repo ? ` (${snap.repo})` : ""}`);
    if (snap.nextStep) lines.push(`- Next Step: ${snap.nextStep}`);
    if (Array.isArray(snap.dirtyFiles) && snap.dirtyFiles.length > 0) {
      lines.push(`- Modified Files: ${snap.dirtyFiles.join(", ")}`);
    }
    if (snap.lastError) {
      lines.push("- Last Error:", "```", snap.lastError, "```");
    }
  }

  if (Array.isArray(task.subtasks) && task.subtasks.length > 0) {
    lines.push(
      "",
      "Checklist:",
      ...task.subtasks.map((s) => `- [${s.done ? "x" : " "}] ${s.text}`),
    );
  }

  if (Array.isArray(task.snippets) && task.snippets.length > 0) {
    lines.push("", "Attached Code:");
    task.snippets.forEach((s, idx) => {
      const lang = s.language || "";
      lines.push(`Snippet ${idx + 1}${lang ? ` (${lang})` : ""}:`);
      lines.push(`\`\`\`${lang}`, s.code || "", "```");
    });
  }

  if (ref) {
    lines.push(
      "",
      `When finished, mention \`fixes ${ref}\` in your commit message or PR to mark it Done on DevBoard.`,
    );
  }

  return lines.join("\n");
};
