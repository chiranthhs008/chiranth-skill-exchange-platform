# Online Skill Exchange & Peer Learning Platform

A full-stack MERN + Socket.io web application where peers offer and request skills, discover compatible partners via a weighted matching algorithm, coordinate through real-time chat and notifications, schedule learning sessions, exchange time credits (`1 hour taught = 1 credit`), and build trust through ratings and reviews.

### Screenshots

<img width="1024" height="468" alt="dashboard-matches-activity" src="https://github.com/user-attachments/assets/37197941-7c6f-4ea6-8f02-e6d413819889" />


<img width="1024" height="470" alt="dashboard-overview" src="https://github.com/user-attachments/assets/a6d1921e-3236-4578-8dc7-0255258dc5d6" />


---

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, TanStack React Query, Axios, Socket.io Client, Lucide React
- **Backend:** Node.js, Express.js, MongoDB & Mongoose, Socket.io, JWT, `bcryptjs`, Zod, Helmet, Express Rate Limit
- **Testing & CI/CD:** Jest, Supertest, `mongodb-memory-server`, GitHub Actions
- **Deployment:** Vercel (frontend SPA), Render (backend API + Socket.io), MongoDB Atlas (database)

---

## Architecture

### System Overview

```mermaid
flowchart LR
    Client["React SPA (Vite + Tailwind)\nReact Query + Axios + Socket.io Client"]
    API["Express REST API (/api/*)\nJWT + Zod + Helmet + Rate Limit"]
    WS["Socket.io Server\nJWT Handshake + Presence + Chat + Notifications"]
    Matcher["Weighted Matching Engine\n(Skills + Ratings + Availability)"]
    DB[("MongoDB / Mongoose\n(or mongodb-memory-server)")]

    Client -- "HTTPS / REST (Bearer JWT)" --> API
    Client <-- "WebSocket (JWT Auth)" --> WS
    API --> Matcher
    API --> DB
    WS --> DB
    API -- "app.get('io') + onlineUsers" --> WS
```

### Repository Structure

```text
skill-exchange-platform/
├── .github/workflows/ci.yml      # GitHub Actions: backend Jest tests + frontend Vite build
├── package.json                  # Root helper scripts (dev:backend, dev:frontend, test, build, seed)
├── render.yaml                   # Render web service configuration for backend
├── backend/
│   ├── src/
│   │   ├── server.js             # HTTP + Socket.io server bootstrap & auto-seed in memory mode
│   │   ├── app.js                # Express app, Helmet, CORS, rate limiters, route mounting
│   │   ├── config/db.js          # MongoDB connection (Atlas/local URI or mongodb-memory-server)
│   │   ├── middleware/           # JWT auth + RBAC, Zod validation, global error handler
│   │   ├── models/               # User, ExchangeRequest, Session, CreditTransaction, Message, Notification, Review
│   │   ├── routes/               # Modular REST routers (auth, users, exchanges, sessions, credits, messages, notifications, reviews, admin)
│   │   ├── socket/socketHandler.js # Real-time presence, typing indicators, direct messaging, notifications
│   │   ├── utils/                # matchingAlgorithm.js, notify.js
│   │   ├── validators/schemas.js # Zod request payload schemas
│   │   └── seed/seedData.js      # Idempotent demo data seeder
│   └── tests/                    # Jest + Supertest integration tests (auth & end-to-end workflow)
└── frontend/
    ├── vercel.json               # SPA rewrite rules for Vercel
    ├── vite.config.js            # Dev server (:5173) with /api and /socket.io proxy to :5000
    └── src/
        ├── api/client.js         # Axios instance with JWT request interceptor
        ├── context/              # AuthContext, SocketContext
        ├── components/           # Layout, ProtectedRoute, PeerCard, ExchangeModal, ScheduleSessionModal, ReviewModal
        └── pages/                # Dashboard, Discover, Exchanges, Sessions, Chat, Profile, Login, Register
```

### Data Models (`backend/src/models/`)

