# Krikbuzz Live

A Real-Time Cricket Match Centre with AI.

This repository currently contains **Phase 1: Project Initialization & Backend Foundation**, structured as a clean monorepo with independent frontend (`client/`) and backend (`server/`) applications.

## Technology Stack

**Frontend (`client/`)**
- React.js 18
- Vite 6
- JavaScript (ES Modules)
- Tailwind CSS v4 (`@tailwindcss/vite`)
- React Router v7
- Axios

**Backend (`server/`)**
- Node.js (ES Modules)
- Express.js 4
- MongoDB Atlas & Mongoose 9
- dotenv
- CORS
- Custom request logging & centralized error handling

> Planned for upcoming phases: JWT authentication, bcrypt, native WebSockets (`ws`), cricket ball simulator, predictions, leaderboard, fan chat, and Gemini API AI features.

## Folder Structure

```text
krikbuzz-live/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── FeatureCard.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── Navbar.jsx
│   │   │   └── StatusBadge.jsx
│   │   ├── context/
│   │   ├── hooks/
│   │   │   └── useHealthCheck.js
│   │   ├── layouts/
│   │   │   └── MainLayout.jsx
│   │   ├── pages/
│   │   │   ├── HomePage.jsx
│   │   │   └── NotFoundPage.jsx
│   │   ├── services/
│   │   │   ├── api.js
│   │   │   └── healthService.js
│   │   ├── utils/
│   │   │   └── constants.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js
│   │   │   └── env.js
│   │   ├── controllers/
│   │   │   └── healthController.js
│   │   ├── middleware/
│   │   │   ├── errorHandler.js
│   │   │   ├── notFoundHandler.js
│   │   │   └── requestLogger.js
│   │   ├── models/
│   │   ├── routes/
│   │   │   ├── healthRoutes.js
│   │   │   └── index.js
│   │   ├── services/
│   │   ├── utils/
│   │   │   ├── AppError.js
│   │   │   └── asyncHandler.js
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js `>= 18`
- npm `>= 9`
- A MongoDB Atlas cluster connection string (optional for testing `/api/health`, required once database models are added)

## Installation

Install dependencies separately for backend and frontend:

```bash
# Backend dependencies
cd server
npm install
```

```bash
# Frontend dependencies (from repository root)
cd client
npm install
```

## Environment Configuration

### Backend (`server/.env`)

Copy `server/.env.example` to `server/.env` and fill in your values:

```powershell
Copy-Item server/.env.example server/.env
```

```bash
# macOS / Linux
cp server/.env.example server/.env
```

Environment variables in `server/.env.example`:

| Variable | Purpose |
| --- | --- |
| `PORT` | Port the Express server listens on (default: `5000`) |
| `NODE_ENV` | Runtime mode (`development` or `production`) |
| `MONGODB_URI` | MongoDB Atlas connection URI (never hardcode or commit credentials) |
| `JWT_SECRET` | Placeholder for JWT authentication in Phase 2 |
| `GEMINI_API_KEY` | Placeholder for Gemini AI integration in a future phase |
| `CLIENT_ORIGIN` | Allowed frontend origin(s) for CORS (default: `http://localhost:5173`) |

> Never commit `.env` files. `.gitignore` is configured to exclude `.env` while keeping `.env.example` tracked.

### Frontend (`client/.env`) — Optional

Copy `client/.env.example` to `client/.env` if you want to override the default backend URL (`http://localhost:5000/api`):

```powershell
Copy-Item client/.env.example client/.env
```

## Running the Application

Run backend and frontend in two separate terminals.

### 1. Start Backend

```bash
cd server
npm run dev
```

For production-style startup without file watching:

```bash
cd server
npm start
```

Server runs at: `http://localhost:5000`

### 2. Start Frontend

```bash
cd client
npm run dev
```

Frontend runs at: `http://localhost:5173`

## Testing the Health API

The mandatory health endpoint does not require authentication and returns HTTP `200`.

### Browser

Open: `http://localhost:5000/api/health`

### PowerShell

```powershell
Invoke-RestMethod http://localhost:5000/api/health
```

### curl

```bash
curl http://localhost:5000/api/health
```

### Expected Response

```json
{
  "status": "ok"
}
```

You can also verify frontend-to-backend communication directly on the Krikbuzz Live home page (`http://localhost:5173`), which calls `GET /api/health` through the shared Axios instance and displays the live API status badge and response payload.

## Phase 1 Scope Notes

Implemented in Phase 1:
- Independent `client/` and `server/` apps in a monorepo
- Dark, responsive React + Vite + Tailwind CSS shell with React Router and Axios
- Express ES module backend with env validation, MongoDB Atlas connector, CORS, request logging, 404 handling, and centralized error handling
- `GET /api/health` endpoint returning `{ "status": "ok" }`
- `.env.example` templates, `.gitignore`, and documentation

Deferred to subsequent phases:
- Authentication & user roles
- Cricket ball-by-ball simulator
- WebSocket broadcasting
- Predictions, leaderboard & fan chat
- Gemini AI features
