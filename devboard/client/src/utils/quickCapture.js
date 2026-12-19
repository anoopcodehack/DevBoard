import { parseStackTrace } from "./parseStackTrace.js";

/**
 * Extracts GitHub issue or PR metadata from a pasted github.com URL.
 */
export const parseGithubIssueUrl = (rawText = "") => {
  const match = String(rawText || "")
    .trim()
    .match(
      /^https?:\/\/(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+)\/(issues|pull)\/(\d+)(?:[?#].*)?$/i,
    );
  if (!match) return null;
  return {
    owner: match[1],
    repo: match[2],
    kind: match[3].toLowerCase() === "pull" ? "pr" : "issue",
    number: Number(match[4]),
    url: match[0],
  };
};

/**
 * Parses pasted text (stack trace, GitHub URL, TODO/FIXME comment, or plain note)
 * into a ready-to-create DevBoard task payload with zero form friction.
 */
export const buildQuickCaptureTask = (rawText = "") => {
  const text = String(rawText || "").trim();
  if (!text) return null;

  // 1. GitHub issue or PR URL
  const gh = parseGithubIssueUrl(text);
  if (gh) {
    return {
      kind: "github",
      github: gh,
      payload: {
        title: `${gh.kind === "pr" ? "Review PR" : "Issue"} #${gh.number} (${gh.owner}/${gh.repo})`.slice(0, 100),
        description: `Imported from ${gh.url}`,
        status: "backlog",
        priority: "medium",
        tags: ["github", gh.kind, "quick-capture"],
        githubIssueUrl: gh.url,
        githubIssueNumber: gh.number,
      },
    };
  }

  // 2. Stack trace or terminal error log
  const looksLikeError =
    /\b([A-Z][A-Za-z]*Error|Exception|Traceback|ECONNREFUSED|ENOENT|ERR_[A-Z_]+|Unhandled)\b/.test(
      text,
    ) || /\bat\s+.*\.(?:jsx?|tsx?|py|go|java):\d+/.test(text);

  if (looksLikeError) {
    const parsed = parseStackTrace(text);
    if (parsed) {
      return {
        kind: "trace",
        payload: {
          title: parsed.title,
          description: parsed.description,
          status: "backlog",
          priority: parsed.priority,
          tags: [...new Set([...(parsed.tags || []), "quick-capture"])],
          snippets: parsed.snippet?.code ? [parsed.snippet] : [],
          subtasks: parsed.subtasks || [],
        },
      };
    }
  }

  // 3. // TODO: or // FIXME: annotation
  const todoMatch = text.match(/^(?:\/\/|#|\/\*+|\*)?\s*(TODO|FIXME)\s*:?\s*(.+)$/i);
  if (todoMatch) {
    const marker = todoMatch[1].toUpperCase();
    return {
      kind: "todo",
      payload: {
        title: `[${marker}] ${todoMatch[2].trim()}`.slice(0, 100),
        description: `Captured from quick paste: ${text.slice(0, 400)}`,
        status: "backlog",
        priority: marker === "FIXME" ? "high" : "medium",
        tags: [marker.toLowerCase(), "quick-capture"],
      },
    };
  }

  // 4. Plain sentence or multi-line dev note
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const title = lines[0].slice(0, 100);
  const rest = lines.slice(1).join("\n").slice(0, 500);
  const urgent = /\b(urgent|asap|p0|blocker|broken|crash|fix)\b/i.test(text);

  return {
    kind: "note",
    payload: {
      title,
      description: rest,
      status: "backlog",
      priority: urgent ? "high" : "medium",
      tags: ["quick-capture", ...(urgent ? ["bug"] : [])],
    },
  };
};
