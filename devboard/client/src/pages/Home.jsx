import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useGithubStars } from "../hooks/useGithubStars";
import InteractivePlayground from "../components/Home/InteractivePlayground";
import {
  GithubIcon,
  ArrowUpRightIcon,
  CodeIcon,
  TimerIcon,
  TerminalIcon,
  LayersIcon,
  TargetIcon,
} from "../components/common/Icons";

const Home = () => {
  const navigate = useNavigate();
  const { stars, loading: starsLoading } = useGithubStars();
  const [heroGlow, setHeroGlow] = useState({ x: 75, y: 30, active: false });

  useEffect(() => {
    document.title = "DevBoard — Developer Kanban & Workspaces";
    const apiBase = import.meta.env.VITE_API_URL?.trim()?.replace(/\/+$/, "") || "";
    fetch(`${apiBase}/api/v1/health`).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-white text-zinc-900 font-sans selection:bg-purple-500/20 selection:text-zinc-900 relative">
      {/* Top Navbar */}
      <header className="w-full bg-white/90 backdrop-blur-md border-b border-zinc-200/80 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-10">
            <Link to="/" className="flex items-center gap-2 group">
              <span className="font-extrabold text-xl tracking-tight text-black uppercase font-sans">
                DEVBOARD
              </span>
              <span className="w-2.5 h-4 bg-black inline-block group-hover:scale-105 transition-transform" />
            </Link>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600">
              <a href="#features" className="hover:text-black transition">
                Features
              </a>
              <Link to="/login" className="hover:text-black transition">
                Sign In
              </Link>
              <a
                href="https://github.com/anoopcodehack/DevBoard"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-black transition"
              >
                GitHub
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="https://github.com/anoopcodehack/DevBoard"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-tactile flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono-code text-zinc-800 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200/80"
              title="GitHub Star Count"
            >
              <GithubIcon className="w-3.5 h-3.5" />
              {!starsLoading && stars !== null && (
                <span className="font-semibold">{stars}</span>
              )}
              <span>Star</span>
            </a>

            <button
              type="button"
              onClick={() => navigate("/login")}
              className="btn-tactile px-4 py-1.5 rounded-full text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200/80"
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => navigate("/login?mode=signup")}
              className="btn-tactile px-4 py-1.5 rounded-full text-xs font-medium text-white bg-black hover:bg-zinc-800 border border-black shadow-xs hover:shadow-md"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-20">
        {/* Hero Card */}
        <div
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            setHeroGlow({ x, y, active: true });
          }}
          onMouseLeave={() =>
            setHeroGlow((prev) => ({ ...prev, active: false }))
          }
          className="fade-up w-full rounded-2xl md:rounded-3xl p-8 sm:p-14 md:p-20 relative overflow-hidden bg-silk-iridescent silk-sheen border border-purple-200/50 shadow-xl shadow-purple-200/20 min-h-[500px] md:min-h-[560px] flex flex-col justify-center"
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none transition-opacity duration-500"
            style={{
              opacity: heroGlow.active ? 0.55 : 0.3,
              background: `radial-gradient(520px circle at ${heroGlow.x}% ${heroGlow.y}%, rgba(255, 255, 255, 0.72), transparent 65%)`,
            }}
          />

          <div className="relative z-10 mb-8 sm:mb-10">
            <a
              href="#features"
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium text-zinc-800 bg-white/80 hover:bg-white backdrop-blur-md border border-white/80 shadow-xs transition"
            >
              <span>
                Open-source MERN Kanban with Code Snippets, GitHub Sync & Pomodoro
              </span>
              <ArrowUpRightIcon className="w-3.5 h-3.5 text-zinc-600" />
            </a>
          </div>

          <h1 className="relative z-10 text-4xl sm:text-6xl md:text-7xl font-bold tracking-tight text-zinc-950 leading-[1.08] mb-6 max-w-3xl">
            Ship code,
            <br />
            not status meetings.
          </h1>

          <p className="relative z-10 text-base sm:text-lg md:text-xl text-zinc-800/90 font-normal leading-relaxed max-w-xl mb-10">
            Track tasks, attach syntax-highlighted snippets, import GitHub issues,
            and stay in flow with a built-in Pomodoro timer.
          </p>

          <div className="relative z-10 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/login?mode=signup")}
              className="btn-tactile inline-flex items-center gap-2.5 px-6 py-3 rounded-full text-sm font-medium text-white bg-black hover:bg-zinc-800 shadow-md shadow-black/20 hover:shadow-lg hover:shadow-black/25"
            >
              <TerminalIcon className="w-4 h-4" />
              <span>Create Free Account →</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/login")}
              className="btn-tactile px-6 py-3 rounded-full text-sm font-medium text-zinc-900 bg-white hover:bg-zinc-50 border border-white/80 shadow-sm hover:shadow-md"
            >
              Sign In
            </button>

            <a
              href="#playground"
              className="btn-tactile px-5 py-3 rounded-full text-sm font-medium text-zinc-800 bg-white/75 hover:bg-white border border-white/80"
            >
              Try Live Demo ↓
            </a>
          </div>
        </div>

        {/* Live Interactive Playground */}
        <InteractivePlayground />

        {/* Core Features */}
        <section id="features" className="mt-16 sm:mt-24">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-mono-code uppercase tracking-wider text-blue-600 font-semibold bg-blue-50 border border-blue-200/60 px-3 py-1 rounded-full">
              Built Specifically For Engineers
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 mt-4">
              Everything developers need to stay in flow
            </h2>
            <p className="text-sm text-zinc-500 mt-2">
              Run snippets inside cards, convert stack traces into bug cards, auto-move tasks from Git commits, and scan codebases for TODOs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="group surface-3d p-6 rounded-2xl bg-white border border-zinc-200/90 hover:border-purple-200">
              <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                <CodeIcon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-zinc-900 mb-1.5">
                Live Sandboxed Snippet Runner
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Attach JS, HTML, CSS, TS, Python, or SQL snippets and execute web/JS code safely inside an isolated sandbox iframe.
              </p>
            </div>

            <div className="group surface-3d p-6 rounded-2xl bg-white border border-zinc-200/90 hover:border-rose-200">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                <TerminalIcon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-zinc-900 mb-1.5">
                Stack Trace → Instant Bug Card
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Paste any Node, React, or Python error log to auto-extract the error headline, file:line location, priority, and debugging subtasks.
              </p>
            </div>

            <div className="group surface-3d p-6 rounded-2xl bg-white border border-zinc-200/90 hover:border-emerald-200">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                <GithubIcon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-zinc-900 mb-1.5">
                Zero-Click Git &amp; PR Sync
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Commits with wip #DB-xxxx or fixes #DB-xxxx and GitHub pull requests advance cards automatically in real time.
              </p>
            </div>

            <div className="group surface-3d p-6 rounded-2xl bg-white border border-zinc-200/90 hover:border-blue-200">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                <TargetIcon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-zinc-900 mb-1.5">
                Subtasks &amp; Start Flow Mode
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Focus on one card at a time with checklists, a dedicated Pomodoro timer, and automatic Daily Standup session logs.
              </p>
            </div>

            <div className="group surface-3d p-6 rounded-2xl bg-white border border-zinc-200/90 hover:border-zinc-300">
              <div className="w-10 h-10 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-800 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                <LayersIcon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-zinc-900 mb-1.5">
                CLI // TODO: Scanner
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Generate a personal API token and scan ./src from your terminal to turn // TODO and // FIXME comments into tasks.
              </p>
            </div>

            <div className="group surface-3d p-6 rounded-2xl bg-white border border-zinc-200/90 hover:border-amber-200">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                <TimerIcon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-zinc-900 mb-1.5">
                Pomodoro, XP &amp; Analytics
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Track completion velocity heatmaps, sprint burndown, resolution cycle time, and export standups or PDFs in one click.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800 bg-black py-8 px-6 text-center text-xs text-zinc-300 font-mono-code">
        DevBoard · Open source Kanban for developers with code snippets, GitHub
        sync &amp; Pomodoro timer
      </footer>
    </div>
  );
};

export default Home;
