# JanShop × Luntiang H.A.P.A.G. — MERN Storefront

One **MongoDB Atlas + Express + React + Node** app built by merging two projects:

| Source | Role in the merged app |
| --- | --- |
| **Project A** – `luntiang-hapag-laravel` (Laravel 12, Tailwind CSS v4, Vite) | **Design system, layout, features and cart logic** (header, footer, product cards, hero, coupons, selected-item cart, delivery fee/promo rules, session auth, checkout) |
| **Project B** – `janshop` (raw PHP/MySQL, Bootstrap 5) | **Product data only**: 30 products (Monitor, GPU, CPU, RAM, Mouse) + product images. The hero, category grids (CPU/GPU…) and "Add to Cart" toast were rebuilt in Tailwind. |

> **No Bootstrap.** There's no Bootstrap CSS/JS, CDN link, class name, icon font or npm package anywhere in this repo. Every Project B component (navbar, cards, buttons, grids, footer, toast) was rebuilt with Tailwind CSS v4 utilities using Project A's design tokens.

---

## 1. Folder structure

```
mern-app/
├── package.json               ← root helper scripts (install:all, seed, dev, build, start, test)
├── janshop_products.json      ← all Project B products extracted from janshop.sql (deliverable)
├── README.md
├── CART_MIGRATION_NOTES.md    ← how Project A's cart was translated to Express
│
├── server/                    ← Express + Mongoose API (MongoDB Atlas only)
│   ├── .env / .env.example    ← MONGODB_URI, PORT, SESSION_SECRET, cart settings
│   ├── server.js              ← connects to Atlas, Mongo-backed sessions, starts API
│   ├── app.js                 ← Express app (express-session, routes, serves client/dist in prod)
│   ├── seed.js                ← loads janshop products + demo coupons into Atlas
│   ├── config/                ← db.js (Atlas connection), settings.js (delivery fee rules)
│   ├── models/                ← Product, CartItem, User, CustomerAddress, Promotion, ClaimedCoupon, Order
│   ├── services/
│   │   ├── cartService.js     ← 1:1 port of CartController.php + CartHelper.php
│   │   └── mongoRepo.js       ← Mongoose queries used by the cart (Eloquent equivalents)
│   ├── controllers/           ← product, cart, auth, checkout, coupon, order, home, session
│   ├── middleware/            ← customerAuth (Laravel 'customer.auth'), error handler
│   ├── routes/api.js          ← all /api routes
│   ├── data/janshop_products.json
│   └── test/                  ← node:test unit tests for the cart logic (no DB needed)
│
└── client/                    ← React 19 + Vite 6 + Tailwind CSS v4 (@tailwindcss/vite)
    ├── vite.config.js         ← proxies /api → Express (same-origin session cookie)
    ├── public/images/products ← Project B product, hero, brand & payment images
    └── src/
        ├── index.css          ← @import 'tailwindcss' + @theme tokens from Project A
        ├── config/site.js     ← store name, contact info, category metadata
        ├── context/           ← SessionContext (user + cart badge), ToastContext, ConfirmContext
        ├── components/        ← Layout, Header, Footer, HeroBanner, ProductCard, AddToCartButton,
        │                        CategoryGrid, PromoBanner, CouponSection, HowItWorks, Icons…
        └── pages/             ← Home, Products, Category (CPU/GPU/…), ProductDetail, Cart,
                                 Checkout, Login, Register, Orders, About/FAQ/Contact/Privacy/Terms
```

---

## 2. Prerequisites

* **Node.js 18.18+** (20 LTS recommended) and npm
* Works on Windows with **Smart App Control** enabled: the front-end toolchain uses WebAssembly builds instead of native binaries (see Troubleshooting).
* A free **MongoDB Atlas** account. **You don't need to install a local MongoDB server**, and the app won't accept a non-Atlas URI.

---

## 3. MongoDB Atlas setup (step by step)

### 3.1 Create a free cluster
1. Go to <https://www.mongodb.com/cloud/atlas/register> and sign up (or log in).
2. Create an **Organization** and a **Project** if prompted (e.g. project `JanShop`).
3. Click **Create** (or **Build a Database**), then choose the **Free (M0)** tier.
4. Pick a provider and the region closest to you (e.g. *AWS / Singapore ap-southeast-1*).
5. Name the cluster (e.g. `JanShop`) and click **Create Deployment**.

### 3.2 Create a database user
1. In the dialog that appears (or **Security → Database Access → Add New Database User**):
   * Authentication method: **Password**
   * Username: e.g. `janshop_app`
   * Password: click **Autogenerate Secure Password** and **copy it somewhere safe**
   * Built-in role: **Read and write to any database**
