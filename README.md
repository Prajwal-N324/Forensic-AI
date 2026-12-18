# ForensicAI

A full-stack digital forensics investigation platform for ingesting and analyzing **Cellebrite UFDR / UFDRX** mobile device extractions, correlating suspect communication networks, querying evidence with multi-model AI, detecting anomalies, and generating cryptographically signed forensic reports.

- **Live Deployed Application:** https://forensic-ai-lemon.vercel.app/
- **GitHub Repository:** https://github.com/Prajwal-N324/Forensic-AI
- **Backend API Health (when running locally):** `http://localhost:3001/api`

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features & Recent Updates](#key-features--recent-updates)
- [Updated Tech Stack](#updated-tech-stack)
- [Project Structure](#project-structure)
- [Backend REST API Reference](#backend-rest-api-reference)
- [Environment Variables & Security](#environment-variables--security)
- [Local Setup & Running Instructions](#local-setup--running-instructions)
- [Deploying to Vercel](#deploying-to-vercel)
- [Testing & Verification](#testing--verification)
- [Additional Documentation](#additional-documentation)

---

## Project Overview

**ForensicAI** combines a React + D3.js investigative workspace with an **Express.js / Node.js backend** (also packaged for **Vercel Serverless Functions** via `api/index.js` and `vercel.json`).

Investigators can:
1. Upload authentic `.ufdr` / `.ufdrx` forensic archives (or explore seeded synthetic benchmark scenarios).
2. Parse extraction manifests, XML/JSON reports, messages, calls, GPS coordinates, media metadata, and deleted database artifacts into a unified canonical schema.
3. Ask natural-language questions powered by **Google Gemini** and **Groq** through secure server-side API endpoints (with automatic heuristic fallback when external LLMs are unavailable).
4. Explore chronological evidence timelines, interactive D3 correlation graphs, rule-based anomaly alerts, and export SHA-256 signed forensic reports.

---

## Key Features & Recent Updates

- **Dedicated Node.js + Express Backend (`server/`):**
  - Migrated AI inference, UFDR ingestion, session authentication, case persistence, audit logging, and cryptographic SHA-256 hashing from client-side mocks to live Express endpoints (`/api/*`).
  - API keys (`GEMINI_API_KEY`, `GROQ_API_KEY`) stay strictly on the server and are never bundled into frontend JavaScript.
- **Vercel Serverless Deployment Support (`api/index.js`, `vercel.json`):**
  - Added serverless Express adapter routing `/api` and `/api/*` to `api/index.js`, serving compiled Vite assets from `dist/`, and automatically using `/tmp/forensicai_data` when running on Vercel's read-only filesystem.
- **Real-Time Backend Statistics (`GET /api/investigator/stats`):**
  - Removed all hardcoded dashboard/profile baselines; case counts, processed evidence artifacts, generated reports, completion rates, category expertise, and monthly activity charts calculate dynamically from `cases.json` and `audit_logs.json`.
- **Upgraded Correlation Map (`src/ForceGraph.jsx`, `src/forensic/ufdr/graphBuilder.js`):**
  - Deduplicates phone numbers onto canonical person nodes instead of spawning duplicate person + phone nodes.
  - Uses spacious D3 force simulation with auto-fit centering, zoom controls (`Zoom In`, `Zoom Out`, `Fit`), and curved SVG `<path>` arcs so parallel relation types (`WhatsApp Chat`, `Voice Call`, `Email`, etc.) never overlap.
  - Clicking a person highlights **only** their direct contacts and displays colored relation-type pills directly on the map and in the **Node Insights** panel.
  - Case-aware Risk, Entity (interactive toggle chips), Time Range, Timeline Brush, and Relationship Strength filters with an active filter counter and empty-filter safeguard.
- **Profile-Exclusive Case Details & Change History Vault:**
  - Added a dedicated `History` icon button on the sidebar User Profile card and integrated **Case Details** + **Changes & Audit Log** tabs inside the Investigator Profile modal—allowing authorized investigators to inspect stored cases, update case statuses (persisted + logged with SHA-256 checksums), and search/filter the backend audit trail strictly through the User Profile.
- **UI Refinements:**
  - Removed the SQL query translation box from the AI Query Interface results panel and fixed the Evidence Timeline right-side layout so channel badges and `+ Append` buttons sit side-by-side cleanly.

---

## Updated Tech Stack

| Layer | Technologies | Purpose |
|---|---|---|
| **Frontend UI** | **React 19** (`react`, `react-dom`), **Lucide React** | Component architecture, workspace screens, profile vault, light/dark themes |
| **Build & Dev Proxy** | **Vite 8**, `@vitejs/plugin-react` | Frontend bundling (`dist/`) and `/api` proxy to Express in dev mode |
| **Visualization** | **D3.js** (`d3` ^7.9.0) | Force-directed Correlation Map (`ForceGraph.jsx`) & Timeline Brush (`TimelineBrush.jsx`) |
| **Backend Server** | **Node.js** (ESM), **Express 5**, `cors`, `dotenv` | REST API (`/api/*`), 500 MB multipart UFDR upload handling, static serving |
| **AI / LLM Services** | **@google/genai** (`gemini-3.5-flash-lite` / `gemini-2.5-flash` fallback), **Groq REST API** (`qwen/qwen3.8-27b`, Llama fallback) | Server-side NLP queries, detailed forensic reports, AI chat, screen guidance, heuristic fallback |
| **UFDR Parsing** | **JSZip**, **fast-xml-parser**, custom `src/forensic/ufdr/*` pipeline, **Web Worker** | Binary ZIP header validation, Zip-Slip protection, XML/JSON parsing, entity correlation, anomaly detection |
| **Persistence & Security** | Atomic JSON file store (`node:fs` in `server/data/` or `/tmp`), **Node `crypto`** (SHA-256 + session tokens), optional **Firebase Firestore** mirror | Persists cases, tamper-evident checksummed audit logs, and active sessions |
| **Testing & Tooling** | **Vitest 4**, **ESLint 10**, **Concurrently**, **Marked**, **PDFKit** | Unit + Express integration tests, linting, concurrent dev runner, PDF documentation generation |

---

## Project Structure

```text
Forensic-AI/
├── api/
│   └── index.js                   # Vercel serverless Express entry point
├── server/
│   ├── index.js                   # Express app, routes, multipart upload & static dist serving
│   ├── aiService.js               # Server-side Gemini + Groq orchestration & heuristic fallback
│   ├── storeService.js            # Persistent JSON store (cases, audit logs, sessions, live stats)
│   ├── ufdrBackendService.js      # Temporary file handling & UFDR ingestion wrapper
│   └── server.test.js             # Express backend integration test suite
├── src/
│   ├── App.jsx                    # Main workspace, screens, auth, and Profile Case/Audit Vault
│   ├── App.css                    # Application styles and theme variables
│   ├── CaseContext.jsx            # Backend-synced case state provider
│   ├── ForceGraph.jsx             # D3 force-directed network graph & click-to-focus engine
│   ├── graphMeta.js               # Relation type colors and label formatting helpers
│   ├── TimelineBrush.jsx          # D3 interactive histogram brush time filter
│   ├── ai-engine.js               # Frontend client calling /api/ai/* endpoints
│   ├── firebase.js                # Audit log API client (+ optional Firestore mirror)
│   ├── secure-store.js            # Case persistence & SHA-256 hashing API client
│   ├── ufdrx-parser.js            # Directory drop & UFDRX container helpers
│   └── forensic/ufdr/             # Canonical UFDR extractor, normalizer, correlator, graphBuilder, anomalyDetector
├── public/
│   ├── forensic_scenarios/        # Seeded synthetic UFDR JSON scenarios
│   └── forensic-worker.js         # Background Web Worker for timeline metrics
├── fixtures/                      # Synthetic UFDR test archive generator
├── scripts/                       # Technical spec & benchmark PDF generators
├── vercel.json                    # Vercel build, function bundling, and SPA/API rewrites
├── vite.config.js                 # Vite dev proxy configuration (/api -> localhost:3001)
├── .env.example                   # Environment variable template
└── package.json                   # Scripts and dependencies
```

---

## Backend REST API Reference

| Method & Path | Description |
|---|---|
| `GET /api` | Backend service overview and endpoint directory |
| `GET /api/status` | Server health, parser version, AI availability, and uptime |
| `POST /api/auth/login` | Authenticates investigator session and returns session token + profile |
| `POST /api/auth/logout` | Terminates active session and records audit entry |
| `GET /api/auth/session` | Validates current `x-session-token` |
| `GET /api/investigator/profile` | Returns investigator profile details |
| `GET /api/investigator/stats` | Computes real-time case, artifact, report, expertise, and monthly stats |
| `GET /api/cases` | Lists all stored forensic cases |
| `GET /api/cases/:id` | Retrieves a single case by ID |
| `POST /api/cases` / `PUT /api/cases` | Creates, updates (e.g., status change), or saves cases |
| `GET /api/scenarios/:fileName` | Loads a seeded scenario dataset |
| `POST /api/upload-ufdr` | Ingests multipart `.ufdr` / `.ufdrx` upload, parses artifacts, persists case, logs audit entry |
| `GET /api/audit-logs` / `POST /api/audit-logs` | Reads or appends SHA-256 checksummed audit log entries |
| `POST /api/crypto/hash` | Computes SHA-256 / SHA-384 / SHA-512 digests via Node `crypto` |
| `GET /api/ai/status` | Returns active Gemini & Groq model availability |
| `POST /api/ai/query` | Runs natural-language forensic query against a case |
| `POST /api/ai/report` | Generates comprehensive structured forensic report JSON |
| `POST /api/ai/chat` | Conversational forensic investigator assistant |
| `POST /api/ai/guidance` | Generates concise screen-aware investigative tips |
| `POST /api/ai/parse-case` | Parses raw unstructured text logs into canonical case JSON |

---

## Environment Variables & Security

Create a `.env` file in the project root (see [.env.example](./.env.example)):

### Server-Side Private Variables *(Never exposed to browser)*

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Recommended | Google AI Studio key for Gemini (`gemini-3.5-flash-lite`) deep analysis & reports |
| `GROQ_API_KEY` | Recommended | Groq API key for fast AI chat, screen guidance, and fallback inference |
| `PORT` | Optional | Backend server port locally (defaults to `3001`) |
| `FORENSIC_DATA_DIR` | Optional | Custom directory for `cases.json`, `audit_logs.json`, and `sessions.json` |

> **Security Note:** Never prefix `GEMINI_API_KEY` or `GROQ_API_KEY` with `VITE_`. Only `VITE_*` variables are bundled into client-side JavaScript by Vite.

### Frontend Public Variables *(Optional)*

| Variable | Required | Description |
|---|---|---|
| `VITE_FIREBASE_*` | No | Optional Firebase Web SDK config (`API_KEY`, `APP_ID`, `AUTH_DOMAIN`, `MEASUREMENT_ID`, `MESSAGING_SENDER_ID`, `PROJECT_ID`, `STORAGE_BUCKET`) to mirror audit logs to Firestore. The app runs normally without Firebase. |
| `VITE_BACKEND_URL` | No | Vite dev proxy target override (defaults to `http://localhost:3001`). |

---

## Local Setup & Running Instructions

### Prerequisites

- **Node.js** `v20+` (tested on `v24.14.1`)
- **npm** `v10+`
- Git

### 1. Clone & Install

```bash
git clone https://github.com/Prajwal-N324/Forensic-AI.git
cd Forensic-AI
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and add your keys:

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=3001
GEMINI_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=your_groq_api_key_here
```

### 3. Run in Development Mode (Backend + Frontend Together)

```bash
npm run dev
```

This runs both servers concurrently:
- **Frontend UI (Vite):** http://localhost:5173/ *(proxies `/api` requests to port `3001`)*
- **Backend API (Express):** http://localhost:3001/api

*(Or run them separately with `npm run dev:server` and `npm run dev:client`.)*

### 4. Run in Production Mode (Single Express Server)

```bash
npm run build
npm start
```

Express builds/serves `dist/` and all `/api/*` endpoints from `http://localhost:3001/`.

### 5. Using the App

1. Open **http://localhost:5173/** (or visit the live deployment at **https://forensic-ai-lemon.vercel.app/**).
2. On the login screen, enter any investigator handle, select a role, enter a password/pin (e.g., default prefilled credentials), and click **Establish Session**.
3. Load a seeded scenario or upload a `.ufdr` / `.ufdrx` package in **Case & Data Manager**.
4. Investigate via **AI Query Interface**, **Evidence Timeline**, **Correlation Map** (click any person to isolate their contacts and relation types), **Suspicion & Anomalies**, and **Report Builder**.
5. Click the **`History` icon** on your **User Profile** in the bottom-left sidebar (or open your Profile modal) to view **Case Details** and **Changes & Audit Log**.

---

## Deploying to Vercel

The live deployment is hosted at **https://forensic-ai-lemon.vercel.app/**. To deploy your own instance:

1. Import **`Prajwal-N324/Forensic-AI`** at https://vercel.com/new.
2. Vercel automatically detects [vercel.json](./vercel.json) (`npm run build` → `dist/`, `/api/*` → `api/index.js`).
3. Under **Environment Variables**, add:
   - `GEMINI_API_KEY`
   - `GROQ_API_KEY`
   - *(Optional)* `VITE_FIREBASE_*` keys if using Firestore log mirroring
4. Click **Deploy**.

> **Vercel Serverless Notes:** On Vercel, persistent disk storage inside `/var/task` is read-only, so `storeService.js` automatically writes runtime JSON files to `/tmp/forensicai_data` (ephemeral across cold starts) and Vercel serverless request payloads are capped at ~4.5 MB. For large `.ufdr` uploads (up to 500 MB) and persistent disk storage across restarts, run `npm run build && npm start` on a persistent Node.js host (Render, Railway, Fly.io, or Cloud Run).

---

## Testing & Verification

```bash
# Run unit tests (UFDR/UFDRX parsers) and Express backend integration tests
npm test

# Run ESLint
npm run lint

# Build production frontend bundle
npm run build

# Run model & heuristic evaluation benchmarks
npm run benchmark
```

---

## Additional Documentation

- [UFDR_PARSING_GUIDE.md](./UFDR_PARSING_GUIDE.md) — UFDR container structure and extraction pipeline
- [PROJECT_TECHNICAL_SPECIFICATION.md](./PROJECT_TECHNICAL_SPECIFICATION.md) — System architecture and technical specification
- [MODELS_AND_ALGORITHMS.md](./MODELS_AND_ALGORITHMS.md) — AI routing, anomaly heuristics, and graph algorithms
- [STATISTICAL_EVALUATION_AND_BENCHMARKS.md](./STATISTICAL_EVALUATION_AND_BENCHMARKS.md) — Model accuracy and latency benchmarks
