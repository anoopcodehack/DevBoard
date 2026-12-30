import React, { useEffect, useMemo, useState } from "react";
import { Droppable } from "@hello-pangea/dnd";
import TaskCard from "./TaskCard";
import { useBoard } from "../../context/BoardContext";
import { getAvatarColor } from "../../utils/avatarColor";
import {
  PlusIcon,
  CodeIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  BanIcon,
  AlertTriangleIcon,
} from "../common/Icons";
import confetti from "canvas-confetti";
import { toast } from "react-toastify";
import { columnLimit, countInColumn, roomInColumn } from "../../utils/columnLimits";
import { useBoardZoom } from "../../utils/boardZoom";

const COLUMN_CONFIG = {
  backlog: {
    label: "Backlog",
    color: "#71717a",
    dot: "bg-zinc-400",
    headerBg: "border-zinc-800",
  },
  inprogress: {
    label: "In Progress",
    color: "#3b82f6",
    dot: "bg-blue-400",
    headerBg: "border-blue-500/20",
  },
  review: {
    label: "In Review",
    color: "#f59e0b",
    dot: "bg-amber-400",
    headerBg: "border-amber-500/20",
  },
  done: {
    label: "Completed",
    color: "#10b981",
    dot: "bg-emerald-400",
    headerBg: "border-emerald-500/20",
  },
};

