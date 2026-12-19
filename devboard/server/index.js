const express = require("express");
const http = require("http");
const crypto = require("crypto");
const dns = require("dns");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const dotenv = require("dotenv");
const { rateLimit } = require("express-rate-limit");
const { Server } = require("socket.io");
const { API_VERSION } = require("./config/constants");
const responseTime = require("./middleware/responseTime");
const User = require("./models/User");
const Project = require("./models/Project");

dotenv.config();

// Windows/c-ares can default to loopback DNS (127.0.0.1), breaking mongodb+srv SRV lookups.
if (dns.getServers().every((ip) => ip === "127.0.0.1" || ip === "::1")) {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

// Fail fast instead of crashing on the first DB query or login.
// PORT is optional, the server falls back to 5000.
const REQUIRED_ENV = ["MONGO_URI", "JWT_SECRET"];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
  console.error("[ERROR] Missing required environment variables:", missingEnv.join(", "));
  console.error("[HINT] Copy server/.env.example to server/.env and fill in the values");
  process.exit(1);
}

const envOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://dev-board-kappa.vercel.app",
  ...envOrigins,
];

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, "");
  return (
    allowedOrigins.includes(normalized) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)
  );
};

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." },
});

const app = express();
app.set("trust proxy", 1);
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  },
});

// Make io available to route handlers (req.app.get("io"))
app.set("io", io);

app.use(responseTime);
app.use(morgan("dev"));
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    exposedHeaders: ["X-Response-Time"],
  }),
);

app.use(
  express.json({
    verify: (req, _res, body) => {
      if (/\/github\/webhook\/?$/.test(req.path)) {
        req.rawBody = Buffer.from(body);
      }
    },
  }),
);
app.use(limiter);

// Routes
app.use(`${API_VERSION}/auth`, require("./routes/auth"));
app.use(`${API_VERSION}/tasks`, require("./routes/tasks"));
app.use(`${API_VERSION}/sprints`, require("./routes/sprints"));
app.use(`${API_VERSION}/github`, require("./routes/github"));
app.use(`${API_VERSION}/ai`, require("./routes/ai"));
app.use(`${API_VERSION}/share`, require("./routes/share"));
app.use(`${API_VERSION}/projects`, require("./routes/projects"));

// Backward compatibility aliases
app.use("/api/auth", require("./routes/auth"));
app.use("/api/tasks", require("./routes/tasks"));
app.use("/api/sprints", require("./routes/sprints"));
app.use("/api/github", require("./routes/github"));
app.use("/api/ai", require("./routes/ai"));
app.use("/api/share", require("./routes/share"));
app.use("/api/projects", require("./routes/projects"));

// Health check — no auth required
app.get(`${API_VERSION}/health`, (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    mongodb:
      mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    memory: {
      heapUsed: `${Math.round(mem.heapUsed / 1024 / 1024)}MB`,
      heapTotal: `${Math.round(mem.heapTotal / 1024 / 1024)}MB`,
      rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
    },
  });
});

app.get("/", (req, res) => res.json({ message: "DevBoard API running" }));

const onlineSockets = new Set();
const focusRooms = new Map();

const serializeFocusRoom = (roomId) => {
  const room = focusRooms.get(roomId);
  if (!room) return null;
  return {
    roomId,
    participants: [...room.participants.values()],
    timer: room.timer,
  };
};

io.use(async (socket, next) => {
  try {
    const rawAuth =
      socket.handshake.auth?.token || socket.handshake.headers?.authorization || "";
    const token = String(rawAuth).replace(/^Bearer\s+/i, "").trim();
    if (!token) return next(new Error("Authentication error"));

    let user = null;
    if (token.startsWith("db_live_")) {
      const apiTokenHash = crypto.createHash("sha256").update(token).digest("hex");
      user = await User.findOne({ apiTokenHash }).select("_id name");
    } else {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const found = await User.findById(decoded.id).select("_id name tokenVersion");
      if (found && decoded.tokenVersion === found.tokenVersion) {
        user = found;
      }
    }

    if (!user) return next(new Error("Authentication error"));
    socket.userId = String(user._id);
    socket.userName = user.name || "Developer";
    next();
  } catch {
    next(new Error("Authentication error"));
  }
});

