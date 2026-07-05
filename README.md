EstateAI Pro — Backend
A Node.js + Express + PostgreSQL backend for the EstateAI Pro frontend, with Firebase Auth for authentication, property CRUD, search/filtering, wishlists, and an agents directory.
Pushing to GitHub
```bash
git init
git add .
git commit -m "Initial commit: EstateAI Pro backend"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```
`.env` and `firebase-service-account.json` are excluded via `.gitignore` — never commit these.
1. Requirements
Node.js 18+
PostgreSQL 14+
A Firebase project with Email/Password sign-in method enabled
2. Enable Email/Password in Firebase
Go to console.firebase.google.com
Open your estate-pro-32163 project
Go to Authentication → Sign-in method
Enable Email/Password
Click Save
3. Get the Firebase Service Account key (backend only)
The backend needs a service account to verify Firebase tokens:
Firebase Console → Project Settings (gear icon)
Click the Service accounts tab
Click "Generate new private key"
Save the downloaded JSON file as `firebase-service-account.json` in the repo root
This file is already in `.gitignore` — never commit it
4. Setup
```bash
npm install
cp .env.example .env
# Edit .env — set DB credentials
# FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json  ← already set
npm run setup     # runs DB migration (adds firebase_uid column) + seeds demo data
npm run dev       # starts on http://localhost:4000
```
5. How auth works now
Before (JWT)	Now (Firebase Auth)
`POST /api/auth/register`	Firebase `createUserWithEmailAndPassword()` on frontend → `POST /api/auth/sync` to link to PostgreSQL
`POST /api/auth/login`	Firebase `signInWithEmailAndPassword()` on frontend → backend verifies ID token
JWT stored in sessionStorage	Firebase ID token stored in sessionStorage, auto-refreshed by `onAuthStateChanged`
Password hash in PostgreSQL	Password managed entirely by Firebase
6. API summary
```
POST   /api/auth/sync              called after Firebase register — links UID to PostgreSQL
GET    /api/auth/me                requires Firebase Bearer token

GET    /api/properties             public search + filters
GET    /api/properties/:id
POST   /api/properties             agent/builder/admin only
PUT    /api/properties/:id         owner or admin only
DELETE /api/properties/:id         owner or admin only
GET    /api/properties/mine/listings
GET    /api/properties/admin/pending   admin only

GET    /api/wishlist               requires auth
POST   /api/wishlist/:id
DELETE /api/wishlist/:id
POST   /api/wishlist/:id/toggle

GET    /api/agents
GET    /api/stats
GET    /api/stats/by-city          admin only
```
7. Deployment (Render / Railway)
Both Render and Railway support Node + managed Postgres add-ons.
For the Firebase service account — since you can't upload files to most hosting platforms, use Option B in `.env.example`: copy the three values (`project_id`, `client_email`, `private_key`) from the downloaded JSON into individual environment variables on your host's dashboard.
Environment variables to set on your host:
`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` → from your managed Postgres
`FIREBASE_PROJECT_ID` → `estate-pro-32163`
`FIREBASE_CLIENT_EMAIL` → from the service account JSON (`client_email` field)
`FIREBASE_PRIVATE_KEY` → from the service account JSON (`private_key` field — include the full `-----BEGIN...-----END-----` block)
`CORS_ORIGIN` → your frontend's domain
`NODE_ENV` → `production`

What's real vs. what's still mocked
Wired to the real backend: login, register, "Sign In"/"Sign Out" nav state,
the Listings page (search results, Buy/Rent toggle, City filter, sort dropdown,
pagination count), and the wishlist heart icon on property cards.
Still the original static demo (out of scope for this pass): the rest of the
buyer/tenant/agent/builder/admin dashboards, leads/leases/payments/maintenance/KYC,
the AI chat (which calls `api.anthropic.com` directly from the browser — you'll
want to proxy that through your own backend before shipping, since it has no
API key wired in and shouldn't ever get one client-side), and the property
detail page (still shows the hardcoded "Prestige Sky High" example).
1. Requirements
Node.js 18+
PostgreSQL 14+
2. Setup
```bash
npm install
cp .env.example .env   # edit DB credentials, JWT_SECRET
npm run setup           # runs migration + seed
npm run dev             # starts on http://localhost:4000
```
Visit `http://localhost:4000` — the frontend is served from `/public/index.html`
by the same server, so there's no separate frontend process to run.
3. Demo accounts (all use password: `password123`)
Role	Email
buyer	buyer@demo.com
tenant	tenant@demo.com
agent	agent@demo.com
agent	agent2@demo.com
builder	builder@demo.com
admin	admin@demo.com
4. API summary
```
POST   /api/auth/register          create account (buyer/tenant/agent/builder)
POST   /api/auth/login             returns { user, token }
GET    /api/auth/me                requires Bearer token

GET    /api/properties             public search: q, listingType, propertyType,
                                    city, minPrice, maxPrice, bhk, minBhk, sort,
                                    page, limit
GET    /api/properties/:id
POST   /api/properties             agent/builder/admin only (status=pending
                                    unless admin)
PUT    /api/properties/:id         owner or admin only; only admin can change status
DELETE /api/properties/:id         owner or admin only
GET    /api/properties/mine/listings   agent/builder/admin only

GET    /api/wishlist               requires auth
POST   /api/wishlist/:id
DELETE /api/wishlist/:id
POST   /api/wishlist/:id/toggle

GET    /api/agents                 public, optional ?city=

GET    /api/stats                  public live counts: listings, agents, cities
                                    (admins also get pendingModeration count)
GET    /api/properties/admin/pending   admin only — listings awaiting moderation
```
All responses follow `{ success: true, data: {...} }` or
`{ success: false, error: "...", details?: [...] }`.
5. Deployment options
Railway / Render: both support a Node web service + managed Postgres
add-on out of the box. Point `DATABASE_URL` (or the individual `DB_*` vars)
at the managed instance, set `JWT_SECRET` to a long random value, run
`npm run setup` once via their shell/console, then deploy.
Fly.io: similar — `fly postgres create`, attach it to the app, set secrets,
deploy with a basic `Dockerfile` (`node:18-slim`, `npm ci`, `npm start`).
Your own VPS: install Postgres + Node, use `pm2` or a systemd unit to keep
`node src/app.js` running, put nginx in front for TLS.
Wherever you deploy, change:
`JWT_SECRET` to a long random value (never reuse the one in this `.env`)
`CORS_ORIGIN` to your actual frontend origin instead of `*`
Database credentials to the managed instance's connection info
6. Security notes for production
Rate limiting is already in place (general + stricter on `/api/auth`).
Passwords are hashed with bcrypt (cost factor 10).
Ownership/role checks are enforced server-side on every write endpoint —
the frontend's role selector is just UX, not a security boundary.
`helmet()` sets sensible default security headers.
Consider adding HTTPS termination (via your host or a reverse proxy) before
going live — this server speaks plain HTTP.
