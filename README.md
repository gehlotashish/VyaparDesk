# VyaparDesk (MERN Stack)

VyaparDesk is a business management, POS billing, inventory, Udhaar, and GST reporting application structured as a cleanly separated MERN monorepo (`frontend/` + `backend/`).

## Project Structure

```text
VyaparDesk/
├── frontend/          # React 19 + Vite + React Router + Recharts
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── data/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── styles/
│   │   └── utils/
│   ├── .env.example
│   └── package.json
├── backend/           # Express + Mongoose REST API
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── docs/              # Audit and architecture notes
├── .gitignore
├── package.json
└── README.md
```

## Environment Setup

1. Frontend (`frontend/.env`):
   ```env
   VITE_API_URL=http://localhost:5000/api
   ```
2. Backend (`backend/.env`):
   ```env
   PORT=5000
   NODE_ENV=development
   FRONTEND_URL=http://localhost:5173
   MONGODB_URI=mongodb://127.0.0.1:27017/vyapardesk
   JWT_SECRET=replace_with_strong_random_secret
   ```

## Root Commands

- `npm run dev:frontend` — Start the Vite frontend dev server
- `npm run dev:backend` — Start the Express backend server
- `npm run dev` — Start both backend and frontend concurrently
- `npm run build` — Build the production frontend bundle
- `npm run lint` — Lint frontend source files
- `npm run test` — Run backend automated tests