| Model | Purpose |
| :--- | :--- |
| `User` | Profile, `skillsOffered`, `skillsRequested`, `availability` slots, `timeCredits` (default `3`), `averageRating`, `totalReviews`, `isOnline`, `role` (`user` / `admin`) |
| `ExchangeRequest` | Peer-to-peer skill swap proposal (`requester`, `recipient`, `offeredSkill`, `requestedSkill`, `status`: `pending` / `accepted` / `declined` / `cancelled`) |
| `Session` | Scheduled 1-on-1 session (`teacher`, `learner`, `skillTopic`, `scheduledAt`, `durationHours`, `meetingLink`, `creditsTransferred`, `status`: `pending` / `confirmed` / `completed` / `cancelled`) |
| `CreditTransaction` | Immutable ledger of credit changes (`bonus`, `earned`, `spent`) with `balanceAfter` |
| `Message` | Direct chat messages between `sender` and `recipient` |
| `Notification` | Persistent user alerts (`exchange_request`, `session_scheduled`, `session_confirmed`, `session_completed`, `session_cancelled`, `new_message`, `new_review`) |
| `Review` | 1–5 star rating and comment tied to a completed `Session` |

---

## Workflow

```mermaid
flowchart TD
    A["1. Register / Login\n(+3 Welcome Time Credits)"] --> B["2. Set Profile\n(Skills Offered, Requested & Availability)"]
    B --> C["3. Discover Peers\n(Ranked 0–100 by Matching Engine)"]
    C --> D["4. Send Exchange Request\n& Chat in Real Time"]
    D --> E["5. Schedule Session\n(Checks Learner Credit Balance)"]
    E --> F["6. Confirm & Complete Session\n(Transfers Credits: 1h = 1 Credit)"]
    F --> G["7. Leave Rating & Review\n(Updates Peer Average Rating)"]
```

1. **Onboarding:** New users register (`POST /api/auth/register`), receive **3 welcome time credits** (recorded as a `bonus` `CreditTransaction`), and populate their offered skills, requested skills, and weekly availability (`Mon`–`Sun` with `morning` / `afternoon` / `evening` slots).
2. **Discovery & Matching:** The Discover page fetches ranked candidates from `GET /api/users/matches`, displaying compatibility scores and match breakdowns (mutual vs. one-way skill matches and shared availability).
3. **Negotiation & Real-Time Chat:** Users send skill exchange requests (`POST /api/exchanges`) and chat live over Socket.io (`send_message` / `new_message`, `typing` / `user_typing`) while receiving instant notifications.
4. **Session Lifecycle & Credit Transfer:** Either participant schedules a session (`POST /api/sessions`), which validates that the learner has at least `durationHours` credits. When marked `completed` (`PATCH /api/sessions/:id/status`), credits are deducted from the learner, added to the teacher, logged in `CreditTransaction`, and guarded by `creditsTransferred` to prevent double-crediting.
5. **Reviews & Reputation:** Once a session is `completed`, each participant can submit one review (`POST /api/reviews`), which recalculates the reviewee's `averageRating` and `totalReviews`.

---

## Implementation Details

### 1. Weighted Matching Algorithm (`backend/src/utils/matchingAlgorithm.js`)
`calculateMatch(currentUser, candidate)` computes a `0–100` score across three weighted dimensions:
- **Skill Overlap (up to 50 pts):** Case-insensitive exact or substring matching between `skillsOffered` and `skillsRequested`. Mutual matches start at `35` points (`+7.5` per additional mutual pair, `+2.5` per extra unmatched directional skill, capped at `50`); one-way matches start at `16` points (`+6` per extra match, capped at `28`).
- **Partner Rating & Credibility (up to 25 pts):** `(averageRating / 5) * 20` plus a confidence bonus of `min(5, totalReviews)` (neutral baseline of `10` for users with `0` reviews).
- **Availability Overlap (up to 25 pts):** Ratio of shared day/slot entries over the requesting user's total slots scaled to `25` (neutral baseline of `12.5` if either user has not configured availability).