const Column = ({
  columnId,
  tasks,
  onSelectTask,
  onStartFlow,
  onAddTask,
  isActive,
  columns = [],
}) => {
  const { tasks: allTasks, allTasks: unfilteredTasks, updateTask, deleteTask } = useBoard();
  const zoom = useBoardZoom();

  const [sorted, setSorted] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [batchTag, setBatchTag] = useState("");
  const [tagging, setTagging] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(`col_collapsed_${columnId}`) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`col_collapsed_${columnId}`, String(collapsed));
    } catch {
      // Ignore storage errors (e.g. private browsing or quota limits)
    }
  }, [columnId, collapsed]);

  const [pinnedIds, setPinnedIds] = useState(() => {
    try {
      return new Set(
        tasks
          .filter((task) => localStorage.getItem(`pin_${task._id}`) === "true")
          .map((task) => task._id),
      );
    } catch {
      return new Set();
    }
  });

  const handlePin = (id) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      const nowPinned = !next.has(id);
      if (nowPinned) {
        next.add(id);
      } else {
        next.delete(id);
      }
      try {
        localStorage.setItem(`pin_${id}`, String(nowPinned));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const fireConfetti = () => {
    confetti({
      particleCount: 120,
      spread: 70,
      origin: { y: 0.65 },
      colors: ["#22c55e", "#3b82f6", "#facc15", "#a78bfa"],
    });
  };

  const toggleSelectionMode = () => {
    if (selectionMode) {
      setSelectedIds(new Set());
      setBatchTag("");
    }

    setSelectionMode((value) => !value);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleMoveTo = async (target) => {
    const idsToMove = [...selectedIds];

    if (!selectionMode || idsToMove.length === 0 || target === columnId) {
      return;
    }

    console.log("Bulk move started:", { target, idsToMove });

    const room = roomInColumn(unfilteredTasks, target);
    if (idsToMove.length > room) {
      const label = COLUMN_CONFIG[target]?.label || target;
      toast.error(
        room === 0
          ? `${label} is full (${columnLimit(target)}/${columnLimit(target)})`
          : `Only ${room} more task${room === 1 ? "" : "s"} fit in ${label}`,
      );
      return;
    }

    const targetTasks = allTasks.filter(
      (task) => String(task.status) === String(target),
    );

    let base = targetTasks.reduce(
      (max, task) => Math.max(max, Number(task.order) || 0),
      -1,
    );

    try {
      const tasksToMove = idsToMove
        .map((id) => allTasks.find((task) => String(task._id) === String(id)))
        .filter(Boolean);

      if (tasksToMove.length === 0) {
        console.error("No selected tasks matched allTasks.");
        return;
      }

      await Promise.all(
        tasksToMove.map((task) => {
          base += 1;

          return updateTask(String(task._id), {
            status: target,
            order: base,
          });
        }),
      );

      if (target === "done") {
        fireConfetti();
      }

      setSelectedIds(new Set());
      setSelectionMode(false);
    } catch (error) {
      console.error("Bulk move failed:", error);
    }
  };

  const handleBatchTag = async (e) => {
    e.preventDefault();

    const tag = batchTag.trim();

    if (!tag || selectedIds.size === 0 || tagging) {
      return;
    }

    const selectedTasks = [...selectedIds]
      .map((id) => allTasks.find((task) => String(task._id) === String(id)))
      .filter(Boolean);

    if (selectedTasks.length === 0) {
      return;
    }

    setTagging(true);

    try {
      await Promise.all(
        selectedTasks.map((task) => {
          const existingTags = Array.isArray(task.tags) ? task.tags : [];

          // Keep existing tags and avoid duplicates.
          const alreadyHasTag = existingTags.some(
            (existingTag) =>
              String(existingTag).trim().toLowerCase() === tag.toLowerCase(),
          );

          if (alreadyHasTag) {
            return Promise.resolve();
          }

          return updateTask(String(task._id), {
            tags: [...existingTags, tag],
          });
        }),
      );

      setBatchTag("");
    } catch (error) {
      console.error("Bulk tag update failed:", error);
    } finally {
      setTagging(false);
    }
  };

  useEffect(() => {
    setAnimate(true);
    const timeout = setTimeout(() => setAnimate(false), 250);
    return () => clearTimeout(timeout);
  }, [tasks.length]);

  const displayTasks = (
    sorted
      ? [...tasks].sort((a, b) => {
        const order = { high: 0, medium: 1, low: 2 };
        return (order[a.priority] ?? 3) - (order[b.priority] ?? 3);
      })
      : [...tasks]
  ).sort(
    (a, b) => (pinnedIds.has(b._id) ? 1 : 0) - (pinnedIds.has(a._id) ? 1 : 0),
  );

  const totalSnippets = useMemo(
    () =>
      (unfilteredTasks || [])
        .filter((task) => task.status === columnId)
        .reduce((sum, task) => sum + (task.snippets?.length || 0), 0),
    [unfilteredTasks, columnId],
  );

  const priorities = useMemo(() => {
    const inColumn = (unfilteredTasks || []).filter(
      (task) => task.status === columnId,
    );
    return {
      high: inColumn.filter((task) => task.priority === "high").length,
      medium: inColumn.filter((task) => task.priority === "medium").length,
    };
  }, [unfilteredTasks, columnId]);

  const ASSIGNEES_SHOWN = 3;
  const assignees = useMemo(() => {
    const byId = new Map();
    for (const task of unfilteredTasks || []) {
      if (task.status !== columnId) continue;
      const person = task.assignee;
      if (!person?._id || !person.name) continue;
      if (!byId.has(person._id)) byId.set(person._id, person);
    }
    const all = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    return {
      shown: all.slice(0, ASSIGNEES_SHOWN),
      extra: all.slice(ASSIGNEES_SHOWN),
    };
  }, [unfilteredTasks, columnId]);

  const config = COLUMN_CONFIG[columnId] || {
    label: columnId,
    dot: "bg-zinc-400",
    color: "#71717a",
  };

  // Counted over the unfiltered board, see utils/columnLimits.js
  const limit = columnLimit(columnId);
  const columnCount = countInColumn(unfilteredTasks, columnId);
  const isFull = limit !== null && columnCount >= limit;

  const blockedCount = useMemo(
    () => (tasks || []).filter((task) => task.blockedBy?.length > 0).length,
    [tasks],
  );
  return (
    <div
      style={zoom !== 1 ? { zoom } : undefined}
      className={`flex flex-col w-full md:w-72 flex-shrink-0 transition-all ${isActive ? "ring-1 ring-blue-500/50" : ""
        }`}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between px-3 py-2.5 mb-2 bg-white border border-zinc-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_-1px_rgba(15,23,42,0.04)] transition-shadow duration-200 hover:shadow-[0_4px_12px_-2px_rgba(15,23,42,0.07)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? "Expand column" : "Collapse column"}
            className="text-zinc-500 hover:text-zinc-900 transition p-0.5 rounded hover:bg-zinc-100"
          >
            {collapsed ? (
              <ChevronRightIcon className="w-3.5 h-3.5" />
            ) : (
              <ChevronDownIcon className="w-3.5 h-3.5" />
            )}
          </button>

          {selectionMode ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSelectionMode}
                className="text-[11px] font-mono-code text-blue-600 hover:underline font-medium"
              >
                Done
              </button>
              <div className="flex flex-col gap-2">
                   <select
                defaultValue=""
                onChange={(e) => handleMoveTo(e.target.value)}
                className="text-[12px] font-mono-code bg-white border border-zinc-300 text-zinc-800 rounded px-1.5 py-0.5"
              >
                <option value="" disabled>
                  Move {selectedIds.size} to…
                </option>
                {columns
                  .filter((c) => c !== columnId)
                  .map((c) => {
                    const fits = roomInColumn(unfilteredTasks, c) >= selectedIds.size;
                    return (
                      <option key={c} value={c} disabled={!fits}>
                        {COLUMN_CONFIG[c]?.label || c}
                        {fits ? "" : " (full)"}
                      </option>
                    );
                  })}
              </select>

              <form
                onSubmit={handleBatchTag}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={batchTag}
                  onChange={(e) => setBatchTag(e.target.value)}
                  placeholder="Add tag..."
                  aria-label="Tag to apply to selected tasks"
                  disabled={tagging || selectedIds.size === 0}
                  className="w-28 text-[12px] font-mono-code bg-white border border-zinc-300 text-zinc-800 rounded px-2 py-1 outline-none focus:border-blue-500 disabled:opacity-50"
                />

                <button
                  type="submit"
                  disabled={
                    tagging || selectedIds.size === 0 || !batchTag.trim()
                  }
                  className="text-[11px] font-mono-code px-2 py-1 rounded border border-blue-500/30 bg-blue-50 text-blue-600 hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {tagging ? "Adding..." : `Tag ${selectedIds.size}`}
                </button>
              </form>

              </div>
           
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${config.dot}`} />
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 truncate font-mono-code max-w-[120px]" title={config.label}>
                {config.label}
              </span>

              <span
                className={`text-[10px] font-bold bg-zinc-200 text-zinc-800 px-2 py-0.5 rounded-full transition-transform ${
                  animate ? "scale-110" : ""
                }`}
              >
                {limit !== null ? `${columnCount}/${limit}` : tasks.length}
              </span>

              {columnId === "done" && tasks.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const doneTasks = tasks;
                    if (
                      !window.confirm(
                        `Clear all ${doneTasks.length} done tasks?`,
                      )
                    ) {
                      return;
                    }

                    const results = await Promise.allSettled(
                      doneTasks.map((task) => deleteTask(task._id)),
                    );
                    const clearedCount = results.filter(
                      (result) => result.status === "fulfilled",
                    ).length;

                    if (clearedCount === doneTasks.length) {
                      toast.success(`Cleared ${clearedCount} done tasks.`);
                    } else {
                      toast.error(
                        `Cleared ${clearedCount} of ${doneTasks.length} done tasks.`,
                      );
                    }
                  }}
                  className="text-[10px] font-mono-code text-rose-500 hover:text-rose-700 transition font-medium"
                  aria-label={`Clear all ${tasks.length} done tasks`}
                >
                  clear
                </button>
              )}

              {blockedCount > 0 && (
                <span
                  title={`${blockedCount} blocked task${blockedCount === 1 ? "" : "s"}`}
                  aria-label={`${blockedCount} blocked tasks`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-mono-code text-rose-600"
                >
                  <BanIcon className="w-3 h-3 text-rose-500" />
                  <span>{blockedCount}</span>
                </span>
              )}

              {/* Priority Badges in Header */}
              {priorities.high > 0 && (
                <span
                  title={`${priorities.high} high priority tasks`}
                  className="text-[10px] font-mono-code text-rose-600 bg-rose-50 px-1 rounded border border-rose-200"
                >
                  P0:{priorities.high}
                </span>
              )}

              {/* Code Snippets count */}
              {totalSnippets > 0 && (
                <span
                  title={`${totalSnippets} snippets in column`}
                  className="text-[10px] font-mono-code text-blue-600 bg-blue-50 px-1 rounded border border-blue-200 flex items-center gap-0.5"
                >
                  <CodeIcon className="w-2.5 h-2.5" />
                  <span>{totalSnippets}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Header Right Controls */}
        {!collapsed && !selectionMode && (
          <div className="flex items-center gap-1 shrink-0">
            {tasks.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectionMode}
                title="Select multiple tasks to move or delete"
                className="text-[10px] font-mono-code text-zinc-600 hover:text-zinc-900 px-1.5 py-0.5 rounded hover:bg-zinc-100 transition"
              >
                Select
              </button>
            )}

            <button
              type="button"
              onClick={() => setSorted((v) => !v)}
              title={sorted ? "Restore default order" : "Sort by priority"}
              className={`text-[10px] font-mono-code px-1.5 py-0.5 rounded transition ${sorted
                  ? "bg-blue-50 text-blue-600 font-semibold"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
                }`}
            >
              Sort
            </button>

            <button
              type="button"
              onClick={() => onAddTask(columnId)}
              disabled={isFull}
              title={isFull ? `${config.label} is full (${limit}/${limit})` : `Add task to ${config.label}`}
              className="p-1 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded transition disabled:opacity-40 disabled:pointer-events-none"
            >
              <PlusIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {isFull && (
        <div className="mb-2 px-2.5 py-1 text-[11px] font-mono-code text-amber-800 bg-amber-50 border border-amber-200 rounded-md flex items-center gap-1.5">
          <AlertTriangleIcon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            Limit reached ({columnCount}/{limit}), move a task out first
          </span>
        </div>
      )}

      {/* Column Droppable Container */}
      <Droppable droppableId={columnId}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`flex flex-col gap-2 rounded-xl p-2.5 transition-colors flex-1 min-h-[180px] md:min-h-[450px] bg-zinc-100/90 border border-zinc-200/90 ${snapshot.isDraggingOver
                ? "bg-blue-50/80 border-blue-400 ring-1 ring-blue-400/20"
                : ""
              }`}
          >
            {collapsed ? (
              <div className="flex items-center justify-center text-center p-3 text-xs text-zinc-600 border border-dashed border-zinc-300 bg-white/60 rounded-lg font-mono-code">
                {tasks.length} task{tasks.length === 1 ? "" : "s"} hidden
              </div>
            ) : tasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-6 text-xs text-zinc-600 border border-dashed border-zinc-300 bg-white/50 rounded-lg my-auto font-mono-code">
                <span className="text-zinc-700 mb-1 font-medium">No active tasks</span>
                <span className="text-[11px] text-zinc-500">
                  Drag a card here or press N
                </span>
              </div>
            ) : (
              displayTasks.map((task, index) => (
                <TaskCard
                  key={task._id}
                  task={task}
                  index={index}
                  onSelect={onSelectTask}
                  onStartFlow={onStartFlow}
                  pinned={pinnedIds.has(task._id)}
                  onPin={handlePin}
                  selectionMode={selectionMode}
                  selected={selectedIds.has(task._id)}
                  onToggleSelect={toggleSelect}
                />
              ))
            )}

            {zoom !== 1 && (snapshot.isDraggingOver || snapshot.draggingFromThisWith) ? (
              // The placeholder is sized in viewport pixels; undo the column zoom for it.
              <div style={{ zoom: 1 / zoom }}>{provided.placeholder}</div>
            ) : (
              provided.placeholder
            )}

            {!collapsed && (
              <button
                type="button"
                onClick={() => onAddTask(columnId)}
                disabled={isFull}
                title={isFull ? `${config.label} is full (${limit}/${limit})` : undefined}
                className="btn-tactile mt-1 w-full py-2 px-3 border border-dashed border-zinc-300 hover:border-zinc-400 bg-white/60 hover:bg-white rounded-lg text-xs font-mono-code text-zinc-600 hover:text-zinc-900 hover:shadow-xs disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Add task</span>
              </button>
            )}
          </div>
        )}
      </Droppable>
    </div>
  );
};

export default Column;