io.on("connection", async (socket) => {
  console.log("client connected:", socket.id);
  socket.join(`user:${socket.userId}`);
  try {
    const projects = await Project.find({
      $or: [{ owner: socket.userId }, { "members.user": socket.userId }],
    })
      .select("_id")
      .lean();
    for (const p of projects) {
      socket.join(`project:${p._id}`);
    }
  } catch {
    // Non-fatal if project lookup fails on handshake
  }
  onlineSockets.add(socket.id);
  io.emit("users:online", onlineSockets.size);

  const leaveFocusRoom = (roomId) => {
    const cleanId = String(roomId || "").trim();
    if (!cleanId) return;
    const room = focusRooms.get(cleanId);
    if (!room) return;
    room.participants.delete(socket.id);
    socket.leave(`focus:${cleanId}`);
    if (room.participants.size === 0) {
      focusRooms.delete(cleanId);
    } else {
      io.to(`focus:${cleanId}`).emit("focus:room-state", serializeFocusRoom(cleanId));
    }
  };

  socket.on("focus:join", ({ roomId, taskTitle = "" } = {}) => {
    const cleanId = String(roomId || "").trim().slice(0, 64);
    if (!cleanId) return;
    if (socket.focusRoomId && socket.focusRoomId !== cleanId) {
      leaveFocusRoom(socket.focusRoomId);
    }
    socket.focusRoomId = cleanId;
    socket.join(`focus:${cleanId}`);
    if (!focusRooms.has(cleanId)) {
      focusRooms.set(cleanId, {
        participants: new Map(),
        timer: {
          secondsLeft: 25 * 60,
          isRunning: false,
          isBreak: false,
          updatedAt: Date.now(),
        },
      });
    }
    const room = focusRooms.get(cleanId);
    room.participants.set(socket.id, {
      socketId: socket.id,
      userId: socket.userId,
      name: socket.userName,
      taskTitle: String(taskTitle || "").trim().slice(0, 120),
    });
    io.to(`focus:${cleanId}`).emit("focus:room-state", serializeFocusRoom(cleanId));
  });

  socket.on("focus:task", ({ roomId, taskTitle = "" } = {}) => {
    const cleanId = String(roomId || socket.focusRoomId || "").trim();
    const room = focusRooms.get(cleanId);
    const participant = room?.participants.get(socket.id);
    if (!room || !participant) return;
    participant.taskTitle = String(taskTitle || "").trim().slice(0, 120);
    io.to(`focus:${cleanId}`).emit("focus:room-state", serializeFocusRoom(cleanId));
  });

  socket.on("focus:timer", ({ roomId, secondsLeft, isRunning, isBreak } = {}) => {
    const cleanId = String(roomId || socket.focusRoomId || "").trim();
    const room = focusRooms.get(cleanId);
    if (!room) return;
    const safeSeconds = Math.max(0, Math.min(3600, Math.round(Number(secondsLeft) || 0)));
    room.timer = {
      secondsLeft: safeSeconds,
      isRunning: Boolean(isRunning),
      isBreak: Boolean(isBreak),
      updatedAt: Date.now(),
    };
    io.to(`focus:${cleanId}`).emit("focus:room-state", serializeFocusRoom(cleanId));
  });

  socket.on("focus:celebrate", ({ roomId } = {}) => {
    const cleanId = String(roomId || socket.focusRoomId || "").trim();
    if (!cleanId) return;
    io.to(`focus:${cleanId}`).emit("focus:celebrate", {
      by: socket.userName,
      at: Date.now(),
    });
  });

  socket.on("focus:leave", ({ roomId } = {}) => {
    const target = roomId || socket.focusRoomId;
    socket.focusRoomId = null;
    leaveFocusRoom(target);
  });

  socket.on("disconnect", () => {
    if (socket.focusRoomId) {
      leaveFocusRoom(socket.focusRoomId);
    }
    onlineSockets.delete(socket.id);
    io.emit("users:online", onlineSockets.size);
  });
});

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("[INFO] MongoDB connected");
    // change app.listen to server.listen
    server.listen(process.env.PORT || 5000, () =>
      console.log(`[INFO] Server running on port ${process.env.PORT || 5000}`),
    );
  })
  .catch((err) => console.error("[ERROR] MongoDB error:", err));

mongoose.connection.on("disconnected", () => {
  console.log("[WARN] MongoDB disconnected! Reconnecting...");

  setTimeout(() => {
    mongoose.connect(process.env.MONGO_URI).catch((err) => {
      console.error("[ERROR] MongoDB reconnection failed:", err);
    });
  }, 5000);
});

mongoose.connection.on("reconnected", () => {
  console.log("[INFO] MongoDB reconnected!");
});

mongoose.connection.on("error", (err) => {
  console.error("[ERROR] MongoDB error:", err);
});
