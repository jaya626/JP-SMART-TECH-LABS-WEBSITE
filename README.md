# JP Smart Tech Labs

E-commerce and services platform for **JP Smart Tech Labs**: custom 3D printing, engineering components and electronics. Customers can browse the shop, choose materials, manage a cart and wishlist, and request custom work. Sellers manage the store from a dedicated dashboard.

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 6, React Router 7, Zustand, Axios, three.js, Recharts |
| Backend | Node.js, Express 5, express-validator, Helmet, Multer |
| Database | Supabase PostgreSQL with Row Level Security (RLS) |
| Authentication | Supabase Auth: email + password with email verification, Google sign-in, role-based access |
| Email | Resend (verification, welcome and notification emails) |
| File storage | Supabase Storage (`product-images` bucket) |
| Payments | Cash on Delivery; Razorpay online payment (built, needs keys) |

---

## Table of contents

- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Supabase Auth settings](#supabase-auth-settings)
- [Available scripts](#available-scripts)
- [API reference](#api-reference)
- [Frontend routes](#frontend-routes)
- [Security model](#security-model)
- [Testing](#testing)
- [Project status](#project-status)
- [Known issues](#known-issues)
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
│   │   │   └── migrations/         # 001–034 SQL migrations (tables, RLS policies, grants, checkout)
│   │   ├── middleware/             # authenticate, authorize, upload, validation, errors, rate limit
│   │   ├── modules/                # One folder per feature
│   │   │   ├── auth/               #   routes → validators → controller → service
│   │   │   ├── categories/
│   │   │   ├── products/           #   products, product images, product materials
│   │   │   ├── cart/
│   │   │   ├── wishlist/
│   │   │   ├── account/            #   customer profile, addresses, orders
│   │   │   ├── checkout/           #   quote, place order, Razorpay verify/cancel
│   │   │   ├── contact/            #   contact form → seller inbox
│   │   │   └── seller/             #   seller dashboard APIs
│   │   ├── services/               # email.service.js + emailTemplates.js (Resend)
│   │   └── utils/                  # ApiError, Turnstile check
│   └── tests/                      # Jest tests (auth, checkout, seller, validators)
│
├── docs/                           # Project review and test report (PDF)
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
                                                    ├──────▶ Razorpay (online payments)
                                                    └──────▶ Resend (transactional email)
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
- A **Resend** account with a verified sending domain (for verification and welcome emails)
- A **Razorpay** account for online payments (test keys are enough; Cash on Delivery works without it)
- Optional: a **Google Cloud** OAuth client for Google sign-in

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

Apply the SQL migrations and create the storage bucket. See [Database setup](#database-setup), then configure [Supabase Auth settings](#supabase-auth-settings).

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
| `RESEND_API_KEY` | for email | Resend API key (**secret**). Without it, Supabase sends its own verification email. |
| `EMAIL_FROM` | for email | Sender, e.g. `JP SMART TECH LABS <no-reply@yourdomain.com>`. Must use a domain verified in Resend; `onboarding@resend.dev` only delivers to your own Resend account (in development the email is printed in the backend terminal instead). |
| `EMAIL_REPLY_TO` | no | Reply-to address for emails |
| `TURNSTILE_SECRET_KEY` | no | Cloudflare Turnstile secret. When set, login requires a CAPTCHA token. |

### `frontend/.env`

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | no | Backend base URL (default `http://localhost:5000/api/v1`) |
| `VITE_TURNSTILE_SITE_KEY` | no | Cloudflare Turnstile site key (shows the CAPTCHA on login) |

Variables prefixed with `VITE_` are bundled into the browser build. Never put secrets in them.

---

## Database setup

The migrations live in `backend/src/database/migrations/` and **must be applied in numeric order** (`001` → `034`). Paste each file into the Supabase **SQL Editor**, or apply them with the Supabase CLI.

| Range | Contents |
|---|---|
| 001–002 | `profiles` (with sign-up trigger and `app_role` enum), `addresses` |
| 003–009 | `categories`, `materials`, `products`, `product_images`, `product_materials`, `inventory`, `inventory_movements` |
| 010–013 | `carts`, `cart_items`, `wishlists`, `wishlist_items` |
| 014–018 | `orders`, `order_items`, `order_status_history`, `payments`, `refunds` |
| 019–022 | `services`, `service_requests`, `contact_messages`, `notifications` |
| 023–028 | `coupons`, `coupon_usage`, `shipments`, `shipment_tracking`, `product_reviews`, `audit_logs` |
| 029–030 | Remove unnecessary client privileges and set secure default privileges |
| 031–032 | Backend contact-form inserts, address map coordinates |
| 033 | Seller management: store settings, delivery zones, expenses, custom requests, review moderation |
| 034 | Checkout: `checkout_quote`, `place_order`, Razorpay functions, stock reservation triggers, `orders.payment_method` |

Every table has **RLS enabled**, with explicit policies and grants.

### Storage

Create a Supabase Storage bucket named **`product-images`** (public read). Product images are uploaded through the API to `<productId>/<timestamp>-<uuid>.<ext>`.

### Creating a seller account

Self-registration always creates a `customer`. To make a seller or admin, register normally, then update the role in SQL:

```sql
UPDATE public.profiles SET role = 'seller' WHERE email = 'owner@example.com';
```

---

## Supabase Auth settings

Set these in the Supabase dashboard (**Authentication**):

| Setting | Value |
|---|---|
| URL Configuration → Site URL | `http://localhost:5173` (your live site URL in production) |
| URL Configuration → Redirect URLs | `http://localhost:5173/**` and later `https://yourdomain.com/**` (needed for Google sign-in and password-reset links) |
| Sign In / Providers → Email → Confirm email | **On** (unverified accounts cannot log in) |
| Sign In / Providers → Google | On, with the Client ID and secret from Google Cloud. In Google Cloud, the authorized redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`. |
| SMTP | Use Resend (`smtp.resend.com`, port 465, user `resend`, password = API key). Supabase's built-in mailer only emails your own team, so password-reset emails need this. |
| Passwords → Leaked password protection | On |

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
| POST | `/auth/register` | Public | Register a customer (`fullName`, `email`, `phone`, `password`, `confirmPassword`) and email a verification link |
| POST | `/auth/verify-email` | Public | Exchange the emailed `token` for a session; sends the welcome email |
| POST | `/auth/resend-verification` | Public | New verification link (`email` and the sign-up `password`) |
| POST | `/auth/google/start` | Public | Google consent URL and one-time PKCE `codeVerifier` |
| POST | `/auth/google/callback` | Public | Finish Google sign-in (`code`, `codeVerifier`, `accountType`) |
| POST | `/auth/login` | Public | Log in (`email`, `password`, `accountType`: `customer` \| `seller`, `captchaToken?`) |
| POST | `/auth/refresh` | Public | Exchange `refreshToken` for a new session |
| POST | `/auth/forgot-password` | Public | Email a password-reset link |
| POST | `/auth/reset-password` | Recovery token | Set a new password |
| POST | `/auth/change-password` | Authenticated | Change password; signs out other devices |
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

### Account: `/account` (customer only)

| Method | Endpoint | Notes |
|---|---|---|
| GET, PATCH | `/account/profile` | Name and phone |
| GET, POST | `/account/addresses` | List or add addresses |
| PATCH, DELETE | `/account/addresses/:addressId` | Edit or delete an address |
| PATCH | `/account/addresses/:addressId/default` | Set the default address |
| GET | `/account/orders` | Order history with items and tracking |

### Checkout: `/checkout` (customer only)

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/checkout/quote` | Prices the cart: stock, coupon, delivery charge, allowed payment methods |
| POST | `/checkout/orders` | Places the order (`addressId`, `paymentMethod`: `cod` \| `online`, `couponCode?`, `notes?`) |
| POST | `/checkout/orders/:orderId/payment/verify` | Checks the Razorpay signature and confirms payment |
| POST | `/checkout/orders/:orderId/payment/cancel` | Cancels an unpaid online order and releases stock |

### Contact: `/contact`

| Method | Endpoint | Access |
|---|---|---|
| POST | `/contact` | Public (message goes to the seller inbox) |

### Seller: `/seller` (seller only)

| Area | Endpoints |
|---|---|
| Dashboard, analytics | `GET /dashboard`, `GET /analytics` |
| Products, inventory | `GET /products`, `PATCH /products/:productId/images/order`, `GET /inventory`, `POST /inventory/:productId/adjust`, `PATCH /inventory/:productId` |
| Categories, coupons | `GET/POST /categories`, `PATCH /categories/:categoryId`, `POST /categories/:categoryId/image`, `GET/POST /coupons`, `PATCH /coupons/:couponId` |
| Orders, payments | `GET /orders`, `GET /orders/:orderId`, `PATCH /orders/:orderId/status`, `PATCH /orders/:orderId/shipment`, `GET /payments` |
| Customers | `GET /inbox`, `PATCH /inbox/:messageId`, `GET /reviews`, `PATCH /reviews/:reviewId`, `GET /custom-requests`, `PATCH /custom-requests/:requestId` |
| Store | `GET /settings`, `PUT /settings/:key`, `GET/POST /delivery-zones`, `PATCH/DELETE /delivery-zones/:zoneId`, `GET/POST /expenses`, `PATCH/DELETE /expenses/:expenseId`, `GET/PATCH /profile` |

---

## Frontend routes

| Path | Page | Access |
|---|---|---|
| `/` | Home | Public |
| `/about`, `/contact`, `/materials`, `/terms-and-conditions` | Information pages | Public |
| `/shop`, `/product/:productId` | Shop and product details | Public |
| `/services`, `/services/:serviceSlug` | Services | Public |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Authentication | Public |
| `/verify-email` | Opens from the verification email | Public |
| `/auth/callback` | Google sign-in return page | Public |
| `/cart`, `/wishlist`, `/customer-account` | Customer area | Customer |
| `/checkout` | Checkout | Customer (cart required) |
| `/payment-processing`, `/payment-success`, `/payment-failed` | Payment result pages (opened from checkout with the order) | Public |
| any other path | Page not found | Public |
| `/seller/*` | Seller dashboard: dashboard, products, categories, inventory, orders, payments, coupons, reviews, inbox, analytics, custom studio, store management, settings | Seller |

Route protection in the browser (`ProtectedRoute`) only controls what the user sees. **Access is actually enforced by the API and by database RLS.**

---

## Security model

- **Authentication:** Supabase Auth issues the tokens. The API checks every token with Supabase (`authenticate` middleware).
- **Passwords:** Supabase Auth stores only a bcrypt hash; the API never stores or logs a password. New accounts must verify their email before logging in. A resend needs the sign-up password, so nobody can change or take over a pending account.
- **Google sign-in:** OAuth with PKCE; the one-time code is useless without the verifier kept by the browser tab that started the sign-in.
- **Authorization:** the `authorize(...roles)` middleware loads the role and active status from `profiles` on each request.
- **Database:** RLS is enabled on all tables. Customers can only reach their own rows. Orders, payments, refunds and notifications can't be written directly by clients. Migrations 029–030 remove unnecessary privileges.
- **HTTP hardening:** Helmet security headers, CORS limited to `FRONTEND_URL`, 1 MB body limit, rate limiting (100 requests per 15 minutes per IP on `/api/v1`, stricter limits on login, registration, verification and Google sign-in), and request validation with express-validator.
- **Uploads:** memory storage, file type and extension allow-lists, size and count limits.
- **Errors:** a central error handler. In production, unexpected errors are hidden; messages written for users are kept. Server errors are always logged.

Found a security issue? Please report it privately to the maintainers instead of opening a public issue.

---

## Testing

```bash
cd backend
npm test
```

There are currently **207 tests** covering authentication (registration, email verification, Google sign-in, password reset, validators, middleware), email delivery and templates, checkout, seller services, account and cart validators. Supabase, Resend and Razorpay are mocked, so no network access is needed.

The frontend has no automated tests yet; check it with `npm run build`.

---

## Project status

Full review and test report (9 December 2026): [docs/JP-Smart-Tech-Labs-Project-Review.pdf](docs/JP-Smart-Tech-Labs-Project-Review.pdf)

| Feature | Backend | Frontend |
|---|---|---|
| Registration with email verification, welcome email | ✅ | ✅ |
| Login, logout, session refresh, forgot/reset/change password | ✅ | ✅ |
| Google sign-in | ✅ | ✅ (needs Google enabled in Supabase) |
| Categories, products, images, materials | ✅ | ✅ |
| Cart and wishlist | ✅ | ✅ |
| Checkout: Cash on Delivery | ✅ | ✅ |
| Checkout: Razorpay online payment | ✅ | ✅ (needs keys) |
| Customer account: profile, addresses, orders | ✅ | ✅ |
| Contact form → seller inbox | ✅ | ✅ |
| Seller panel: dashboard, products, categories, inventory, coupons, orders, payments, analytics, store settings, inbox | ✅ | ✅ |
| Seller custom studio and review moderation | ✅ | ✅ (customers can't submit requests or reviews yet) |
| Order notification emails | 🟡 helper ready | ⏳ |
| Customer custom print requests, product reviews, order cancel/return, refunds | ⏳ | ⏳ |
| Gallery, Quote, Customization pages | n/a | ⏳ empty files |
| Materials and Services pages from the database | ✅ API | 🟡 fixed page text |

✅ done · 🟡 partial · ⏳ not started

---

## Known issues

From the test review; details and fixes are in the PDF report.

| Priority | Issue |
|---|---|
| High | Password-reset emails use Supabase's built-in mailer, which only emails your own team. Set Supabase SMTP to Resend. |
| High | Add `http://localhost:5173/**` (and the live URL) to Supabase Redirect URLs, or reset links land on the home page. |
| High | The Supabase project is in Sydney; each query takes 0.4–1.5 s from India. Move to Mumbai (`ap-south-1`) before launch. |
| High | Add `app.set("trust proxy", 1)` for production hosting, or all visitors share one rate limit. |
| Medium | Home customizer "Add to cart" does nothing; no customer custom requests, reviews, order cancel or order emails yet. |
| Medium | Razorpay keys, Turnstile CAPTCHA and leaked-password protection not configured. |
| Low | Single 2.8 MB frontend bundle; route-level code splitting would speed up the first visit. |

---

## Roadmap

1. **Before launch:** the four high-priority known issues, Razorpay keys, verified Resend domain, Google consent screen published.
2. **Customer features:** custom print requests with 3D file upload, product reviews, order cancel and returns, invoice download.
3. **Notifications:** order placed, shipped and delivered emails; replies to contact messages.
4. **Payments:** Razorpay webhook and refunds.
5. **Content:** Gallery, Quote and Customization pages; load Materials and Services from the database; privacy policy.
6. **Quality:** route-level code splitting, frontend tests, ESLint in the repo, CI.

---

## Contributing

1. Create a feature branch from `main`.
2. Follow the existing module layout (`routes → validators → controller → service`) and add any new database change as a **new numbered migration**. Never edit a migration that has already been applied.
3. Run `npm test` in `backend/` and `npm run build` in `frontend/` before opening a pull request.
4. Never commit `.env` files or secrets.

---

© JP Smart Tech Labs. All rights reserved.
