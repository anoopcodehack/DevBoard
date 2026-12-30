import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import confetti from "canvas-confetti";
import { toast } from "react-toastify";
import { useBoard } from "../context/BoardContext";
import { getAvatarColor } from "../utils/avatarColor";
import {
  CheckIcon,
  CopyIcon,
  PauseIcon,
  PlayIcon,
  ResetIcon,
  TimerIcon,
  UsersIcon,
} from "../components/common/Icons";

const SPRINT_PRESETS = [15, 25, 45];

const formatClock = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  const mins = String(Math.floor(s / 60)).padStart(2, "0");
  const rem = String(s % 60).padStart(2, "0");
  return `${mins}:${rem}`;
};

const FocusRoom = () => {
  const { roomId } = useParams();
  const { user, allTasks = [] } = useBoard();
  const socketRef = useRef(null);

  const [participants, setParticipants] = useState([]);
  const [selectedTaskTitle, setSelectedTaskTitle] = useState("");
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [timer, setTimer] = useState({
    secondsLeft: 25 * 60,
    isRunning: false,
    isBreak: false,
  });
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    document.title = `Co-Focus Room (${roomId}) — DevBoard`;
    return () => {
      document.title = "DevBoard — Developer Workspace";
    };
  }, [roomId]);

  useEffect(() => {
    if (!user?.token || user.token === "mock-token") return;
    const socketUrl =
      import.meta.env.VITE_API_URL?.trim() ||
      (window.location.hostname === "localhost"
        ? "http://localhost:5000"
        : window.location.origin);

    const socket = io(socketUrl, {
      auth: { token: user.token },
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("focus:join", {
        roomId,
        taskTitle: selectedTaskTitle,
      });
    });

    socket.on("disconnect", () => setConnected(false));

    socket.on("focus:room-state", (state) => {
      if (!state) return;
      setParticipants(Array.isArray(state.participants) ? state.participants : []);
      if (state.timer) {
        const nextIsBreak = Boolean(state.timer.isBreak);
        const nextIsRunning = Boolean(state.timer.isRunning);
        const elapsedSec = nextIsRunning
          ? Math.floor((Date.now() - (state.timer.updatedAt || Date.now())) / 1000)
          : 0;
        const nextSecondsLeft = Math.max(0, (state.timer.secondsLeft ?? 25 * 60) - elapsedSec);
        if (!nextIsBreak && !nextIsRunning && SPRINT_PRESETS.includes(nextSecondsLeft / 60)) {
          setFocusMinutes(nextSecondsLeft / 60);
        }
        setTimer({
          secondsLeft: nextSecondsLeft,
          isRunning: nextIsRunning,
          isBreak: nextIsBreak,
        });
      }
    });

    socket.on("focus:celebrate", ({ by }) => {
      confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
      toast.success(`${by || "Teammate"} completed a focus sprint!`);
    });

    return () => {
      socket.emit("focus:leave", { roomId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, user?.token]);

  useEffect(() => {
    if (!timer.isRunning) return;
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (!prev.isRunning) return prev;
        if (prev.secondsLeft <= 1) {
          confetti({ particleCount: 85, spread: 70, origin: { y: 0.65 } });
          const nextSeconds = prev.isBreak ? focusMinutes * 60 : 5 * 60;
          socketRef.current?.emit("focus:timer", {
            roomId,
            secondsLeft: nextSeconds,
            isRunning: false,
            isBreak: !prev.isBreak,
          });
          socketRef.current?.emit("focus:celebrate", { roomId });
          return {
            secondsLeft: nextSeconds,
            isRunning: false,
            isBreak: !prev.isBreak,
          };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timer.isRunning, roomId, focusMinutes]);

  const emitTimer = (next) => {
    setTimer(next);
    socketRef.current?.emit("focus:timer", { roomId, ...next });
  };

  const handleSelectPreset = (mins) => {
    setFocusMinutes(mins);
    emitTimer({
      secondsLeft: mins * 60,
      isRunning: false,
      isBreak: false,
    });
  };

  const handleTaskChange = (title) => {
    setSelectedTaskTitle(title);
    socketRef.current?.emit("focus:task", { roomId, taskTitle: title });
  };

  const activeTasks = allTasks.filter((t) => t.status !== "done");
  const totalSec = timer.isBreak ? 5 * 60 : Math.max(focusMinutes * 60, timer.secondsLeft);
  const pct = Math.min(100, Math.max(0, Math.round(((totalSec - timer.secondsLeft) / totalSec) * 100)));

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-zinc-900 font-sans flex flex-col">
      <header className="w-full bg-white border-b border-zinc-200 px-5 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2">
            <span className="font-extrabold text-base tracking-tight text-black uppercase">
              DEVBOARD
            </span>
            <span className="w-2 h-3.5 bg-black inline-block" />
          </Link>
          <span className="text-xs font-mono-code px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 font-medium">
            Co-Focus · {roomId}
          </span>
          <span
            className={`text-[11px] font-mono-code flex items-center gap-1 ${
              connected ? "text-emerald-600" : "text-zinc-500"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connected ? "bg-emerald-500 animate-pulse" : "bg-zinc-400"
              }`}
            />
            <span>{connected ? `${participants.length} in room` : "Connecting..."}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard?.writeText(window.location.href);
              toast.success("Copied Focus Room invite link!");
            }}
            className="btn-tactile px-3 py-1.5 rounded-full bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 text-xs font-mono-code inline-flex items-center gap-1.5"
          >
            <CopyIcon className="w-3.5 h-3.5" />
            <span>Copy Invite</span>
          </button>
          <Link
            to="/"
            className="btn-tactile px-3.5 py-1.5 rounded-full bg-black text-white text-xs font-medium"
          >
            ← Board
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-5 py-8 space-y-6">
        {/* Synced Timer Card */}
        <section className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-xs text-center space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-[11px] font-mono-code uppercase tracking-wider text-zinc-700">
            <TimerIcon className="w-3.5 h-3.5 text-blue-600" />
            <span>{timer.isBreak ? "Shared Break" : "Synced Deep Work Sprint"}</span>
          </div>

          <div className="text-5xl sm:text-6xl font-extrabold font-mono-code tracking-wider text-zinc-950">
            {formatClock(timer.secondsLeft)}
          </div>

          <div className="max-w-md mx-auto w-full h-2 bg-zinc-100 border border-zinc-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                timer.isBreak ? "bg-emerald-500" : "bg-blue-600"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          {!timer.isRunning && !timer.isBreak && (
            <div className="flex items-center justify-center gap-1.5" role="group" aria-label="Sprint duration presets">
              {SPRINT_PRESETS.map((mins) => {
                const active = timer.secondsLeft === mins * 60;
                return (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectPreset(mins)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono-code border transition ${
                      active
                        ? "bg-black text-white border-black"
                        : "bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200"
                    }`}
                  >
                    {mins}m
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                emitTimer({
                  ...timer,
                  isRunning: !timer.isRunning,
                })
              }
              className="btn-tactile px-5 py-2.5 rounded-xl bg-black hover:bg-zinc-800 text-white text-xs font-mono-code font-medium inline-flex items-center gap-2"
            >
              {timer.isRunning ? <PauseIcon className="w-3.5 h-3.5" /> : <PlayIcon className="w-3.5 h-3.5" />}
              <span>{timer.isRunning ? "Pause Room Timer" : "Start Room Timer"}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                emitTimer({
                  secondsLeft: timer.isBreak ? 5 * 60 : focusMinutes * 60,
                  isRunning: false,
                  isBreak: timer.isBreak,
                })
              }
              className="btn-tactile px-3.5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 text-zinc-800 text-xs font-mono-code inline-flex items-center gap-1.5"
            >
              <ResetIcon className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() =>
                emitTimer({
                  secondsLeft: timer.isBreak ? focusMinutes * 60 : 5 * 60,
                  isRunning: false,
                  isBreak: !timer.isBreak,
                })
              }
              className="btn-tactile px-3.5 py-2.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-700 text-xs font-mono-code"
            >
              {timer.isBreak ? `Switch to Focus (${focusMinutes}m)` : "Switch to Break (5m)"}
            </button>

            <button
              type="button"
              onClick={() => socketRef.current?.emit("focus:celebrate", { roomId })}
              className="btn-tactile px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-mono-code inline-flex items-center gap-1.5"
            >
              <CheckIcon className="w-3.5 h-3.5" />
              <span>Celebrate Ship</span>
            </button>
          </div>
        </section>

        {/* Your Active Task Selector */}
        <section className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs space-y-2">
          <label className="block text-xs font-mono-code uppercase tracking-wider text-zinc-600 font-semibold">
            What are you working on in this room?
          </label>
          <select
            value={selectedTaskTitle}
            onChange={(e) => handleTaskChange(e.target.value)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900 focus:bg-white focus:border-blue-600 focus:outline-none"
          >
            <option value="">Select a DevBoard task (optional)...</option>
            {activeTasks.map((t) => (
              <option key={t._id} value={t.title}>
                {t.title}
              </option>
            ))}
          </select>
        </section>

        {/* Live Participants */}
        <section className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <UsersIcon className="w-4 h-4 text-blue-600" />
            <h2 className="text-xs font-mono-code uppercase tracking-wider font-semibold text-zinc-700">
              Developers Focusing Together ({participants.length})
            </h2>
          </div>

          {participants.length === 0 ? (
            <p className="text-xs font-mono-code text-zinc-500 py-2">
              Share the invite link above to focus with teammates in real time.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {participants.map((p) => (
                <div
                  key={p.socketId}
                  className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center gap-3"
                >
                  <div
                    className={`w-8 h-8 rounded-full ${getAvatarColor(p.name)} text-white flex items-center justify-center text-xs font-bold font-mono-code shrink-0`}
                  >
                    {(p.name || "D")[0].toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 truncate">
                      {p.name}
                    </p>
                    <p className="text-[11px] font-mono-code text-zinc-500 truncate">
                      {p.taskTitle || "In deep work"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default FocusRoom;
