const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const formatDueCountdown = (dueDateValue, now = new Date()) => {
  if (!dueDateValue) return null;
  const due = new Date(dueDateValue);
  if (Number.isNaN(due.getTime())) return null;

  const diffMs = due.getTime() - now.getTime();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs < 0) {
    const overdueDays = Math.max(1, Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24)));
    return {
      label: Math.abs(diffHours) < 24 ? "Overdue" : `Overdue ${overdueDays}d`,
      tone: "overdue",
    };
  }
  if (diffHours <= 24) {
    return {
      label: diffHours <= 1 ? "Due <1h" : `Due in ${diffHours}h`,
      tone: "urgent",
    };
  }
  if (diffDays <= 7) {
    return {
      label: `Due in ${diffDays}d`,
      tone: "soon",
    };
  }
  return {
    label: `Due ${due.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
    tone: "normal",
  };
};

export const computeNextRevisionDate = (days, now = new Date()) => {
  const safeDays = Math.max(1, Number(days) || 1);
  return new Date(now.getTime() + safeDays * 24 * 60 * 60 * 1000).toISOString();
};

export const isRevisionDue = (revisionAt, now = new Date()) => {
  if (!revisionAt) return false;
  const target = new Date(revisionAt);
  if (Number.isNaN(target.getTime())) return false;
  return target.getTime() <= now.getTime();
};

export const isDsaTask = (task) => {
  if (!task) return false;
  if (task.taskType === "dsa") return true;
  return Array.isArray(task.tags) && task.tags.some((t) => /^(dsa|leetcode|algo)$/i.test(t));
};

export const buildLabRecordHtml = ({
  task = {},
  snippet = null,
  outputText = "",
  user = {},
  aimText = "",
}) => {
  const title = escapeHtml(task.title || "Engineering Lab Record");
  const studentName = escapeHtml(user.name || "Engineering Student");
  const collegeLine = [user.college, user.branch, user.graduationYear ? `Class of ${user.graduationYear}` : ""]
    .filter(Boolean)
    .map(escapeHtml)
    .join(" · ");
  const dateStr = escapeHtml(new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
  const aim = escapeHtml(aimText || task.description || "Implement, test, and verify the program below.");
  const lang = escapeHtml((snippet?.language || "text").toUpperCase());
  const code = escapeHtml(snippet?.code || "// No code snippet attached");
  const output = escapeHtml(outputText || "(Run snippet inside DevBoard SnippetRunner to verify output)");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${title} — Lab Record</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; max-width: 820px; margin: 36px auto; padding: 0 24px; line-height: 1.55; }
  .header { border-bottom: 2px solid #111827; padding-bottom: 14px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
  .brand { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #4b5563; font-weight: 700; }
  h1 { font-size: 20px; margin: 4px 0 0; }
  .meta { text-align: right; font-size: 12px; color: #374151; }
  .section { margin-bottom: 20px; }
  .section-label { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #4b5563; margin-bottom: 6px; }
  .box { border: 1px solid #d1d5db; border-radius: 8px; padding: 12px 14px; background: #f9fafb; font-size: 13px; white-space: pre-wrap; }
  pre { border: 1px solid #d1d5db; border-radius: 8px; padding: 14px; background: #0f172a; color: #f8fafc; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
  .output { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; background: #ffffff; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; white-space: pre-wrap; }
  .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 11px; color: #6b7280; display: flex; justify-content: space-between; }
  @media print { body { margin: 18px auto; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">DevBoard Academic Lab Record</div>
      <h1>${title}</h1>
    </div>
    <div class="meta">
      <div><strong>${studentName}</strong></div>
      ${collegeLine ? `<div>${collegeLine}</div>` : ""}
      <div>${dateStr}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-label">Aim / Problem Statement</div>
    <div class="box">${aim}</div>
  </div>

  <div class="section">
    <div class="section-label">Program / Query (${lang})</div>
    <pre>${code}</pre>
  </div>

  <div class="section">
    <div class="section-label">Execution Output</div>
    <div class="output">${output}</div>
  </div>

  <div class="footer">
    <span>Generated via DevBoard Campus Hub</span>
    <span>Signature / Grade: ______________________</span>
  </div>
</body>
</html>`;
};
