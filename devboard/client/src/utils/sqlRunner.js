/**
 * Zero-dependency in-browser SQLite-style execution engine for SQL snippets.
 * Supports CREATE TABLE, INSERT INTO, SELECT (with WHERE, ORDER BY, LIMIT, COUNT/SUM/AVG),
 * UPDATE, and DELETE without any backend or external WASM fetch.
 */

const splitStatements = (sql) => {
  const statements = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (ch === ";" && !inSingle && !inDouble) {
      if (current.trim()) statements.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
};

const stripComments = (sql) =>
  String(sql || "")
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

const parseValue = (token) => {
  const trimmed = String(token || "").trim();
  if (/^null$/i.test(trimmed)) return null;
  if (/^true$/i.test(trimmed)) return true;
  if (/^false$/i.test(trimmed)) return false;
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1);
  }
  const num = Number(trimmed);
  if (trimmed !== "" && Number.isFinite(num)) return num;
  return trimmed;
};

const splitCsvArgs = (text) => {
  const parts = [];
  let cur = "";
  let inSingle = false;
  let inDouble = false;
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === "(") depth += 1;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (ch === "," && depth === 0) {
        parts.push(cur.trim());
        cur = "";
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
};

const matchWhere = (row, whereClause) => {
  if (!whereClause) return true;
  const orGroups = whereClause.split(/\s+OR\s+/i);
  return orGroups.some((orPart) => {
    const andConds = orPart.split(/\s+AND\s+/i);
    return andConds.every((cond) => {
      const m = cond
        .trim()
        .match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(=|!=|<>|<=|>=|<|>|LIKE)\s*(.+)$/i);
      if (!m) return true;
      const [, col, rawOp, rawVal] = m;
      const op = rawOp.toUpperCase();
      const left = row[col];
      const right = parseValue(rawVal);

      if (op === "=") return left == right; // eslint-disable-line eqeqeq
      if (op === "!=" || op === "<>") return left != right; // eslint-disable-line eqeqeq
      if (op === "<") return Number(left) < Number(right);
      if (op === ">") return Number(left) > Number(right);
      if (op === "<=") return Number(left) <= Number(right);
      if (op === ">=") return Number(left) >= Number(right);
      if (op === "LIKE") {
        const regex = new RegExp(
          `^${String(right)
            .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
            .replace(/%/g, ".*")
            .replace(/_/g, ".")}$`,
          "i",
        );
        return regex.test(String(left ?? ""));
      }
      return true;
    });
  });
};

const formatTable = (columns, rows) => {
  if (!rows.length) return "(0 rows)";
  const cols = columns.length ? columns : Object.keys(rows[0]);
  const widths = cols.map((c) =>
    Math.max(c.length, ...rows.map((r) => String(r[c] ?? "NULL").length)),
  );
  const pad = (val, w) => String(val ?? "NULL").padEnd(w, " ");
  const header = cols.map((c, i) => pad(c, widths[i])).join(" | ");
  const sep = widths.map((w) => "-".repeat(w)).join("-+-");
  const body = rows.map((r) => cols.map((c, i) => pad(r[c], widths[i])).join(" | "));
  return [header, sep, ...body].join("\n");
};

