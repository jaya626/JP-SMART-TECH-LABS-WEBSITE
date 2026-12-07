# JP Smart Tech Labs

E-commerce and services platform for **JP Smart Tech Labs**: custom 3D printing, engineering components and electronics. Customers can browse the shop, choose materials, manage a cart and wishlist, and request custom work. Sellers manage the store from a dedicated dashboard.

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 6, React Router 7, Zustand, Axios, three.js, Recharts |
| Backend | Node.js, Express 5, express-validator, Helmet, Multer |
| Database | Supabase PostgreSQL with Row Level Security (RLS) |
| Authentication | Supabase Auth (email + password, role-based access) |
| File storage | Supabase Storage (`product-images` bucket) |
| Payments | Razorpay (planned, see [Roadmap](#roadmap)) |

---

## Table of contents

- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Available scripts](#available-scripts)
- [API reference](#api-reference)
- [Frontend routes](#frontend-routes)
- [Security model](#security-model)
- [Testing](#testing)
- [Project status](#project-status)
- [Roadmap](#roadmap)
- [Contributing](#contributing)

---

## Project structure

```
JP/
├── backend/
│   ├── server.js                   # Starts the HTTP server
│   ├── src/
│   │   ├── app.js                  # Express app: security middleware, routes, error handling
│   │   ├── config/env.js           # Loads environment variables
│   │   ├── database/
│   │   │   ├── supabase.js         # Admin client + per-user (RLS) client factories
│   │   │   └── migrations/         # 001–030 SQL migrations (tables, RLS policies, grants)
│   │   ├── middleware/             # authenticate, authorize, upload, validation, errors, rate limit
│   │   ├── modules/                # One folder per feature
│   │   │   ├── auth/               #   routes → validators → controller → service
│   │   │   ├── categories/
│   │   │   ├── products/           #   products, product images, product materials
│   │   │   ├── cart/
│   │   │   └── wishlist/
│   │   └── utils/ApiError.js       # Operational error class
│   └── tests/auth/                 # Jest unit tests
│
└── frontend/
    ├── index.html
    ├── public/images/              # Static images (hero, categories, logo)
    └── src/
        ├── main.jsx / App.jsx      # Entry point and route definitions
        ├── components/             # layout, home, account, seller, customization, gallery, common
        ├── pages/                  # Public pages, customer/ account, seller/ dashboard
        ├── services/               # Axios API client and feature services
        ├── store/                  # Zustand stores
        ├── hooks/ utils/           # Shared hooks and helpers
        └── styles/                 # Global, page and seller stylesheets
```

---

## Architecture

```
┌──────────────┐   HTTPS + Bearer token   ┌──────────────────┐        ┌────────────────────────┐
│ React (Vite) │ ───────────────────────▶ │ Express API (v1) │ ─────▶ │ Supabase               │
│  frontend    │ ◀─────────────────────── │  /api/v1/*       │ ◀───── │  Auth · Postgres · RLS │
└──────────────┘        JSON              └──────────────────┘        │  Storage               │
                                                    │                 └────────────────────────┘
                                                    └──────▶ Razorpay (planned)
```

- **Feature modules:** each backend feature has the same layers, `*.routes.js` → `*.validators.js` → `*.controller.js` → `*.service.js`.
- **Two Supabase clients:**
  - `supabaseAdmin` uses the service-role key and **bypasses RLS**. It's used for public catalogue reads and seller operations, after Express has already checked authentication and the user's role.
  - `createSupabaseUserClient(token)` uses the anon key plus the user's access token, **so RLS applies**. It's used for customer data such as the cart and wishlist, so the database enforces ownership as a second layer.
- **Roles:** `customer`, `seller`, `admin`, stored in `public.profiles.role`. New sign-ups are always created as `customer` by a database trigger. The backend reads the role from the database, never from the token.
- **Money:** all prices are stored as integer **paise** (`*_paise` columns). The server always calculates prices; it never trusts a price sent by the client.

---

## Getting started

### Prerequisites

- **Node.js 20+** (developed on Node 24) and npm
- A **Supabase** project
- A **Razorpay** account (test keys are enough for development)

### 1. Clone and install

```bash
git clone https://github.com/jaya626/JP-SMART-TECH-LABS-WEBSITE.git
cd JP-SMART-TECH-LABS-WEBSITE

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure environment variables

```bash
cp backend/.env.example backend/.env
# create frontend/.env (see below)
```

Fill in the values described in [Environment variables](#environment-variables).

### 3. Set up the database

Apply the SQL migrations and create the storage bucket. See [Database setup](#database-setup).

### 4. Run the apps

```bash
# Terminal 1: API on http://localhost:5000
cd backend
npm run dev

# Terminal 2: website on http://localhost:5173
cd frontend
npm run dev
```

Check the API is running: `GET http://localhost:5000/api/v1/health`

---

## Environment variables

> `.env` files are git-ignored. Never commit real keys. The **service-role key** and **Razorpay secrets** must only ever exist on the backend.

### `backend/.env`

| Variable | Required | Description |
|---|---|---|
| `PORT` | no | API port (default `5000`) |
| `NODE_ENV` | **yes in production** | `development` or `production`. Production hides internal error details. |
| `API_VERSION` | no | URL version prefix (default `v1`) |
| `FRONTEND_URL` | yes | Allowed CORS origin, e.g. `http://localhost:5173` |
| `SUPABASE_URL` | yes | Supabase project URL |
| `SUPABASE_ANON_KEY` | yes | Supabase anon (public) key |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Supabase service-role key (**secret**) |
| `RAZORPAY_KEY_ID` | for payments | Razorpay key ID |
| `RAZORPAY_KEY_SECRET` | for payments | Razorpay key secret (**secret**) |
| `RAZORPAY_WEBHOOK_SECRET` | for payments | Razorpay webhook signing secret (**secret**) |

### `frontend/.env`

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | no | Backend base URL (default `http://localhost:5000/api/v1`) |

Variables prefixed with `VITE_` are bundled into the browser build. Never put secrets in them.

---

## Database setup

The migrations live in `backend/src/database/migrations/` and **must be applied in numeric order** (`001` → `030`). Paste each file into the Supabase **SQL Editor**, or apply them with the Supabase CLI.

| Range | Contents |
|---|---|
| 001–002 | `profiles` (with sign-up trigger and `app_role` enum), `addresses` |
| 003–009 | `categories`, `materials`, `products`, `product_images`, `product_materials`, `inventory`, `inventory_movements` |
| 010–013 | `carts`, `cart_items`, `wishlists`, `wishlist_items` |
| 014–018 | `orders`, `order_items`, `order_status_history`, `payments`, `refunds` |
| 019–022 | `services`, `service_requests`, `contact_messages`, `notifications` |
| 023–028 | `coupons`, `coupon_usage`, `shipments`, `shipment_tracking`, `product_reviews`, `audit_logs` |
| 029–030 | Remove unnecessary client privileges and set secure default privileges |

Every table has **RLS enabled**, with explicit policies and grants.

### Storage

Create a Supabase Storage bucket named **`product-images`** (public read). Product images are uploaded through the API to `<productId>/<timestamp>-<uuid>.<ext>`.

### Creating a seller account

Self-registration always creates a `customer`. To make a seller or admin, register normally, then update the role in SQL:

```sql
UPDATE public.profiles SET role = 'seller' WHERE email = 'owner@example.com';
```

---

## Available scripts

### Backend (`/backend`)

| Command | Description |
|---|---|
| `npm run dev` | Start the API with nodemon (auto-reload) |
| `npm start` | Start the API with Node |
| `npm test` | Run the Jest test suite |

### Frontend (`/frontend`)

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite dev server on port 5173 |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |

---

## API reference

Base URL: `http://localhost:5000/api/v1`

Responses use a consistent shape:

```json
{ "success": true, "message": "…", "data": { } }
{ "success": false, "message": "…", "statusCode": 400 }
```

Authenticated requests send `Authorization: Bearer <access_token>`.

### Health

| Method | Endpoint | Access |
|---|---|---|
| GET | `/health` | Public |

### Auth: `/auth`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/register` | Public | Register a customer (`fullName`, `email`, `phone`, `password`, `confirmPassword`) |
| POST | `/auth/login` | Public | Log in (`email`, `password`, `accountType`: `customer` \| `seller`) |
| POST | `/auth/refresh` | Public | Exchange `refreshToken` for a new session |
| POST | `/auth/logout` | Authenticated | End the current session |
| GET | `/auth/me` | Authenticated | Current user's profile |

### Categories: `/categories`

| Method | Endpoint | Access |
|---|---|---|
| GET | `/categories` | Public |
| GET | `/categories/:id` | Public |

### Products: `/products`

| Method | Endpoint | Access | Notes |
|---|---|---|---|
| GET | `/products` | Public | Query: `page`, `limit`, `search`, `categoryId`, `materialId`, `minPrice`, `maxPrice`, `featured`, `status` |
| GET | `/products/:id` | Public | Full details with images and materials |
| POST | `/products` | Seller, Admin | Create product (prices in paise) |
| PATCH | `/products/:id` | Seller, Admin | Update product |
| DELETE | `/products/:id` | Seller, Admin | Soft delete (status → `archived`) |

### Product images

| Method | Endpoint | Access | Notes |
|---|---|---|---|
| POST | `/products/:id/images` | Seller, Admin | `multipart/form-data`, field `images`; up to 5 files, 5 MB each, JPEG/PNG/WebP |
| PATCH | `/products/:id/images/:imageId/primary` | Seller, Admin | Set primary image |
| DELETE | `/products/:id/images/:imageId` | Seller, Admin | Delete image and storage object |

### Materials

| Method | Endpoint | Access |
|---|---|---|
| GET | `/products/materials` | Public |
| GET | `/products/:id/materials` | Public |
| POST | `/products/:id/materials` | Seller, Admin |
| PATCH | `/products/:id/materials/:materialId` | Seller, Admin |
| DELETE | `/products/:id/materials/:materialId` | Seller, Admin |

### Cart: `/cart` (customer only)

| Method | Endpoint | Body |
|---|---|---|
| GET | `/cart` | none |
| POST | `/cart/items` | `productId`, `materialId?`, `quantity` (1–99), `customization?` |
| PATCH | `/cart/items/:itemId` | `quantity` |
| DELETE | `/cart/items/:itemId` | none |
| DELETE | `/cart/items` | none (clears the cart) |

### Wishlist: `/wishlist` (customer only)

| Method | Endpoint | Body |
|---|---|---|
| GET | `/wishlist` | none |
| POST | `/wishlist/items` | `productId` |
| DELETE | `/wishlist/items/:productId` | none |
| DELETE | `/wishlist/items` | none (clears the wishlist) |

---

## Frontend routes

| Path | Page | Access |
|---|---|---|
| `/` | Home | Public |
| `/about`, `/contact`, `/materials`, `/terms-and-conditions` | Information pages | Public |
| `/shop`, `/product/:productId` | Shop and product details | Public |
| `/services`, `/services/:serviceSlug` | Services | Public |
| `/login`, `/register` | Authentication | Public |
| `/cart`, `/wishlist`, `/customer-account` | Customer area | Customer |
| `/checkout` | Checkout | Customer (cart required) |
| `/payment-processing`, `/payment-success`, `/payment-failed` | Payment result pages | Public |
| `/seller/*` | Seller dashboard: dashboard, products, categories, inventory, orders, payments, coupons, reviews, inbox, analytics, custom studio, store management, settings | Seller |

Route protection in the browser (`ProtectedRoute`) only controls what the user sees. **Access is actually enforced by the API and by database RLS.**

---

## Security model

- **Authentication:** Supabase Auth issues the tokens. The API checks every token with Supabase (`authenticate` middleware).
- **Authorization:** the `authorize(...roles)` middleware loads the role and active status from `profiles` on each request.
- **Database:** RLS is enabled on all tables. Customers can only reach their own rows. Orders, payments, refunds and notifications can't be written directly by clients. Migrations 029–030 remove unnecessary privileges.
- **HTTP hardening:** Helmet security headers, CORS limited to `FRONTEND_URL`, 1 MB body limit, rate limiting (100 requests per 15 minutes per IP on `/api/v1`), and request validation with express-validator.
- **Uploads:** memory storage, file type and extension allow-lists, size and count limits.
- **Errors:** a central error handler; internal error details are hidden when `NODE_ENV=production`.

Found a security issue? Please report it privately to the maintainers instead of opening a public issue.

---

## Testing

```bash
cd backend
npm test
```

There are currently **37 unit tests** covering the auth service, auth validators, and the `authenticate` and `authorize` middleware. Supabase is mocked, so no network access is needed.

---

## Project status

| Feature | Backend | Frontend |
|---|---|---|
| Registration, login, logout, session refresh | ✅ | ✅ |
| Categories | ✅ read | ✅ |
| Products, images, materials | ✅ | ✅ shop and details · 🟡 seller management UI |
| Cart and wishlist | ✅ | ✅ |
| Checkout | ⏳ | 🟡 address and cart review |
| Orders, payments (Razorpay), refunds | ⏳ schema ready | 🟡 UI with demo data |
| Inventory, coupons, reviews, shipments, notifications | ⏳ schema ready | 🟡 UI with demo data |
| Services, quotes, STL customization, contact form | ⏳ schema ready | 🟡 UI built |
| Customer account (profile, addresses, orders) | ⏳ | 🟡 UI with demo data |

✅ done · 🟡 partial or demo data · ⏳ not started

---

## Roadmap

1. **Hardening:** check environment variables at startup, stricter limits on auth endpoints, verify the CAPTCHA on the server, tighten column-level grants (cart price, service requests), `updated_at` triggers.
2. **Orders and payments:** a single database function that creates an order from the cart; Razorpay order creation, server-side signature check, and a webhook that safely ignores repeat deliveries.
3. **Customer account APIs:** addresses, profile, password reset, order history.
4. **Seller APIs:** inventory, coupons, order management, shipments, reviews, analytics; replace the dashboard's demo data.
5. **Services:** quote requests, private STL uploads, contact messages, notifications.
6. **Quality:** route-level code splitting and image optimisation on the frontend, ESLint, integration and frontend tests, CI.

---

## Contributing

1. Create a feature branch from `main`.
2. Follow the existing module layout (`routes → validators → controller → service`) and add any new database change as a **new numbered migration**. Never edit a migration that has already been applied.
3. Run `npm test` in `backend/` and `npm run build` in `frontend/` before opening a pull request.
4. Never commit `.env` files or secrets.

---

© JP Smart Tech Labs. All rights reserved.
