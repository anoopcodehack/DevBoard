const QUEUE_KEY = "devboard_offline_queue";
const CACHE_KEY = "devboard_tasks_cache";

export const readOfflineQueue = () => {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const writeOfflineQueue = (queue) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("devboard-offline-queue-changed", {
          detail: { count: queue.length },
        }),
      );
    }
  } catch {
    // Ignore storage quota errors
  }
};

export const enqueueMutation = (mutation) => {
  const queue = readOfflineQueue();
  const next = [...queue, { ...mutation, queuedAt: Date.now() }];
  writeOfflineQueue(next);
  return next;
};

export const cacheTasksSnapshot = (tasks) => {
  try {
    if (Array.isArray(tasks)) {
      localStorage.setItem(CACHE_KEY, JSON.stringify(tasks));
    }
  } catch {
    // Ignore storage errors
  }
};

export const readCachedTasks = () => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const isOfflineOrNetworkError = (err) => {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!err) return false;
  return !err.response && (err.code === "ERR_NETWORK" || /network/i.test(err.message || ""));
};

/**
 * Replays queued create/update/delete mutations sequentially against the server,
 * remapping temporary offline IDs (`offline-...`) to created MongoDB `_id`s.
 */
export const flushOfflineQueue = async (handlers) => {
  const queue = readOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const idMap = new Map();
  let synced = 0;
  const remaining = [];

  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i];
    try {
      if (item.type === "create") {
        const created = await handlers.create(item.payload);
        if (item.tempId && created?._id) {
          idMap.set(item.tempId, created._id);
        }
        synced += 1;
      } else if (item.type === "update") {
        const realId = idMap.get(item.id) || item.id;
        await handlers.update(realId, item.updates);
        synced += 1;
      } else if (item.type === "delete") {
        const realId = idMap.get(item.id) || item.id;
        if (!String(realId).startsWith("offline-")) {
          await handlers.remove(realId);
        }
        synced += 1;
      }
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        remaining.push(...queue.slice(i));
        break;
      }
      // Drop permanently invalid offline mutations after non-network rejection
    }
  }

  writeOfflineQueue(remaining);
  return { synced, remaining: remaining.length };
};