export const runSqlSnippet = (sql) => {
  const start = performance.now();
  const tables = new Map();
  const logs = [];

  try {
    const clean = stripComments(sql);
    const statements = splitStatements(clean);
    if (statements.length === 0) {
      return {
        logs: [{ level: "log", text: "No SQL statements to execute." }],
        error: null,
        durationMs: 0,
      };
    }

    for (const stmt of statements) {
      // CREATE TABLE
      const createMatch = stmt.match(
        /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(([\s\S]+)\)$/i,
      );
      if (createMatch) {
        const name = createMatch[1];
        const cols = splitCsvArgs(createMatch[2]).map((c) => c.split(/\s+/)[0]);
        tables.set(name, { columns: cols, rows: [] });
        logs.push({ level: "info", text: `Created table "${name}" (${cols.join(", ")})` });
        continue;
      }

      // INSERT INTO
      const insertMatch = stmt.match(
        /^INSERT\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]+)$/i,
      );
      if (insertMatch) {
        const tableName = insertMatch[1];
        const tbl = tables.get(tableName);
        if (!tbl) throw new Error(`Unknown table "${tableName}"`);
        const cols = insertMatch[2]
          ? insertMatch[2].split(",").map((c) => c.trim())
          : tbl.columns;

        const tuples = [...insertMatch[3].matchAll(/\(([^)]+)\)/g)];
        if (tuples.length === 0) throw new Error(`Invalid INSERT VALUES in "${stmt}"`);
        for (const tuple of tuples) {
          const vals = splitCsvArgs(tuple[1]).map(parseValue);
          const row = {};
          cols.forEach((c, idx) => {
            row[c] = vals[idx] ?? null;
          });
          tbl.rows.push(row);
        }
        logs.push({ level: "info", text: `Inserted ${tuples.length} row(s) into "${tableName}"` });
        continue;
      }

      // SELECT
      const selectMatch = stmt.match(
        /^SELECT\s+([\s\S]+?)\s+FROM\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i,
      );
      if (selectMatch) {
        const [, rawCols, tableName, whereClause, orderCol, orderDir, limitStr] = selectMatch;
        const tbl = tables.get(tableName);
        if (!tbl) throw new Error(`Unknown table "${tableName}"`);
        let resultRows = tbl.rows.filter((r) => matchWhere(r, whereClause));

        if (orderCol) {
          const dir = String(orderDir || "ASC").toUpperCase() === "DESC" ? -1 : 1;
          resultRows = [...resultRows].sort((a, b) => {
            if (a[orderCol] === b[orderCol]) return 0;
            return a[orderCol] > b[orderCol] ? dir : -dir;
          });
        }

        if (limitStr) {
          resultRows = resultRows.slice(0, Number(limitStr));
        }

        const requestedCols = rawCols.trim();
        const aggMatch = requestedCols.match(/^(COUNT|SUM|AVG)\(([^)]+)\)(?:\s+AS\s+([A-Za-z0-9_]+))?$/i);
        if (aggMatch) {
          const fn = aggMatch[1].toUpperCase();
          const target = aggMatch[2].trim();
          const alias = aggMatch[3] || `${fn}(${target})`;
          let value = resultRows.length;
          if (fn === "SUM") {
            value = resultRows.reduce((s, r) => s + (Number(r[target]) || 0), 0);
          } else if (fn === "AVG") {
            value = resultRows.length
              ? Number(
                  (
                    resultRows.reduce((s, r) => s + (Number(r[target]) || 0), 0) /
                    resultRows.length
                  ).toFixed(2),
                )
              : 0;
          }
          logs.push({ level: "return", text: formatTable([alias], [{ [alias]: value }]) });
          continue;
        }

        const cols =
          requestedCols === "*"
            ? tbl.columns
            : requestedCols.split(",").map((c) => c.trim());
        const projected = resultRows.map((r) => {
          const out = {};
          cols.forEach((c) => {
            out[c] = r[c];
          });
          return out;
        });
        logs.push({ level: "log", text: formatTable(cols, projected) });
        continue;
      }

      // UPDATE
      const updateMatch = stmt.match(
        /^UPDATE\s+([A-Za-z_][A-Za-z0-9_]*)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i,
      );
      if (updateMatch) {
        const [, tableName, setClause, whereClause] = updateMatch;
        const tbl = tables.get(tableName);
        if (!tbl) throw new Error(`Unknown table "${tableName}"`);
        const assignments = splitCsvArgs(setClause).map((pair) => {
          const [k, ...v] = pair.split("=");
          return [k.trim(), parseValue(v.join("="))];
        });
        let changed = 0;
        tbl.rows.forEach((r) => {
          if (matchWhere(r, whereClause)) {
            assignments.forEach(([k, val]) => {
              r[k] = val;
            });
            changed += 1;
          }
        });
        logs.push({ level: "info", text: `Updated ${changed} row(s) in "${tableName}"` });
        continue;
      }

      // DELETE
      const deleteMatch = stmt.match(
        /^DELETE\s+FROM\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+WHERE\s+([\s\S]+))?$/i,
      );
      if (deleteMatch) {
        const [, tableName, whereClause] = deleteMatch;
        const tbl = tables.get(tableName);
        if (!tbl) throw new Error(`Unknown table "${tableName}"`);
        const before = tbl.rows.length;
        tbl.rows = tbl.rows.filter((r) => !matchWhere(r, whereClause));
        logs.push({ level: "info", text: `Deleted ${before - tbl.rows.length} row(s) from "${tableName}"` });
        continue;
      }

      throw new Error(`Unsupported SQL statement: ${stmt.slice(0, 60)}`);
    }

    return {
      logs,
      error: null,
      durationMs: Math.max(0, Math.round(performance.now() - start)),
    };
  } catch (err) {
    return {
      logs,
      error: err.message || String(err),
      durationMs: Math.max(0, Math.round(performance.now() - start)),
    };
  }
};