2. Click **Create Database User**.

> If the password has special characters (`@ : / ? # [ ] %`), URL-encode them in the connection string (e.g. `@` → `%40`).

### 3.3 Whitelist your IP address
1. Go to **Security → Network Access → Add IP Address**.
2. Click **Add Current IP Address** (Atlas detects it) and then **Confirm**.
3. For a quick test from anywhere you *may* add `0.0.0.0/0` ("Allow access from anywhere"). This isn't recommended for production. If your home IP changes, come back and add the new one.

### 3.4 Get the connection string
1. Go to **Database → Clusters → Connect** on your cluster.
2. Choose **Drivers**, then *Driver: Node.js*, version *6.x or later*.
3. Copy the string. It looks like:
   ```
   mongodb+srv://janshop_app:<db_password>@janshop.ab12cd.mongodb.net/?retryWrites=true&w=majority&appName=JanShop
   ```
4. Replace `<db_password>` with your password and **add the database name** `janshop` after `.net/`:
   ```
   mongodb+srv://janshop_app:YOUR_PASSWORD@janshop.ab12cd.mongodb.net/janshop?retryWrites=true&w=majority&appName=JanShop
   ```

### 3.5 Create `server/.env`
A template already exists at `server/.env` (copied from `server/.env.example`). Edit it:

```dotenv
# MongoDB Atlas
MONGODB_URI=mongodb+srv://janshop_app:YOUR_PASSWORD@janshop.ab12cd.mongodb.net/janshop?retryWrites=true&w=majority&appName=JanShop

# Express
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173

# Session (Project A's cart lives in the session, like Laravel's session cart)
SESSION_SECRET=paste-a-long-random-string-here
SESSION_NAME=luntiang_session
SESSION_LIFETIME=120          # minutes (Laravel default)
COOKIE_SECURE=false           # true only behind HTTPS

# Cart / checkout rules ported from Project A's CartController
DELIVERY_FEE=50
FREE_DELIVERY_KEYWORD=Nostalji
```

Generate a strong `SESSION_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

| Variable | Why it exists |
| --- | --- |
| `MONGODB_URI` | Atlas connection (products, users, cart_items, coupons, orders **and sessions**) |
| `PORT` | Express port (the Vite dev proxy expects `5000`) |
| `SESSION_SECRET` | Signs the session cookie (equivalent of Laravel `APP_KEY`) |
| `SESSION_NAME` / `SESSION_LIFETIME` / `COOKIE_SECURE` | Same role as Laravel `config/session.php` |
| `DELIVERY_FEE` / `FREE_DELIVERY_KEYWORD` | Project A's ₱50 fee and the "Nostalji" free-delivery zone |
| `CLIENT_ORIGIN` | Only needed if you serve the React app from a different origin without the proxy |
| `ORDER_PREFIX` *(optional)* | Order number prefix (default `JS`, e.g. `JS-0427`) |

---

## 4. Install, seed, run

```bash
cd mern-app

# 1) install root + server + client dependencies
npm run install:all

# 2) seed Project B products into Atlas (wipes & re-inserts the products collection)
npm run seed
#   → ✅ MongoDB Atlas connected → … / db "janshop"
#   → 🌱 Seeded 30 products into Atlas: { Monitor: 6, GPU: 6, CPU: 6, RAM: 6, Mouse: 6 }
#   → 🎟  Upserted 3 claimable coupons: GEAR10, SAVE500, FREESHIP

# 3) start API (http://localhost:5000) + React (http://localhost:5173) together
npm run dev
```

Open **http://localhost:5173**.

Running them separately also works:
```bash
cd server && npm run dev      # Express API on :5000 (node --watch)
cd client && npm run dev      # Vite on :5173, proxies /api → :5000
```

Remove the seeded data: `npm run seed:destroy --prefix server`.

### Production build (single server)
```bash
npm run build      # builds client/dist
npm start          # Express serves the API *and* client/dist on PORT
```
Set `NODE_ENV=production` and `COOKIE_SECURE=true` when you deploy behind HTTPS.

### Tests
```bash
npm test           # 14 unit tests that pin the cart behaviour to Project A's controller (no DB required)
```

---

## 5. API reference

### Products (Project B data)
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/products` | All active products. Optional query: `search`, `category`, `filter=available\|best_seller`, `sort=featured\|price_asc\|price_desc\|newest\|name`, `limit` |
| GET | `/api/products/:id` | Numeric Project B id (e.g. `19`) **or** slug (`nvidia-geforce-rtx-5090`). Includes `related` |
| GET | `/api/products/category/:cat` | Case-insensitive: `cpu`, `GPU`, `monitor`, `ram`, `mouse` |
| GET | `/api/categories` | Categories with product counts |

