import React, { useState, useEffect, useRef } from "react";
import { DragDropContext } from "@hello-pangea/dnd";
import Column from "./Column";
import TaskModal from "../Task/TaskModal";
import { useBoard } from "../../context/BoardContext";
import confetti from "canvas-confetti";
import { toast } from "react-toastify";
import { columnLimit, isColumnFull } from "../../utils/columnLimits";
import { LogoIcon, SearchIcon, PlusIcon, XIcon } from "../common/Icons";
import { useBoardZoom } from "../../utils/boardZoom";

const COLUMNS = ["backlog", "inprogress", "review", "done"];
const MOBILE_COL_LABELS = {
  backlog: "Backlog",
  inprogress: "In Progress",
  review: "In Review",
  done: "Done",
};

const KanbanBoard = ({
  tasks: filteredTasks,
  onSelectTask,
  onStartFlow,
  onTaskCompleted,
  activeCol,
  priorityFilter = "all",
  focusMode = false,
}) => {
  const { tasks, allTasks, updateTask, addTask, loading, setSearchQuery, setActiveTag } = useBoard();
  const zoom = useBoardZoom();
  const displayedTasks = filteredTasks ?? tasks;

  const [modalOpen, setModalOpen] = useState(false);
  const [defaultStatus, setDefaultStatus] = useState("backlog");

  const [columns, setColumns] = useState(() => {
    try {
      const saved = localStorage.getItem("columns");
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : COLUMNS;
    } catch {
      return COLUMNS;
    }
  });

  const [showinput, setShowinput] = useState(false);
  const [columnName, setColumnName] = useState("");
  const [mobileCol, setMobileCol] = useState("all");
  const inputRef = useRef(null);

  useEffect(() => {
    if (showinput) {
      inputRef.current?.focus();
    }
  }, [showinput]);

  useEffect(() => {
    const handler = (e) => {
      if (e.key.toLowerCase() === "n" && !e.target.matches("input, textarea")) {
        setDefaultStatus("backlog");
        setModalOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Arrow keys move the keyboard focus between cards: up and down inside a
  // column, left and right to the next column that has cards. Enter clicks the
  // focused card, so it opens the task (or toggles it in selection mode).
  // Works on the cards as rendered, so search, filters and sorting apply.
  useEffect(() => {
    const KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"];
    const handler = (e) => {
      if (!KEYS.includes(e.key)) return;
      // A keyboard drag in progress handles the arrows itself
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable='true']")) return;
      // Any open modal (task, shortcuts, new column) uses a full-screen overlay
      if (document.querySelector(".fixed.inset-0")) return;

      const cols = [...document.querySelectorAll("[data-rfd-droppable-id]")]
        .map((col) => [...col.querySelectorAll("[data-rfd-drag-handle-draggable-id]")])
        .filter((cards) => cards.length > 0);
      if (cols.length === 0) return;

      const current = document.activeElement?.closest?.("[data-rfd-drag-handle-draggable-id]");
      let col = cols.findIndex((cards) => cards.includes(current));
      let row = col === -1 ? -1 : cols[col].indexOf(current);

      if (e.key === "Enter") {
        if (col === -1) return;
        e.preventDefault();
        current.click();
        return;
      }

      e.preventDefault();
      if (col === -1) {
        col = 0;
        row = 0;
      } else if (e.key === "ArrowDown") {
        row = Math.min(row + 1, cols[col].length - 1);
      } else if (e.key === "ArrowUp") {
        row = Math.max(row - 1, 0);
      } else {
        col = Math.min(Math.max(col + (e.key === "ArrowRight" ? 1 : -1), 0), cols.length - 1);
        row = Math.min(row, cols[col].length - 1);
      }
      const next = cols[col][row];
      next.focus();
      next.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const getTasksByStatus = (status) =>
    displayedTasks
      .filter((t) => t.status === status)
      .filter(
        (t) =>
          priorityFilter === "all" ||
          t.priority?.toLowerCase() === priorityFilter
      )
      .sort((a, b) => a.order - b.order);

  const visibleColumns = focusMode
    ? columns.filter((col) => col.toLowerCase() !== "done")
    : columns;

  const isEmpty = visibleColumns.every(
    (col) => getTasksByStatus(col).length === 0
  );

  const totalTasks = allTasks.length;

  const playDoneSound = () => {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      const ctx = new AudioContextClass();
      const notes = [523, 659, 784];
      notes.forEach((frequency, index) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        const startTime = ctx.currentTime + index * 0.1;
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.frequency.value = frequency;
        oscillator.type = "sine";
        gain.gain.setValueAtTime(0.2, startTime);
        gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.4);
        oscillator.start(startTime);
        oscillator.stop(startTime + 0.4);
      });
    } catch {
      // Audio playback failed
    }
  };

  const onDragEnd = async (result) => {
    const { destination, source, draggableId } = result;

    if (!destination) return;

    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    // Checked before anything moves, so a refused drop leaves the board as it was
    if (
      destination.droppableId !== source.droppableId &&
      isColumnFull(allTasks, destination.droppableId)
    ) {
      const limit = columnLimit(destination.droppableId);
      toast.error(`That column is full (${limit}/${limit}), move a task on first`);
      return;
    }

    const sourceTasks = Array.from(getTasksByStatus(source.droppableId));
    const destTasks =
      source.droppableId === destination.droppableId
        ? sourceTasks
        : Array.from(getTasksByStatus(destination.droppableId));

    const idMatch = (task) => String(task._id) === String(draggableId);

    const moved =
      sourceTasks[source.index] && idMatch(sourceTasks[source.index])
        ? sourceTasks[source.index]
        : sourceTasks.find(idMatch) || displayedTasks.find(idMatch);

    if (!moved) return;

    if (
      destination.droppableId === "done" &&
      source.droppableId !== "done"
    ) {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.8 } });
      playDoneSound();
      onTaskCompleted?.(moved);
    }

    const sourceIndex = sourceTasks.findIndex(
      (t) => String(t._id) === String(moved._id)
    );

    if (sourceIndex !== -1) {
      sourceTasks.splice(sourceIndex, 1);
    }

    if (source.droppableId === destination.droppableId) {
      sourceTasks.splice(destination.index, 0, moved);
      await Promise.all(
        sourceTasks.map((task, index) =>
          updateTask(task._id, {
            status: source.droppableId,
            order: index,
          })
        )
      );
      return;
    }

    destTasks.splice(destination.index, 0, {
      ...moved,
      status: destination.droppableId,
    });

    await Promise.all([
      ...sourceTasks.map((task, index) =>
        updateTask(task._id, {
          status: source.droppableId,
          order: index,
        })
      ),
      ...destTasks.map((task, index) =>
        updateTask(task._id, {
          status: destination.droppableId,
          order: index,
        })
      ),
    ]);
  };

  const handleAddTask = (columnId) => {
    setDefaultStatus(columnId);
    setModalOpen(true);
  };

  const normalizedColumnName = columnName.trim().toLowerCase();
  const isDuplicateColumn =
    Boolean(normalizedColumnName) &&
    columns.some((col) => col.trim().toLowerCase() === normalizedColumnName);

  const handleSubmit = () => {
    if (!normalizedColumnName || isDuplicateColumn) return;
    setColumns((prev) =>
      prev.some((col) => col.trim().toLowerCase() === normalizedColumnName)
        ? prev
        : [...prev, normalizedColumnName]
    );
    setColumnName("");
    setShowinput(false);
  };

  const handleCancel = () => {
    setShowinput(false);
    setColumnName("");
  };

  useEffect(() => {
    localStorage.setItem("columns", JSON.stringify(columns));
  }, [columns]);

  return (
    <>
      {showinput && (
        <div
          className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={handleCancel}
          onKeyDown={(e) => {
            if (e.key === "Escape") handleCancel();
            if (e.key === "Enter" && normalizedColumnName && !isDuplicateColumn) {
              handleSubmit();
            }
          }}
        >
          <div
            className="modal-panel flex flex-col bg-white border border-zinc-200 rounded-xl p-5 w-full max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-900 font-mono-code">
                Add New Column
              </h3>
              <button onClick={handleCancel} className="text-zinc-500 hover:text-zinc-900">
                <XIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-col mb-4">
              <input
                ref={inputRef}
                type="text"
                placeholder="e.g. testing, deployment"
                value={columnName}
                onChange={(e) => setColumnName(e.target.value)}
                aria-invalid={isDuplicateColumn}
                className={`border rounded-lg px-3 py-2 bg-zinc-50 text-xs font-mono-code text-zinc-900 placeholder-zinc-400 focus:bg-white focus:outline-none ${
                  isDuplicateColumn
                    ? "border-rose-500 focus:border-rose-500"
                    : "border-zinc-300 focus:border-blue-500"
                }`}
              />
              {isDuplicateColumn && (
                <p role="alert" className="mt-1.5 text-[11px] font-mono-code text-rose-600">
                  Column already exists
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCancel}
                className="px-3 py-1.5 text-xs text-zinc-600 hover:text-zinc-900 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!normalizedColumnName || isDuplicateColumn}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-xs font-medium transition disabled:opacity-50"
              >
                Create Column
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Column Quick-Filter Bar */}
      <div className="md:hidden flex items-center gap-1.5 px-3 py-2 bg-white border-b border-zinc-200 overflow-x-auto no-print">
        <button
          type="button"
          onClick={() => setMobileCol("all")}
          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-mono-code border transition ${
            mobileCol === "all"
              ? "bg-black text-white border-black"
              : "bg-zinc-50 text-zinc-700 border-zinc-200"
          }`}
        >
          All ({displayedTasks.length})
        </button>
        {visibleColumns.map((col) => {
          const count = getTasksByStatus(col).length;
          return (
            <button
              key={col}
              type="button"
              onClick={() => setMobileCol(col)}
              className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-mono-code border transition ${
                mobileCol === col
                  ? "bg-black text-white border-black"
                  : "bg-zinc-50 text-zinc-700 border-zinc-200"
              }`}
            >
              {MOBILE_COL_LABELS[col] || col} ({count})
            </button>
          );
        })}
      </div>

      <DragDropContext onDragEnd={onDragEnd}>
        <div className="board flex flex-col md:flex-row gap-4 p-3 sm:p-5 overflow-x-hidden md:overflow-x-auto overflow-y-auto h-full min-h-[320px] md:min-h-[calc(100vh-140px)] bg-[var(--bg)]">
          {totalTasks > 0 && isEmpty ? (
            <div className="flex flex-col items-center justify-center w-full py-16 text-center my-auto">
              <div className="w-10 h-10 rounded-lg bg-zinc-200/80 text-zinc-600 flex items-center justify-center mb-3">
                <SearchIcon className="w-5 h-5" />
              </div>

              <h3 className="text-sm font-semibold text-zinc-900 mb-1">
                No matching tasks found
              </h3>

              <p className="text-xs text-zinc-600 font-mono-code">
                Adjust your search query or filter tags to reveal tasks.
              </p>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setActiveTag(null);
                }}
                className="mt-4 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono-code text-zinc-200 transition"
              >
                Clear filters
              </button>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setActiveTag(null);
                }}
                className="mt-4 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-mono-code text-white transition"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              {visibleColumns.map((col) => (
                <div
                  key={col}
                  className={
                    mobileCol !== "all" && mobileCol !== col
                      ? "hidden md:block"
                      : "block"
                  }
                >
                  <Column
                    columnId={col}
                    tasks={getTasksByStatus(col)}
                    onSelectTask={onSelectTask}
                    onStartFlow={onStartFlow}
                    onAddTask={handleAddTask}
                    isActive={columns.indexOf(col) === activeCol}
                    columns={columns}
                  />
                </div>
              ))}

              {/* Add Column Button */}
              <div
                style={zoom !== 1 ? { zoom } : undefined}
                className="flex-shrink-0 w-full md:w-72 flex items-start pb-6 md:pb-0"
              >
                <button
                  type="button"
                  onClick={() => setShowinput(true)}
                  className="btn-tactile w-full py-2.5 px-3 border border-dashed border-zinc-300 hover:border-zinc-400 bg-white/70 hover:bg-white hover:shadow-sm rounded-xl text-xs font-mono-code text-zinc-600 hover:text-zinc-900 flex items-center justify-center gap-1.5"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>New Column</span>
                </button>
              </div>
            </>
          )}
        </div>
      </DragDropContext>

      {modalOpen && (
        <TaskModal
          mode="create"
          defaultStatus={defaultStatus}
          onClose={() => setModalOpen(false)}
          onSave={async (data) => {
            await addTask(data);
            setModalOpen(false);
          }}
        />
      )}
    </>
  );
};

export default KanbanBoard;
