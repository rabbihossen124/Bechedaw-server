# Bechedaw.com - Server

Backend API for **Bechedaw.com - Community Buy & Sell Marketplace for Pre-Owned Goods**.

## Tech Stack
- Express.js 5 + TypeScript (Modular Pattern)
- MongoDB (native driver with aggregation pipelines)
- BetterAuth JWT Verification (`jose` remote JWKS)
- Zod request validation
- Stripe Checkout & Webhook verification
- Google Gemini API (`@google/genai`)

## Project Structure
```text
src/
├── app.ts
├── server.ts
├── config/          # env & MongoDB connection
├── middlewares/     # auth/RBAC, validate, error, notFound
├── modules/
│   ├── ai/
│   ├── analytics/
│   ├── category/
│   ├── health/
│   ├── listing/
│   ├── order/
│   ├── payment/
│   ├── review/
│   ├── sellerApplication/
│   └── user/
├── scripts/
│   └── seedAdmin.ts
├── types/
└── utils/
```

## API Route Groups
- `GET /api/v1/health` — Server health check
- `/api/v1/users` — Profile, wishlist, and admin user management
- `/api/v1/seller-applications` — Become a seller applications & admin review
- `/api/v1/sellers` — Admin seller listing, details, and status controls
- `/api/v1/categories` — Public active categories & admin CRUD (delete protected)
- `/api/v1/listings` — Public browse (search/filter/sort/pagination), featured, details (`views +1`), seller CRUD, and admin moderation
- `/api/v1/orders` — Order creation (DB price), buyer/seller/admin orders & role-based status flow
- `/api/v1/payments` — Stripe Checkout Session, server-side verification, webhook, history & admin refund
- `/api/v1/reviews` — Delivered-order reviews, testimonials, seller/listing ratings & admin deletion
- `/api/v1/analytics` — MongoDB aggregation analytics for user, seller, and admin dashboards
- `POST /api/v1/ai/chat` — Bechedaw Assistant powered by Google Gemini using safe public listing context

## Environment Variables
Copy `.env.example` to `.env` and fill in your own credentials (never commit `.env`):
- `PORT`
- `NODE_ENV`
- `MONGODB_URI`
- `MONGODB_DB_NAME`
- `CLIENT_URL`
- `BETTER_AUTH_URL`
- `BETTER_AUTH_JWKS_URL`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `ADMIN_NAME`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

## Scripts
```bash
npm install
npm run dev         # Start dev server with tsx watch
npm run typecheck   # TypeScript typecheck
npm run build       # Compile TypeScript to dist/
npm start           # Run compiled server
npm run seed:admin  # Seed admin account compatible with BetterAuth
```

## npm Packages Used
- `@google/genai`
- `cors`
- `dotenv`
- `express`
- `jose`
- `mongodb`
- `stripe`
- `zod`
- Dev: `typescript`, `tsx`, `@types/node`, `@types/express`, `@types/cors`
