# Online Skill Exchange & Peer Learning Platform

A full-stack MERN + Socket.io application where peers offer and request skills, get ranked by a weighted matching algorithm, exchange messages and live notifications in real time, schedule learning sessions, earn/spend time credits (1 hour taught = 1 credit), and leave ratings and reviews.

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, TanStack React Query, Socket.io Client, Lucide Icons
- **Backend:** Node.js, Express.js, MongoDB & Mongoose, Socket.io, JWT, bcryptjs, Zod, Helmet, Express Rate Limit
- **Testing & CI/CD:** Jest, Supertest, MongoDB Memory Server, GitHub Actions
- **Deployment:** Vercel (frontend), Render (backend), MongoDB Atlas (database)

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure Environment
Copy `backend/.env.example` to `backend/.env` (by default `USE_IN_MEMORY_DB=true` is enabled so you can run & demo immediately without a local MongoDB install, or set `USE_IN_MEMORY_DB=false` and provide your MongoDB Atlas `MONGO_URI`).

### 3. Run Backend & Frontend
```bash
# Terminal 1
npm run dev:backend

# Terminal 2
npm run dev:frontend
```

### Demo Accounts (auto-seeded in memory mode or via `npm run seed`)
- `alex@skillexchange.dev` / `password123` (React & Node.js)
- `maya@skillexchange.dev` / `password123` (UI/UX Design & Figma)
- `priya@skillexchange.dev` / `password123` (Python ML & SQL)
- `admin@skillexchange.dev` / `admin123` (Admin RBAC account)

### 4. Run Tests
```bash
npm test
```

## API Overview (20+ REST Endpoints)
- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/users`, `GET /api/users/matches`, `PUT /api/users/profile`, `GET /api/users/:id`
- `POST /api/exchanges`, `GET /api/exchanges`, `PATCH /api/exchanges/:id/status`
- `POST /api/sessions`, `GET /api/sessions`, `PATCH /api/sessions/:id/status`
- `GET /api/credits/history`
- `GET /api/messages/conversations`, `GET /api/messages/:partnerId`, `POST /api/messages`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- `POST /api/reviews`, `GET /api/reviews/user/:userId`
- `GET /api/admin/stats` (Admin RBAC)
