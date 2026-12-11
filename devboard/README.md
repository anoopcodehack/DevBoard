# DevBoard — Kanban for Developers

> An open-source MERN Kanban board built for developers — with code snippets inside tasks, GitHub issue import & webhooks, AI helpers, real-time Socket.IO sync, and a built-in Pomodoro timer.

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)
[![Stack](https://img.shields.io/badge/Stack-MERN-blue.svg)](#tech-stack)

## Quick Start (inside `devboard/`)

### Prerequisites
- Node.js v18+
- MongoDB Atlas (free tier) or local MongoDB

### 1. Install all dependencies
```bash
npm run install:all
```

### 2. Set up environment
```bash
cp server/.env.example server/.env
# Edit server/.env with your MONGO_URI, JWT_SECRET, and optional GEMINI_API_KEY
```

### 3. Run both frontend and backend
```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Health Check: `http://localhost:5000/api/v1/health`

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, `@hello-pangea/dnd` |
| Backend | Node.js, Express, Socket.IO |
| Database | MongoDB, Mongoose |
| Auth & Security | JWT, `bcryptjs`, `helmet`, `express-rate-limit` |
| AI | Google Gemini (`@google/genai`), optional Anthropic Claude |

## GitHub Commit Webhooks

Set `GITHUB_WEBHOOK_SECRET` in `server/.env`, then add a repository webhook under **Settings → Webhooks**:

- **Payload URL:** `https://<your-api-host>/api/v1/github/webhook`
- **Content type:** `application/json`
- **Secret:** Same value as `GITHUB_WEBHOOK_SECRET`
- **Events:** **Just the push event**

Include `#task` or `#todo` in a commit message to create a task (`#urgent` marks it high priority).

## Contributing & License

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [LICENSE](./LICENSE). For the full overview, shortcuts, and API reference, see the root [README.md](../README.md).
