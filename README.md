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

- **Kanban Board & Sprints** — Drag-and-drop across Backlog, In Progress, In Review, and Completed, with WIP column limits, custom columns, batch select/move/tag, blocked-by dependencies, and board zoom
- **Code Snippets, Live Runner & Gists** — Attach syntax-highlighted snippets (`JavaScript`, `TypeScript`, `Python`, `Bash`, `SQL`, `JSON`, `CSS`, `HTML`), execute JS/HTML/CSS safely inside a sandboxed iframe runner right inside tasks, detect common code smells, and publish snippets as secret GitHub Gists
- **Paste Stack Trace → Instant Bug Card** — Paste a Node/JS/Python error log or stack trace directly into the Task Modal to auto-extract the error title, top stack frame, file/line hint, priority, and debugging subtasks
- **Zero-Click Git Commit & PR Sync** — Import open GitHub issues, auto-create tasks (`#task`, `#todo`, `#urgent`), or move existing tasks automatically from commits and PRs (`wip #DB-xxxx` → In Progress, `review #DB-xxxx` / PR opened → In Review, `fixes #DB-xxxx` / PR merged → Done)
- **Subtasks & Start Flow Focus Mode** — Break tasks down into checkable subtasks and launch an isolated Flow Mode view combining a dedicated Pomodoro timer, subtask checklist, live snippet runner, and auto-logged Standup entries
- **DevBoard CLI (`capture` Crash-to-Card & `// TODO:` Scanner)** — Generate a `db_live_` bearer token in your Developer Profile and run `node cli/index.js capture -- npm test` to automatically capture failing stack traces + local source lines into bug cards, or `scan ./src` to turn `// TODO:` comments into tasks
- **Shareable Live Repro Cards & 1-Click Clone (`/share/:shareId`)** — Toggle **Share Public Link** on any card to share a login-free read-only URL where teammates can view reproduction steps, execute JS/HTML/CSS snippets live in the browser, and click **Clone to My Board**
- **Built-in MCP Server (`devboard-mcp`) & Copy AI Prompt** — Connect DevBoard directly to Cursor, Claude Code, or Antigravity via stdio MCP (`list_tasks`, `get_task`, `create_task`, `move_task_status`, `toggle_subtask`), or copy structured task prompts in 1 click from any card
- **Zero-Config CLI (`init`, `capture`, `scan`) & Discord/Slack Standups** — Run `node cli/index.js init` to configure `.devboardrc.json`, pipe crashes via `capture -- npm test`, or post daily standups straight to Discord/Slack webhooks
- **AI Task Helpers** — Generate task descriptions, score task complexity (`1–10`), and suggest code tags using Google Gemini (with optional Anthropic Claude support for complexity scoring)
- **Pomodoro & Velocity Analytics** — 25/5 minute focus cycles with ambient rain audio, Activity Velocity heatmap, Sprint Burndown chart, Analytics dashboard, and XP/Level progression
- **Real-Time Collaboration** — Live board updates, online user count, team activity ticker, and pair-programming session links via Socket.IO
- **Developer Tools & Exports** — Command Palette (`Ctrl/Cmd + K`), voice task creation, Developer Profile & outgoing webhooks (Zapier/n8n), CSV import/export, PDF/Markdown/JSON export, and QR task sharing
- **Authentication** — Dedicated Home & Sign In / Sign Up flow with JWT auth, `bcryptjs` hashing, and multi-device session revocation (`logout-all`)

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
devboard/
├── package.json         # Root runner scripts & DevBoard CLI / MCP bins
├── cli/index.js         # Zero-dependency CLI (init, add, list, scan, capture)
├── cli/mcp.js           # Zero-dependency MCP server for Cursor / Claude / Antigravity
├── client/              # React + Vite + Tailwind frontend
└── server/              # Express + Mongoose + Socket.IO API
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
| `BACKEND_URL` | No | Public backend origin used to construct the GitHub OAuth callback URL |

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
| `/api/v1/auth` | `POST /register`, `POST /login`, `GET /github/status`, `GET /github`, `POST /github/exchange`, `GET /me`, `PUT /profile`, `POST /api-token`, `POST /standup-webhook`, `POST /logout-all` |
| `/api/v1/tasks` | `GET /`, `GET /public/:shareId`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/share`, `POST /clone/:shareId`, `POST /:id/snippets`, `PATCH /:id/pomodoro` |
| `/api/v1/sprints` | `GET /active` |
| `/api/v1/github` | `GET /issues?repo=owner/repo`, `POST /import`, `POST /webhook` |
| `/api/v1/ai` | `POST /generate-description`, `POST /complexity`, `POST /suggest-tags` |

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