### Cart (Project A, session-based, public)
| Method | Path | Laravel origin |
| --- | --- | --- |
| GET | `/api/cart` | `GET /cart` → `CartController@index` (items, selected subtotal, delivery fee, discount, total, claimed coupons) |
| POST | `/api/cart-ajax` | `POST /cart-ajax` → `action: add \| update \| remove \| clear \| select_promo \| remove_promo` |
| POST | `/api/cart/add` | `POST /cart/add` (`redirect: 'checkout'` = Buy Now, `'cart'`) |
| GET | `/api/cart/clear` | `GET /cart/clear` |
| GET | `/api/cart/count` | Navbar badge (unique product count) |
| GET/POST | `/api/cart-actions.php`, POST `/api/cart-actions-ajax.php` | Legacy aliases kept from Project A |

### Auth / checkout (session, `customer.auth` equivalent)
| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/auth/register` | Same validation and messages as Project A |
| POST | `/api/auth/login` | `{ login: email or 11-digit mobile, password, redirect?: 'cart' }`, merges the guest cart |
| GET/POST | `/api/auth/logout` | Destroys the session |
| GET | `/api/session` | `{ isLoggedIn, user, cartCount, recentSearches }` |
| GET | `/api/checkout?sel[]=19&sel[]=25` | 🔒 Selected items summary (stores `selected_cart`) |
| POST | `/api/checkout` | 🔒 Places the order (transaction), decrements stock, uses the coupon, keeps unselected items in the cart |
| GET | `/api/orders`, `/api/orders/:orderNumber` | 🔒 Customer orders |
| POST | `/api/coupons/claim` | 🔒 `{ promotion_id }` |
| GET | `/api/home` | Featured products (≤12) + claimable coupons (≤3) |

---

## 6. Front-end routes

`/` · `/products` · `/category/:cat` (`cpu`, `gpu`, `monitor`, `ram`, `mouse`; the old `/cpu.php` URLs redirect here) · `/product/:slug` · `/cart` · `/checkout` · `/login` · `/register` · `/orders` · `/orders/:orderNumber` · `/about` · `/faq` · `/contact` · `/privacy` · `/terms`

---

## 7. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `MONGODB_URI is missing or still contains placeholders` | Edit `server/.env` (section 3.5). |
| `MongooseServerSelectionError` / timeout | Your IP isn't whitelisted (3.3), or you're on a network that blocks port 27017. |
| `bad auth : authentication failed` | Wrong DB user or password, or special characters not URL-encoded. |
| Cart empties on every request | The browser isn't sending the session cookie: use the Vite proxy (`/api`) rather than calling `http://localhost:5000` directly from the browser. |
| Windows: `An Application Control policy has blocked this file … rollup.win32-x64-msvc.node` (`ERR_DLOPEN_FAILED`) | Windows **Smart App Control** (or a school/work security policy) blocks unsigned native `.node` binaries. The client now uses **WebAssembly builds** of Rollup, esbuild and LightningCSS (`overrides` in `client/package.json`), and Tailwind falls back to `@tailwindcss/oxide-wasm32-wasi`, so no native binary is needed. If you installed before this fix, delete `client/node_modules` **and** `client/package-lock.json`, then run `npm install --prefix client` again. The line `ExperimentalWarning: WASI is an experimental feature` is harmless. |
| Windows: `error:1C8000BA:Provider routines::entropy source strength too weak` (`ERR_OSSL_ENTROPY_SOURCE_STRENGTH_TOO_WEAK`) at `esbuild\wasm_exec.js`, then `failed to load config` | On some Windows setups a freshly started Node process can't seed OpenSSL's random generator, and esbuild's WebAssembly build needs random bytes immediately. `client/scripts/vite.cjs` (used by `npm run dev/build/preview`) preloads `client/scripts/random-fallback.cjs` into Vite and esbuild. If `crypto.getRandomValues()` throws this error, it fills **bundler hash seeds** with `Math.random()`. The Express server never loads it, so sessions and passwords keep using secure randomness. Always start the client with `npm run dev`, not `npx vite`. Using Node **24 LTS** instead of Node 26 is another way around it. |
| Subtotal shows ₱0.00 in the cart | This is expected (Project A behaviour): tick items or **Select All**; only selected items are totalled and checked out. |
