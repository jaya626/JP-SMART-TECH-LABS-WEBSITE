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
- [Deploying the frontend (Vercel)](#deploying-the-frontend-vercel)
- [Run with Docker](#run-with-docker)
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
├── compose.yaml                    # Runs the whole website in Docker
├── backend/
│   ├── Dockerfile.api              # API image (Dockerfile adds Bambu Studio for slicing)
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
    ├── Dockerfile / nginx.conf     # Website image: pages and load balancer
    ├── index.html
    ├── public/brand/               # Logo and app icons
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
| `FRONTEND_URL` | yes | Website address(es) allowed by CORS, comma separated, e.g. `https://example.com,https://www.example.com`. The first is used for email links. In development `localhost:5173` and `localhost:4173` (vite preview) are always allowed. |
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
| `TRUST_PROXY` | no | Proxy hops in front of the API, used for client IPs in rate limiting. Default `1` in production, `0` in development. On Render the visitor's address comes from Cloudflare's `CF-Connecting-IP` header instead (`middleware/clientIp.js`). |
| `API_RATE_LIMIT_MAX` | no | Requests allowed per IP per 15 minutes on `/api/v1` (default `600`). Catalogue answers served from memory do not count, but every request counts towards a second limit 20 times as high. |

### `frontend/.env`

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | no | Backend base URL (default `http://localhost:5000/api/v1`) |
| `VITE_TURNSTILE_SITE_KEY` | no | Cloudflare Turnstile site key (shows the CAPTCHA on login) |

Variables prefixed with `VITE_` are bundled into the browser build. Never put secrets in them.

---

## Database setup

The migrations live in `backend/src/database/migrations/` and **must be applied in numeric order** (`001` → `046`). Paste each file into the Supabase **SQL Editor**, or apply them with the Supabase CLI.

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
| 035 | Customer order cancellation (paid orders too, refunded by the seller), product reviews with photos and videos (`media` column, public `review-media` bucket), seller refunds |
| 036 | Home page offer banners (`promo_banners`, public `promo-banners` bucket, `public_promo_banners()` function) and 7 missing foreign-key indexes |
| 037 | Seller shipping charge (flat charge, free above an amount) and the two payment modes (online, Cash on Delivery) |
| 038 | Inbox message types: contact, quote request, bulk order (`contact_messages.source`, `service_request_id`) |

Every table has **RLS enabled**, with explicit policies and grants.

### Demo catalogue (testing data)

`backend/scripts/seed-demo-catalog.js` loads the demo shop data from `backend/scripts/demo-catalog.data.js`: 5 categories and 15 products with 3 images each, prices, specifications, warranty, materials and stock.

1. From `backend/`, upload the images and generate the SQL:
   `node scripts/seed-demo-catalog.js --images "<path>/Demo_Product_Images"`
   (images go to `product-images/demo/`; add `--skip-upload` to only regenerate the SQL).
2. Paste `backend/src/database/seeds/demo_catalog.sql` into the Supabase SQL Editor and run it.

The SQL hides every other category and archives every other product. Archived products leave the shop but stay linked to past orders. It can be run again safely.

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

## Deploying the frontend (Vercel)

`frontend/vercel.json` (set the Vercel project root to `frontend/`):

- sends every path to `index.html`, so refreshing a page such as `/shop` no longer shows 404;
- adds security headers (Content-Security-Policy, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy);
- caches hashed files in `/assets` for a year and images for 30 days.

The CSP lets the site call any `https:` API (the Render backend, Supabase), Razorpay checkout and Cloudflare Turnstile; add a domain there if a new third-party script is introduced.

---

## Run with Docker

Runs the whole website on one computer: the pages, the API copies and a load balancer. The live site does not use it (Vercel serves the pages, Render runs the API).

```
Browser ──▶ web (nginx: pages + load balancer) ──▶ api copy 1 ──▶ Supabase
                                               └─▶ api copy 2 ──▶ Supabase
```

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and start it.
2. Fill in `backend/.env` and `frontend/.env` ([Environment variables](#environment-variables)). Docker uses the same database as `backend/.env`.
3. In the project folder, run one of these:

| To | Command |
|---|---|
| Start, or update after a code change | `docker compose up -d --build` |
| Run 4 API copies | `docker compose up -d --scale api=4` |
| See what is running | `docker compose ps` |
| Watch the logs (`copy=` shows which API copy answered) | `docker compose logs -f` |
| Stop | `docker compose down` |

4. Open http://localhost:8080 in Chrome, Edge or Firefox. Use `localhost`, not `127.0.0.1`, or sign-in will not work.

Good to know:

- **Each visitor stays on one copy**, because login limits and recent sign-ins are remembered per copy. If a copy stops, its visitors move to another. From one computer you therefore always see the same copy in the logs.
- **The number of copies does not change by itself.** Docker Compose has no autoscaling. To change the usual number, put `API_COPIES=4` in a `.env` file next to `compose.yaml` (`SITE_PORT` and `SITE_URL` can be set there too).
- **Secrets stay out of the images.** `backend/.env` is only read when the API starts.
- **Google sign-in** needs `http://localhost:8080` added to the allowed addresses, as in `backend/GOOGLE_SETUP.md`.
- **Not ready for the internet as it is.** The port is open to this computer only and uses plain http. A real server also needs an HTTPS proxy in front, and nginx must then be told to trust that proxy for visitors' addresses (`set_real_ip_from`). On `jpsmarttechlabs.com` the pages always call `api.jpsmarttechlabs.com`.
- `frontend/nginx.conf` repeats the page addresses and headers of `vercel.json`. A test fails if they differ.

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
| `npm test` | Run the Vitest unit tests |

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
| GET | `/products/:id/reviews` | Public | Approved reviews and rating summary (`limit`, `offset`) |
| GET | `/products/:id/reviews/mine` | Customer | Whether you can review the product, and your review |
| POST | `/products/:id/reviews` | Customer | `rating` 1–5, `title?`, `review` (10–2000 chars). JSON, or `multipart/form-data` with `images` (up to 4, 5 MB each, JPG/PNG/WebP), `video` (1, 25 MB, MP4/WebM/MOV) and `keepMedia` (JSON list of attached paths to keep). Needs a delivered order; waits for seller approval |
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
| GET | `/account/orders/:orderId/invoice` | Invoice data for a confirmed, processing, shipped or delivered order (the PDF is drawn in the browser) |
| GET | `/service-requests/:requestId/invoice` | Bill data for an approved, printing or completed custom print request, with the slicer picture |
| POST | `/account/orders/:orderId/cancel` | Cancel a pending or confirmed order (`reason?`). Paid orders come back with `refund_due`; the customer and the store are emailed and the seller refunds from the order page |

### Custom print requests: `/service-requests` (customer only)

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/service-requests` | Your requests with status and quoted price |
| POST | `/service-requests` | `multipart/form-data`: `title`, `description`, optional `file` (STL, OBJ, 3MF, STEP, ZIP, PDF or image, up to 20 MB) and print details. Appears in the seller's Custom Studio |

Bulk order enquiries use the same endpoint with `service=bulk-order`, `quantity` 20–100000, and optional `productId`, `productName`, `companyName`, `gstin`, `phone`, `deliveryCity`.

### Checkout: `/checkout` (customer only)

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/checkout/quote` | Prices the cart: stock, coupon, delivery charge, allowed payment methods |
| POST | `/checkout/orders` | Places the order (`addressId`, `paymentMethod`: `cod` \| `online`, `couponCode?`, `notes?`) |
| POST | `/checkout/orders/:orderId/payment/verify` | Checks the Razorpay signature and confirms payment |
| POST | `/checkout/orders/:orderId/payment/cancel` | Cancels an unpaid online order and releases stock |

**Razorpay webhook:** `POST /payments/razorpay/webhook` (no login; checked with `RAZORPAY_WEBHOOK_SECRET`). Marks an order paid even if the customer closes the browser before the checkout page confirms the payment. In the Razorpay dashboard, go to **Settings > Webhooks**, add `https://<backend>/api/v1/payments/razorpay/webhook`, use the same secret as `RAZORPAY_WEBHOOK_SECRET`, and tick the events `payment.captured` and `order.paid`.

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
| Offer banners | `GET/POST /banners`, `PATCH/DELETE /banners/:bannerId` (`multipart/form-data` with `image`: JPG, PNG or WebP up to 5 MB). Public list: `GET /promotions/banners` |
| Orders, payments | `GET /orders`, `GET /orders/:orderId`, `GET /orders/:orderId/invoice` (invoice and shipping-label data), `PATCH /orders/:orderId/status`, `PATCH /orders/:orderId/shipment`, `POST /orders/:orderId/refund` (Razorpay; `amountPaise?`, `reason?`), `GET /payments`. Shipments take `courierProvider`: `self` (own delivery, default, no tracking number) or `other` (`courierName?`, `trackingNumber` required); `shadowfax` is refused as coming soon |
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
| `/quote` | Request a quote (custom print request; sending needs a customer login) | Public |
| `/customize` | 3D model upload and instant price estimate | Public |
| `/gallery` | Photos of printed work, from the shop's product images | Public |
| `/bulk-order` | Bulk order enquiry (`?product=<id>` prefills a product) | Public (sending needs a customer login) |
| `/privacy-policy` | Privacy policy | Public |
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
- **Recently checked sign-ins:** a customer's page views (GET) may use a Supabase check up to 2 minutes old (`utils/sessionCache.js`). Changes, payments and all seller or admin requests are checked every time, and signing out or changing the password takes effect at once. With several copies of the API, page views on the other copies follow within 2 minutes.
- **HTTP hardening:** Helmet security headers, CORS limited to `FRONTEND_URL`, 1 MB body limit, upload type checked by file signature (magic bytes) on the server, rate limiting (`API_RATE_LIMIT_MAX`, default 600 requests per 15 minutes per IP on `/api/v1`, stricter limits on login, registration, verification and Google sign-in), and request validation with express-validator.
- **Uploads:** memory storage, file type and extension allow-lists, size and count limits.
- **Errors:** a central error handler. In production, unexpected errors are hidden; messages written for users are kept. Server errors are always logged.

Found a security issue? Please report it privately to the maintainers instead of opening a public issue.

---

## Testing

```bash
cd backend
npm test
```

There are currently **545 backend tests** covering authentication (registration, email verification, Google sign-in, password reset by Resend, validators, middleware), email delivery and templates, order emails, checkout, refunds, order cancellation, custom print requests, bulk order rules, review photos and videos, own delivery, the public cache, seller services, account and cart validators. Supabase, Resend and Razorpay are mocked, so no network access is needed.

```bash
cd frontend
npm test        # Vitest unit tests (formatting helpers, API errors, upload limits)
npm run build
```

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
| Seller custom studio and review moderation | ✅ | ✅ |
| Order emails (placed, confirmed, shipped, delivered, cancelled, refunded) | ✅ | n/a |
| Customer custom print requests with 3D file upload | ✅ | ✅ (Quote page, customizer, My Requests) |
| Product reviews with photos and videos, order cancellation, seller refunds | ✅ (migration 035) | ✅ (product page and My Orders) |
| Bulk order enquiries (20 pieces minimum) | ✅ | ✅ (navbar, shop page, product page) |
| Light and dark theme, new logo, 3D printer hero | n/a | ✅ |
| Home page offer and coupon banners managed by the seller | ✅ (migration 036) | ✅ (Seller > Coupons) |
| Bill / tax invoice PDF with pictures, for orders and custom prints (customer and seller), shipping label PDF (seller) | ✅ | ✅ |
| Delivery | ✅ own delivery or another courier | ✅ (Shadowfax pickup: coming soon) |
| Privacy policy | n/a | ✅ |
| Order returns | ⏳ | ⏳ |
| Gallery, Quote, Customization pages | n/a | ✅ |
| Materials page from the database | ✅ API | ✅ (written cards as fallback) |
| Services page from the database | ✅ API | 🟡 fixed page text |

✅ done · 🟡 partial · ⏳ not started

---

## Known issues

From the test review; details and fixes are in the PDF report.

| Priority | Issue |
|---|---|
| High | Apply migration `036_promo_banners.sql`. Until then the home page offers slider stays hidden and Seller > Coupons cannot save banners. |
| Medium | Fill in Seller > Settings > Business (address, pincode, GSTIN, GST rate, HSN code): invoices and shipping labels print these details. |
| High | The Supabase project is in Sydney; each query takes 0.4–1.5 s from India. Move to Mumbai (`ap-south-1`) before launch. Public product and category lists are cached for 30 s to soften this. |
| High | Add `http://localhost:5173/**` (and the live URL) to Supabase Redirect URLs for Google sign-in. Password-reset emails now go through Resend and link straight to the site. |
| Medium | Razorpay keys, Turnstile CAPTCHA and leaked-password protection not configured. |
| Medium | Verify a domain in Resend; until then emails only reach the Resend account owner (printed in the terminal in development). |

---

## Roadmap

1. **Before launch:** the high-priority known issues, Razorpay keys, verified Resend domain, Google consent screen published.
2. **Customer features:** order returns, accepting a quotation online.
3. **Notifications:** replies to contact messages.
4. **Payments:** refund status updates from Razorpay (`refund.processed` webhook).
5. **Content:** load Services from the database; privacy policy.
6. **Quality:** more frontend tests (components), ESLint in the repo, CI.

---

## Contributing

1. Create a feature branch from `main`.
2. Follow the existing module layout (`routes → validators → controller → service`) and add any new database change as a **new numbered migration**. Never edit a migration that has already been applied.
3. Run `npm test` in `backend/` and `npm run build` in `frontend/` before opening a pull request.
4. Never commit `.env` files or secrets.

---

© JP Smart Tech Labs. All rights reserved.