### 2. Real-Time Socket.io Layer (`backend/src/socket/socketHandler.js`)
- Authenticates every socket connection via JWT in `socket.handshake.auth.token` or the `Authorization` header.
- Maintains an in-memory `onlineUsers` map (`userId -> Set<socketId>`) supporting multi-tab presence and broadcasting `user_status` updates.
- Shares `io` and `onlineUsers` on the Express `app` instance so REST routes (`utils/notify.js`) can push real-time `notification` events whenever exchanges, sessions, or reviews change.

### 3. Security & Validation (`backend/src/app.js`, `backend/src/middleware/`)
- **HTTP Security & Rate Limiting:** Uses `helmet()`, configurable origin-checked `cors()`, a global `/api` limiter (`300` req / 15 min), and a stricter `/api/auth` limiter (`30` req / 15 min) outside `NODE_ENV=test`.
- **Auth & RBAC:** Passwords hashed with `bcryptjs` (`User.pre('save')`) and excluded from JSON serialization (`toJSON`). `authenticate` verifies Bearer JWTs; `requireAdmin` protects `/api/admin/*`. Registration enforces `role: 'user'` server-side.
- **Input Validation:** Every mutation endpoint validates `req.body` against Zod schemas (`backend/src/validators/schemas.js`) via `validate(schema)`.

### 4. Database Modes (`backend/src/config/db.js`)
- **In-Memory Mode (`USE_IN_MEMORY_DB=true` or empty `MONGO_URI`):** Spins up `mongodb-memory-server` on startup and automatically seeds demo peers via `seedIfEmpty()` so the full app runs locally with zero external setup.
- **Persistent Mode (`USE_IN_MEMORY_DB=false`):** Connects to a local MongoDB instance or MongoDB Atlas via `MONGO_URI`.

### 5. Frontend State & Routing (`frontend/src/`)
- `AuthContext` manages the JWT stored in `localStorage` (`skill_exchange_token`) and hydrates the user via `/api/auth/me`.
- `SocketContext` connects to Socket.io once authenticated and invalidates React Query caches / surfaces live messages and notifications.
- `ProtectedRoute` guards `/`, `/discover`, `/exchanges`, `/sessions`, `/chat`, and `/profile`.

---

## API Overview

| Group | Endpoints |
| :--- | :--- |
| **Health** | `GET /api/health` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| **Users** | `GET /api/users`, `GET /api/users/matches`, `PUT /api/users/profile`, `GET /api/users/:id` |
| **Exchanges** | `POST /api/exchanges`, `GET /api/exchanges`, `PATCH /api/exchanges/:id/status` |
| **Sessions** | `POST /api/sessions`, `GET /api/sessions`, `PATCH /api/sessions/:id/status` |
| **Credits** | `GET /api/credits/history` |
| **Messages** | `GET /api/messages/conversations`, `GET /api/messages/:partnerId`, `POST /api/messages` |
| **Notifications** | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` |
| **Reviews** | `POST /api/reviews`, `GET /api/reviews/user/:userId` |
| **Admin** | `GET /api/admin/stats` (requires `admin` role) |

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure Environment
Copy `backend/.env.example` to `backend/.env`. By default, `USE_IN_MEMORY_DB=true` is enabled so you can run immediately without installing MongoDB, or set `USE_IN_MEMORY_DB=false` and provide `MONGO_URI`.

### 3. Run Backend & Frontend
```bash
# Terminal 1 (API + Socket.io on http://localhost:5000)
npm run dev:backend

# Terminal 2 (Vite React app on http://localhost:5173)
npm run dev:frontend
```

### Demo Accounts (auto-seeded in memory mode or via `npm run seed`)
- `alex@skillexchange.dev` / `password123` (React & Node.js)
- `maya@skillexchange.dev` / `password123` (UI/UX Design & Figma)
- `priya@skillexchange.dev` / `password123` (Python ML & SQL)
- `admin@skillexchange.dev` / `admin123` (Admin RBAC account)

### 4. Run Tests & Production Build
```bash
npm test         # Backend Jest + Supertest suite (uses mongodb-memory-server)
npm run build    # Frontend production bundle (frontend/dist)
```
