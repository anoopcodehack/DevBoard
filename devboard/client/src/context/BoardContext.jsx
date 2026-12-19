import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import axios from "axios";
import { io } from "socket.io-client";

const BoardContext = createContext();

const DEMO_TASKS_KEY = "devboard_demo_tasks";

const DEFAULT_DEMO_TASKS = [
  {
    _id: "demo-1",
    title: "Set up preset themes",
    description: "Allow switching between Ocean, Forest, and Sunset board accents",
    status: "inprogress",
    priority: "high",
    tags: ["feature", "ui"],
    snippets: [
      {
        language: "javascript",
        code: `const applyTheme = (accent) => {\n  document.documentElement.style.setProperty("--accent", accent);\n};`,
      },
    ],
    pomodoroCount: 2,
    order: 0,
    createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 1800 * 1000).toISOString(),
  },
  {
    _id: "demo-2",
    title: "Review PR #491",
    description: "Check UI background consistency across board columns and modals",
    status: "backlog",
    priority: "medium",
    tags: ["review", "frontend"],
    pomodoroCount: 0,
    order: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const loadDemoTasks = () => {
  try {
    const saved = localStorage.getItem(DEMO_TASKS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_DEMO_TASKS;
};

const apiBaseUrl = import.meta.env.VITE_API_URL?.trim();
if (apiBaseUrl) {
  axios.defaults.baseURL = apiBaseUrl;
}

export const BoardProvider = ({ children }) => {
  const [allTasks, setAllTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeSprint, setActiveSprint] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlineUsers, setOnlineUsers] = useState(1);
  const [recentActivity, setRecentActivity] = useState([]);
  const [error, setError] = useState(null);
  const [activeTag, setActiveTag] = useState(null);

  // Require real authenticated user (clear any stale mock-token session)
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("devboard_user");
    if (!saved) return null;
    try {
      const parsed = JSON.parse(saved);
      if (!parsed || parsed.token === "mock-token") {
        localStorage.removeItem("devboard_user");
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  // Safe Token Extractor
  const getToken = () => {
    if (!user) return null;
    return user.token || user.jwt || (typeof user === "string" ? user : null);
  };

  const authHeaders = () => {
    const token = getToken();
    return {
      headers: { Authorization: token ? `Bearer ${token}` : "" },
    };
  };

  const fetchTasks = async () => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const { data } = await axios.get("/api/v1/tasks", authHeaders());
      setAllTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
        return;
      }
      setAllTasks([]);
      console.warn("Could not load tasks from server:", err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  const fetchActiveSprint = async () => {
    const token = getToken();
    if (!token || token === "mock-token") {
      setActiveSprint(null);
      return;
    }

    try {
      const { data } = await axios.get("/api/v1/sprints/active", authHeaders());
      setActiveSprint(data);
    } catch (err) {
      if (err.response?.status !== 401) {
        console.error("fetchActiveSprint failed:", err);
      }
      setActiveSprint(null);
    }
  };

  const viewTask = async (id) => {
    if (user.token === "mock-token") {
      const task = allTasks.find((item) => item._id === id);
      if (!task) return null;

      const seenBy = task.seenBy?.includes(user.id)
        ? task.seenBy
        : [...(task.seenBy || []), user.id];
      const viewedTask = { ...task, seenBy };
      setAllTasks((prev) =>
        prev.map((item) => (item._id === id ? viewedTask : item)),
      );
      return viewedTask;
    }

    const { data } = await axios.get(`/api/v1/tasks/${id}`, authHeaders());
    setAllTasks((prev) =>
      prev.map((task) => (task._id === id ? data : task)),
    );
    return data;
  };

  useEffect(() => {
    if (user?.token === "mock-token") {
      try {
        localStorage.setItem(DEMO_TASKS_KEY, JSON.stringify(allTasks));
      } catch {
        // ignore storage errors
      }
    }
  }, [allTasks, user]);

  const authKey = user?.token || "";

  useEffect(() => {
    const token = user?.token || user?.jwt;
    if (token && token !== "mock-token") {
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
    } else {
      delete axios.defaults.headers.common["Authorization"];
    }
  }, [authKey, user?.jwt]);

  useEffect(() => {
    if (user && user.token !== "mock-token") {
      fetchTasks();
      fetchActiveSprint();
    } else if (user?.token === "mock-token") {
      setAllTasks(loadDemoTasks());
      setLoading(false);
      setActiveSprint(null);
    } else {
      setLoading(false);
      setActiveSprint(null);
    }
  }, [authKey]);

  // Real-time board sync via Socket.IO
  useEffect(() => {
    if (!user || user.token === "mock-token") {
      setOnlineUsers(1);
      return;
    }

    const socketUrl =
      import.meta.env.VITE_API_URL?.trim() ||
      (window.location.hostname === "localhost"
        ? "http://localhost:5000"
        : window.location.origin);
    const socket = io(socketUrl, {
      auth: { token: getToken() },
    });

    socket.on("users:online", setOnlineUsers);
    socket.on("disconnect", () => setOnlineUsers(0));

    socket.on("task:created", (createdTask) => {
      setAllTasks((prev) =>
        prev.some((t) => String(t._id) === String(createdTask._id))
          ? prev
          : [...prev, createdTask],
      );
    });

    socket.on("task:updated", (updatedTask) => {
      setAllTasks((prev) =>
        prev.map((t) =>
          String(t._id) === String(updatedTask._id) ? updatedTask : t,
        ),
      );
    });

    socket.on("task:deleted", (deleted) => {
      if (!deleted?._id) return;
      setAllTasks((prev) =>
        prev.filter((t) => String(t._id) !== String(deleted._id)),
      );
    });

    // Live team activity for the navbar ticker
    socket.on("activity:new", (activity) => {
      setRecentActivity((prev) => [activity, ...prev].slice(0, 10));
    });

    return () => {
      socket.disconnect();
    };
  }, [user]);

  const addTask = async (taskData) => {
    try {
      if (user.token === "mock-token") {
        const now = new Date().toISOString();
        const newTask = {
          ...taskData,
          _id: Date.now().toString(),
          pomodoroCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        setAllTasks((prev) => [...prev, newTask]);
        return;
      }
      const { data } = await axios.post("/api/v1/tasks", taskData, authHeaders());
      setAllTasks((prev) =>
        prev.some((t) => String(t._id) === String(data._id))
          ? prev
          : [...prev, data],
      );
    } catch (err) {
      console.error("addTask failed", err);
      if (err.response?.status === 429) {
        setError('Too many requests — slow down a bit!');
      } else {
        setError('Failed to add task. Try again!');
      }
      throw err;
    }
  };

  const updateTask = async (id, updates) => {
    try {
      if (user.token === "mock-token") {
        setAllTasks((prev) =>
          prev.map((t) => {
            if (t._id !== id) return t;
            const moved = updates.status && updates.status !== t.status;
            return {
              ...t,
              ...updates,
              updatedAt: new Date().toISOString(),
              ...(moved && { previousStatus: t.status }),
            };
          }),
        );
        return;
      }
      const { data } = await axios.put(
        `/api/v1/tasks/${id}`,
        updates,
        authHeaders(),
      );
      setAllTasks((prev) => prev.map((t) => (t._id === id ? data : t)));
    } catch (err) {
      console.error("updateTask failed:", err);
      throw err;
    }
  };

  const deleteTask = async (id) => {
    try {
      if (user.token === "mock-token") {
        setAllTasks((prev) => prev.filter((t) => t._id !== id));
        return;
      }
      await axios.delete(`/api/v1/tasks/${id}`, authHeaders());
      setAllTasks((prev) => prev.filter((t) => t._id !== id));
    } catch (err) {
      console.error("deleteTask failed:", err);
      throw err;
    }
  };

  const addSnippet = async (taskId, snippet) => {
    if (user.token === "mock-token") {
      setAllTasks((prev) =>
        prev.map((t) =>
          t._id === taskId
            ? {
                ...t,
                snippets: [...(t.snippets || []), snippet],
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      );
      return;
    }
    const { data } = await axios.post(
      `/api/v1/tasks/${taskId}/snippets`,
      snippet,
      authHeaders(),
    );
    setAllTasks((prev) => prev.map((t) => (t._id === taskId ? data : t)));
  };

  const toggleShareTask = async (taskId, enabled) => {
    const { data } = await axios.post(
      `/api/v1/tasks/${taskId}/share`,
      typeof enabled === "boolean" ? { enabled } : {},
      authHeaders(),
    );
    if (data?.task) {
      setAllTasks((prev) =>
        prev.map((t) => (String(t._id) === String(taskId) ? data.task : t)),
      );
    }
    return data;
  };

  const cloneSharedTask = async (shareId) => {
    const { data } = await axios.post(
      `/api/v1/tasks/clone/${shareId}`,
      {},
      authHeaders(),
    );
    if (data?._id) {
      setAllTasks((prev) =>
        prev.some((t) => String(t._id) === String(data._id))
          ? prev
          : [...prev, data],
      );
    }
    return data;
  };

  const login = (userData) => {
    const formattedUser = userData.token
      ? userData
      : { token: userData.token || userData.jwt, ...userData };

    setUser(formattedUser);
    localStorage.setItem("devboard_user", JSON.stringify(formattedUser));
  };

  const updateUser = (updates) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...updates };
      localStorage.setItem("devboard_user", JSON.stringify(next));
      return next;
    });
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("devboard_user");
    setAllTasks([]);
    setActiveSprint(null);
    setSearchQuery("");
    setRecentActivity([]);
  };

  const logoutAll = async () => {
    try {
      if (user?.token !== "mock-token") {
        await axios.post("/api/v1/auth/logout-all", {}, authHeaders());
      }
      logout();
    } catch (err) {
      console.error("logoutAll failed:", err);
      throw err;
    }
  };

  const tasks = useMemo(() => {
    let filtered = Array.isArray(allTasks) ? allTasks : [];

    if (activeTag) {
      filtered = filtered.filter((task) => task.tags?.includes(activeTag));
    }

    const query = searchQuery.trim().toLowerCase();

    if (!query) return filtered;

    const priorityLabel = (priority) => {
      if (!priority) return "";
      return `${priority} priority`;
    };

    return filtered.filter((task) => {
      const title = task.title?.toLowerCase() || "";
      const description = task.description?.toLowerCase() || "";
      const tags = task.tags?.join(" ").toLowerCase() || "";
      const priority = task.priority?.toLowerCase() || "";
      const priorityText = priorityLabel(task.priority).toLowerCase();
      // The snippets are the reason a task is often hard to find: their text is
      // collapsed on the card, so it is the one place a search could not reach.
      // Joined rather than checked one by one — a task matches or it does not,
      // which snippet carried the hit is the card's business, not the filter's.
      const snippets =
        task.snippets
          ?.map((snippet) => snippet?.code || "")
          .join("\n")
          .toLowerCase() || "";

      return (
        title.includes(query) ||
        description.includes(query) ||
        tags.includes(query) ||
        priority.includes(query) ||
        priorityText.includes(query) ||
        snippets.includes(query)
      );
    });
  }, [allTasks, searchQuery, activeTag]);

  return (
    <BoardContext.Provider
      value={{
        tasks,
        allTasks,
        activeSprint,
        loading,
        user,
        onlineUsers,
        recentActivity,
        searchQuery,
        setSearchQuery,
        activeTag,
        setActiveTag,
        addTask,
        updateTask,
        deleteTask,
        addSnippet,
        toggleShareTask,
        cloneSharedTask,
        login,
        updateUser,
        logout,
        logoutAll,
        fetchTasks,
        viewTask,
        error,
        setError,
      }}
    >
      {children}
    </BoardContext.Provider>
  );
};

export const useBoard = () => useContext(BoardContext);