# DevBoard

**A developer-first Kanban workspace built with the MERN stack.**

Track tasks, attach syntax-highlighted code snippets, import GitHub issues, collaborate in real time, and stay focused with a built-in Pomodoro timer — all in one place.

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)
[![Stack](https://img.shields.io/badge/Stack-MERN-blue.svg)](#tech-stack)
[![Contributors](https://img.shields.io/github/contributors/anoopcodehack/DevBoard)](https://github.com/anoopcodehack/DevBoard/graphs/contributors)
[![Stars](https://img.shields.io/github/stars/anoopcodehack/DevBoard?style=social)](https://github.com/anoopcodehack/DevBoard/stargazers)

🔗 **[Live Demo](https://dev-board-kappa.vercel.app)** · [Report a Bug](https://github.com/anoopcodehack/DevBoard/issues/new?labels=bug) · [Request a Feature](https://github.com/anoopcodehack/DevBoard/issues/new?labels=enhancement)

---

## Overview

Generic task boards are designed for managers, not software engineers. DevBoard keeps your code, issues, and focus metrics together — pairing a Light Pearl Kanban UI with embedded code snippets, GitHub issue import & commit webhooks, Socket.IO live sync, AI task helpers, and a per-task Pomodoro timer.

---

## Features

- **Engineering Student Campus Hub (`/campus`)** — Dedicated student workspace featuring 1-click starter packs (*DSA & LeetCode Grind*, *Semester Labs: DBMS & Python*, *Mini-Project Squad*, *Placement & Core CS*), DSA spaced-repetition queue (`+1d` / `+3d` / `+7d`), deadline countdown badges, **1-click Lab Record / Assignment PDF export** (with auto-filled SQL output), and Co-Focus **Study Squad Rooms**
- **Full-Page Developer & Student Profile (`/profile`)** — Academic & developer identity (College, Branch, Graduation Year, Headline, Bio, Skills chips), GitHub/LeetCode/LinkedIn/Portfolio links, public **Proof-of-Work Portfolio (`/share/board/:token`)**, CLI/VS Code/MCP tokens, webhooks, and session revocation (`logout-all`)
- **Kanban Board & Multi-Project Team Workspaces** — Drag-and-drop across Backlog, In Progress, In Review, and Completed with WIP limits, custom columns, batch select/move/tag, blocked-by dependencies, and **Team Project Workspaces** with shareable `/join/:inviteCode` invite links & Socket.IO room sync
- **Multi-Language Live Code Runner & Gists** — Attach syntax-highlighted snippets and execute **JavaScript**, **TypeScript** (Sucrase transpilation), **Python** (Pyodide WebAssembly), **SQL** (in-browser engine), and **HTML/CSS** safely inside a sandboxed runner, detect code smells, and publish secret GitHub Gists
- **Offline-First Mutation Queue** — Create, edit, and move cards when offline; mutations queue in `localStorage` with a live pending indicator and auto-sync back on reconnect
- **IDE & Terminal Ecosystem (`vscode-extension`, `npx` CLI & MCP)** — Use the DevBoard VS Code Extension (`Pause Flow Context`, `Capture Selection as Task`, status bar active card), run `npx devboard-cli` (`init`, `capture`, `scan`, `pause`, `resume`, `standup`, `hook`), or connect Cursor/Claude/Antigravity via `devboard-mcp`
- **Zod Runtime Validation & TypeScript Contracts** — Express routes validate payloads with Zod schemas, alongside TypeScript definitions (`client/src/types/devboard.d.ts`) and `node --test` unit suites (`npm test`)
- **One-Command Docker Self-Hosting** — Production `Dockerfile`s, Nginx reverse proxy (`/api` & `/socket.io`), and `docker-compose.yml` for local Mongo + API + Client deployment
- **Paste Stack Trace & Zero-Form Quick Capture (`Ctrl+V` anywhere)** — Paste a Node/JS/Python stack trace, GitHub issue/PR URL, `// TODO`, or quick note directly into the Dashboard Quick Capture bar (or press `Ctrl+V` anywhere on the board, or use the 1-click **Bug Bookmarklet**) to turn errors into structured bug cards instantly
- **Resume Where You Left Off (`pause` / `resume`)** — Save your active task, Git branch, modified files, last error, and next step from **Flow Mode** or CLI (`node cli/index.js pause`), then resume from the top **Resume Flow** banner or copy a full AI Resume Prompt for Cursor / Claude / Antigravity
- **Zero-Click Git Commit, PR Sync & Git Hooks** — Import open GitHub issues, auto-create tasks (`#task`, `#todo`, `#urgent`), move cards automatically from commits and PRs (`wip #DB-xxxx` → In Progress, `review #DB-xxxx` / PR opened → In Review, `fixes #DB-xxxx` / PR merged → Done), or run `node cli/index.js hook install` for automatic branch-switch snapshots & `#DB-xxxx` commit hints
- **Subtasks, Flow Mode & Live Co-Focus Rooms (`/focus/:roomId`)** — Break tasks into checklists, run solo Flow Mode with a per-task Pomodoro timer, or launch a live **Co-Focus Room** synced via Socket.IO so teammates share a 25:00 timer and active task presence in real time
- **DevBoard CLI (`capture`, `scan`, `pause`, `resume`, `standup`, `hook`)** — Generate a `db_live_` bearer token in your Developer Profile to capture crashes (`capture -- npm test`), scan `// TODO:` comments (`scan ./src`), save/resume git context, post Git + board standups (`standup --post`), or install local git hooks
- **Public Repro Cards (`/share/:shareId`), Proof-of-Work Board (`/share/board/:token`), README SVG Badge & Bug Intake** — Share login-free Repro cards with 1-click **Clone to My Board**, share a public board with 14-day velocity stats, embed a live **GitHub README Velocity SVG Badge** (`GET /api/v1/share/badge/:token.svg`), or enable **Zero-Signup Public Bug Intake** so testers can drop bug reports straight into your Backlog
- **Built-in MCP Server (`devboard-mcp`) & Copy AI Prompt** — Connect DevBoard directly to Cursor, Claude Code, or Antigravity via stdio MCP (`list_tasks`, `get_task`, `create_task`, `move_task_status`, `toggle_subtask`), or copy structured AI resume/fix prompts in 1 click from any card
- **Zero-Config CLI (`init`, `capture`, `scan`, `standup`) & Discord/Slack Webhooks** — Run `node cli/index.js init` to configure `.devboardrc.json`, pull last-24h Git commits into your Daily Standup in the app or CLI, and post updates straight to Discord/Slack
- **AI Task & Review Helpers** — Generate task descriptions, score task complexity (`1–10`), suggest code tags, and paste any `git diff` into **AI Diff → Checks** to auto-generate targeted review checklists using Google Gemini (with optional Anthropic Claude support for complexity scoring)
- **Pomodoro & Velocity Analytics** — 25/5 minute focus cycles with ambient rain audio, Activity Velocity heatmap, Sprint Burndown chart, Analytics dashboard, and XP/Level progression
- **Real-Time Collaboration** — Live board updates, online user count, team activity ticker, synced Co-Focus rooms, and pair-programming session links via Socket.IO
- **Developer Tools & Multi-Language Landing Page** — Command Palette (`Ctrl/Cmd + K`), voice task creation, 6-language Landing Page switcher (`English`, `हिन्दी`, `ಕನ್ನಡ`, `தமிழ்`, `తెలుగు`, `മലയാളം`), Developer Profile & webhooks (Zapier/n8n), CSV import/export, PDF/Markdown/JSON export, and QR task sharing
- **Authentication** — Dedicated Home & Sign In / Sign Up flow with Email/Password (`bcryptjs` + JWT), **Continue with Google**, **Continue with GitHub**, and multi-device session revocation (`logout-all`)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, `@hello-pangea/dnd`, `react-syntax-highlighter` |
| Backend | Node.js, Express, Socket.IO |
| Database | MongoDB, Mongoose |
| Auth & Security | JWT, `bcryptjs`, `helmet`, `express-rate-limit` |
| AI | Google Gemini (`@google/genai`), optional Anthropic Claude |

---

## Project Structure

```text
DevBoard/
└── devboard/
    ├── package.json         # Root scripts & test runner
    ├── docker-compose.yml   # MongoDB + API + Nginx self-hosting
    ├── cli/                 # npx devboard-cli & devboard-mcp
    ├── vscode-extension/    # VS Code extension (status bar + capture + pause)
    ├── client/              # React + Vite + Tailwind + Sucrase/Pyodide/SQL runner
    └── server/              # Express + Zod + Mongoose + Socket.IO API
```

---

## Getting Started

### Prerequisites

- **Node.js** v18+
- **MongoDB** — [MongoDB Atlas](https://www.mongodb.com/atlas) free tier or a local MongoDB instance

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/anoopcodehack/DevBoard.git
cd DevBoard/devboard

# 2. Install all dependencies (runner + server + client)
npm run install:all

# 3. Set up environment variables
cp server/.env.example server/.env
# Edit server/.env with your MONGO_URI and JWT_SECRET

# 4. Start both backend and frontend in development mode
npm run dev

# Or run full self-hosted stack with Docker
docker compose up --build

# Or run unit tests across server & client
npm test
```

| Service | URL |
|---|---|
| Frontend | `http://localhost:5173` |
| Backend API | `http://localhost:5000` |
| Health Check | `http://localhost:5000/api/v1/health` |

---

## Environment Variables

Configure these in `devboard/server/.env` (see [server/.env.example](./devboard/server/.env.example)):

| Variable | Required | Description |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB connection string (include `/devboard` DB name for Atlas, e.g. `mongodb+srv://.../devboard`) |
| `JWT_SECRET` | Yes | Secret key used to sign JWT auth tokens |
| `PORT` | No | Backend port (defaults to `5000`) |
| `FRONTEND_URL` | No | Allowed CORS origin for frontend & Socket.IO (defaults to `http://localhost:5173`) |
| `GEMINI_API_KEY` | No | Enables AI task descriptions, tag suggestions, and complexity scoring |
| `ANTHROPIC_API_KEY` | No | Optional Claude model override for `/api/v1/ai/complexity` |
| `GITHUB_TOKEN` | No | GitHub personal access token for higher API rate limits / private repo issue import |
| `GITHUB_WEBHOOK_SECRET` | No | Secret to verify GitHub `push` / `pull_request` webhook signatures (`x-hub-signature-256`) |
| `GITHUB_CLIENT_ID` | No | Enables **Continue with GitHub** 1-click OAuth sign-in on `/login` |
| `GITHUB_CLIENT_SECRET` | No | GitHub OAuth App client secret (callback: `<BACKEND_URL>/api/v1/auth/github/callback`) |
| `GOOGLE_CLIENT_ID` | No | Enables **Continue with Google** 1-click OAuth sign-in on `/login` |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth 2.0 client secret (callback: `<BACKEND_URL>/api/v1/auth/google/callback`) |
| `BACKEND_URL` | No | Public backend origin used to construct OAuth callback URLs (`http://localhost:5000` locally) |

If deploying the frontend separately (e.g. Vercel), set `VITE_API_URL` in `devboard/client/.env` to your backend URL.

---

## GitHub Commit Webhooks

To auto-create tasks from pushed commits, set `GITHUB_WEBHOOK_SECRET` in `devboard/server/.env` and add a repository webhook in **Settings → Webhooks**:

- **Payload URL:** `https://<your-api-host>/api/v1/github/webhook`
- **Content type:** `application/json`
- **Secret:** Same value as `GITHUB_WEBHOOK_SECRET`
- **Events:** **Just the push event**

Include `#task` or `#todo` in a commit message to create a Backlog card (`#urgent` marks High priority), or reference any task card using its `#DB-xxxx` pill (`wip #DB-xxxx`, `review #DB-xxxx`, `fixes #DB-xxxx`) plus `pull_request` events to advance columns automatically. Duplicate commit SHAs are ignored automatically.

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Ctrl / Cmd + K` | Open Command Palette |
| `Ctrl / Cmd + V` | Quick Capture pasted error, GitHub URL, `// TODO`, or note on the board |
| `N` | Create a new task |
| `/` | Focus search bar |
| `Space` | Create task with voice |
| `↑ ↓ ← →` | Navigate cards on the board |
| `Enter` | Open focused card |
| `1` / `2` / `3` | Set priority (High / Medium / Low) inside Task Modal |
| `Esc` | Close active modal |
| `?` | Toggle Keyboard Shortcuts help |

---

## API Endpoints (`/api/v1`)

| Prefix | Endpoints |
|---|---|
| `/api/v1/health` | `GET` server, memory & MongoDB status |
| `/api/v1/auth` | `POST /register`, `POST /login`, `GET /oauth/status`, `GET /github/status`, `GET /github`, `GET /google/status`, `GET /google`, `POST /oauth/exchange`, `GET /me`, `PUT /profile`, `POST /api-token`, `POST /standup-webhook`, `POST /logout-all` |
| `/api/v1/tasks` | `GET /`, `GET /public/:shareId`, `POST /pause`, `GET /resume/latest`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/share`, `POST /clone/:shareId`, `POST /:id/snippets`, `PATCH /:id/pomodoro` |
| `/api/v1/share` | `GET /status`, `POST /enable`, `POST /intake-toggle`, `DELETE /disable`, `GET /badge/:token.svg`, `POST /:token/intake`, `GET /:token` |
| `/api/v1/sprints` | `GET /active` |
| `/api/v1/github` | `GET /issues?repo=owner/repo`, `POST /import`, `POST /webhook` |
| `/api/v1/ai` | `POST /generate-description`, `POST /complexity`, `POST /suggest-tags`, `POST /review-diff` |

---

## Contributing

Contributions are welcome! This project is beginner-friendly and a great place to make your first open-source PR.

1. Fork the repository
2. Create a branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "feat: add your feature"`
4. Push and open a Pull Request

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full guide. Issues labeled [`good first issue`](https://github.com/anoopcodehack/DevBoard/issues?q=label%3A%22good+first+issue%22) are a great starting point.

---

## Contributors

Thanks to everyone who has contributed to DevBoard.

[![Contributors](https://contrib.rocks/image?repo=anoopcodehack/DevBoard)](https://github.com/anoopcodehack/DevBoard/graphs/contributors)

---

## License

[MIT](./LICENSE)
