/**
 * Parses a raw terminal error or stack trace (JS/Node/React/Python/HTTP)
 * into structured DevBoard task fields.
 */
export const parseStackTrace = (rawText = "") => {
  const text = String(rawText || "").trim();
  if (!text) return null;

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);

  // 1. Detect error headline
  const jsErrLine = lines.find((l) =>
    /\b([A-Z][A-Za-z]*Error|Exception|ECONNREFUSED|ENOENT|ERR_[A-Z_]+)\b/.test(l)
  );
  const pyErrLine =
    lines[0]?.startsWith("Traceback") && lines.length > 1
      ? lines[lines.length - 1]
      : null;

  const headline = (pyErrLine || jsErrLine || lines[0] || "Unexpected error")
    .replace(/^Error:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

  const rawTitle = headline.toLowerCase().startsWith("fix ")
    ? headline
    : `Fix ${headline}`;
  const title = rawTitle.slice(0, 100);

  // 2. Detect file + line location
  const jsLocMatch = text.match(/at\s+(?:[^\s(]+\s+\()?([^()\s]+\.(?:jsx?|tsx?|mjs|cjs|vue|py|go|java)):(\d+)/i);
  const pyLocMatch = text.match(/File\s+"([^"]+)",\s+line\s+(\d+)/i);
  const genericLocMatch = text.match(/([A-Za-z0-9_./-]+\.(?:jsx?|tsx?|py|go|js|ts)):(\d+)/i);

  const loc = jsLocMatch || pyLocMatch || genericLocMatch;
  const locationText = loc ? `${loc[1]}:${loc[2]}` : "";

  // 3. Detect language & tags
  const lower = text.toLowerCase();
  const isPython = Boolean(pyLocMatch) || lower.includes("traceback (most recent call last)");
  const language = isPython ? "python" : "javascript";

  const tags = ["bug"];
  if (isPython) tags.push("python");
  else if (/\.tsx?/.test(text)) tags.push("typescript");
  else if (/\.jsx?|node:|express/i.test(text)) tags.push("javascript");

  if (lower.includes("react") || /\.jsx|\.tsx/.test(text)) tags.push("react");
  if (lower.includes("mongo") || lower.includes("mongoose")) tags.push("mongodb");
  if (lower.includes("jwt") || lower.includes("401") || lower.includes("unauthorized")) tags.push("auth");

  // 4. Priority heuristic
  const isCritical =
    /(TypeError|ReferenceError|SyntaxError|Fatal|Unhandled|ECONNREFUSED|500|crash|segmentation)/i.test(
      text
    );
  const priority = isCritical ? "high" : "medium";

  // 5. Structured description & initial subtasks
  const descParts = [`Captured error: ${headline}`];
  if (locationText) descParts.push(`Location: ${locationText}`);
  descParts.push("Reproduce locally, verify root cause in stack trace, and add regression check.");

  const description = descParts.join("\n").slice(0, 500);
  const snippetCode = lines.slice(0, 30).join("\n");

  const subtasks = [
    {
      text: locationText ? `Inspect ${locationText}` : "Reproduce error from stack trace",
      done: false,
    },
    { text: "Implement fix and verify edge cases", done: false },
  ];

  return {
    title,
    description,
    priority,
    tags: [...new Set(tags)].slice(0, 5),
    snippet: { language, code: snippetCode },
    subtasks,
  };
};
