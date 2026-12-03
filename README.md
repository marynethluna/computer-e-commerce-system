# HEXORA TECH — MERN Storefront

> **Power Your Setup. Elevate Your Game.** A premium computer-hardware and peripherals store (processors, graphics cards, memory, monitors, mice) with a light and dark theme.

One **MongoDB Atlas + Express + React + Node** app built by merging two projects:

| Source | Role in the merged app |
| --- | --- |
| **Project A** – `luntiang-hapag-laravel` (Laravel 12, Tailwind CSS v4, Vite) | **Design system, layout, features and cart logic** (header, footer, product cards, hero, coupons, selected-item cart, delivery fee/promo rules, session auth, checkout) |
| **Project B** – `janshop` (raw PHP/MySQL, Bootstrap 5) | **Product data only**: 30 products (Monitor, GPU, CPU, RAM, Mouse) + product images. HEXORA TECH later added 16 real keyboards & headsets (Redragon, Logitech, HyperX, Razer…) in `server/data/catalog_additions.json`. The hero, category grids (CPU/GPU…) and "Add to Cart" toast were rebuilt in Tailwind. |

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
│   ├── seed.js                ← loads janshop products + catalog additions + demo coupons into Atlas
│   ├── scripts/embedProducts.js  ← AI assistant: Gemini embeddings for products (npm run embed)
│   ├── config/                ← db.js (Atlas connection), settings.js (delivery fee rules)
│   ├── models/                ← Product, CartItem, User, CustomerAddress, Promotion, ClaimedCoupon, Order, Review
│   ├── services/
│   │   ├── cartService.js     ← 1:1 port of CartController.php + CartHelper.php
│   │   ├── mongoRepo.js       ← Mongoose queries used by the cart (Eloquent equivalents)
│   │   └── reviewService.js   ← review eligibility / validation / rating summary (port of JanShop's rules)
│   ├── controllers/           ← product, cart, auth, checkout, coupon, order, review, home, session
│   ├── middleware/            ← customerAuth (Laravel 'customer.auth'), error handler
│   ├── routes/api.js          ← all /api routes
│   ├── services/shoppingAssistant.js, vectorSearch.js, productEmbeddings.js ← AI Shopping Assistant (RAG)
│   ├── data/janshop_products.json   ← the 30 original Project B products (unchanged)
│   ├── data/catalog_additions.json  ← 8 keyboards + 8 headsets (ids 43–58) with explicit brands
│   ├── data/product_specs.json      ← manufacturer spec sheets for all 46 products (shown on the product page)
│   └── test/                  ← node:test unit tests for the cart + review logic (no DB needed)
│
└── client/                    ← React 19 + Vite 6 + Tailwind CSS v4 (@tailwindcss/vite)
    ├── vite.config.js         ← proxies /api (REST + /api/live WebSocket) → Express
    ├── index.html             ← meta, favicons, no-flash theme script (runs before React)
    ├── public/brand           ← HEXORA logo + mark (light/dark), favicons, app icons
    ├── public/images/products ← product, hero (light + dark) & payment images
    └── src/
        ├── index.css          ← HEXORA design system: CSS variables for both themes → Tailwind tokens
        ├── assets/fonts       ← self-hosted Inter, Space Grotesk, Montserrat 800 (+ OFL licences)
        ├── config/site.js     ← store name, tagline, contact info, category metadata
        ├── lib/format.js      ← money/peso formatting, image fallback, brand + stock helpers
        ├── context/           ← ThemeContext (light/dark), SessionContext (user + cart badge),
        │                        ToastContext, ConfirmContext
        ├── components/ChatWidget.jsx ← "Chat with us" (home page only) → HEXORA AI assistant (POST /api/chat/ask)
        ├── components/        ← Layout, Header, ThemeToggle, Logo, Footer, HomeHero, ProductCard,
        │                        Rating (stars), ProductReviews, AddToCartButton, CategoryGrid, PromoBanner, CouponSection,
        │                        HowItWorks, PageHeader (breadcrumb/section/empty/error), Icons…
        └── pages/             ← Home, Products, Category (CPU/GPU/…), ProductDetail, Cart,
                                 Checkout, Login, Register, Orders, About/FAQ/Contact/Privacy/Terms
```

---

## Design system & theming (HEXORA TECH)

All colours live in **one place**: `client/src/index.css`. Each theme defines the same set of `--hx-*` CSS variables (`:root` = light, `.dark` = dark), and `@theme inline` maps them to Tailwind colour names, so components use semantic classes (`bg-canvas`, `bg-surface`, `text-fg`, `text-muted`, `border-line`, `bg-primary`, `text-primary-ink`…). There is exactly **one** version of every component; nothing is duplicated per theme.

| Token | Light | Dark |
| --- | --- | --- |
| Page background (`canvas`) | `#FFFFFF` | `#101820` Midnight Black |
| Secondary background (`subtle`) | `#F4F6F8` | `#17232E` |
| Cards (`surface` / `raised`) | `#FFFFFF` | `#1D2B38` / `#263442` Slate |
| Text (`fg`) / secondary (`muted`) | `#17212B` / `#65717D` | `#FFFFFF` / `#B8C5D1` |
| Accent (`primary`) | `#0B79B8` (4.75 : 1 on white, AA) | `#60C5FF` Electric Blue |
| Borders (`line`) | `#E2E7EC` | `#2C3B4A` |

* **Fonts** (self-hosted, no CDN): Montserrat ExtraBold for the logo, Space Grotesk for headings, Inter for body text, Inter Medium for buttons and product info.
* **Shared classes**: `btn`, `btn-primary`, `btn-secondary`, `card`, `field`, `eyebrow`, `container-page`, `product-card`, `media-thumb`.
* **Theme toggle** (sun/moon in the header): updates the whole site at once, is saved in `localStorage` (`hexora-theme`) and kept on navigation, refresh and across open tabs, and follows the OS setting until the visitor picks one. A tiny inline script in `index.html` applies the theme before the first paint, so the wrong theme never flashes.
* **Hero**: light mode uses `hero-light.jpg` (white desk), dark mode uses `hero-gaming.jpg` (midnight desk).
* To change a colour, edit the variable in `index.css` once; every component follows.

---

## 2. Prerequisites

* **Node.js 22+** (22 or 24 LTS recommended) and npm. The AI assistant's Gemini SDK (`@google/genai`) needs Node 22 or newer.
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
FREE_DELIVERY_KEYWORD=Paragon Village

# Order lifecycle (all optional – these are the defaults)
PAYMENT_DEADLINE_HOURS=24
AUTO_COMPLETE_DAYS=3
RETURN_WINDOW_DAYS=7
LOW_STOCK_ALERT=5
STORE_ACCOUNT_NAME=HEXORA TECH
STORE_GCASH=09123654789
STORE_MAYA=09123654789
STORE_BANK_NAME=BDO Unibank
STORE_BANK_ACCOUNT=0012 3456 7890
PAYMENT_RETRY_HOURS=12
```

Generate a strong `SESSION_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

| Variable | Why it exists |
| --- | --- |
| `MONGODB_URI` | Atlas connection (products, users, cart_items, coupons, orders **and sessions**) |
| `PORT` | Express port (the Vite dev proxy expects `5000`) |
| `SESSION_SECRET` | Signs the session ids (per-tab `X-Session-Id` header and the classic cookie; equivalent of Laravel `APP_KEY`) |
| `SESSION_NAME` / `SESSION_LIFETIME` / `COOKIE_SECURE` | Same role as Laravel `config/session.php` |
| `DELIVERY_FEE` / `FREE_DELIVERY_KEYWORD` | Project A's ₱50 fee and the free-delivery zone (default "Paragon Village", the store's subdivision) |
| `CLIENT_ORIGIN` | Only needed if you serve the React app from a different origin without the proxy |
| `ORDER_PREFIX` *(optional)* | Order number prefix (default `JS`, e.g. `JS-0427`) |
| `PAYMENT_DEADLINE_HOURS` | How long an unpaid GCash / Maya / bank-transfer order waits under **To Pay** before it is cancelled automatically (default 24) |
| `AUTO_COMPLETE_DAYS` | Days after **Delivered** before the server confirms receipt for a customer who did not press **Order received** (default 3). Done by the background job, not a browser timer |
| `RETURN_WINDOW_DAYS` | Return / refund period, counted from the **receipt confirmation** (not from delivery). Default 7 |
| `LOW_STOCK_ALERT` | Admin gets a *Low stock* notification when an order leaves a product at or below this level (default 5) |
| `STORE_ACCOUNT_NAME`, `STORE_GCASH`, `STORE_MAYA`, `STORE_BANK_NAME`, `STORE_BANK_ACCOUNT` | Account details shown in the customer's **Pay now** dialog |
| `PAYMENT_RETRY_HOURS` | After the seller rejects a payment reference, the customer gets this many hours to resubmit (default 12) |
| `PAYMENT_SIMULATION` *(optional, testing only)* | Default `false`. The Pay now dialog has no simulator any more – customers pay and press **Submit payment**. `true` only lets automated API tests send `{ simulate: true }` to `/api/orders/:n/pay` |
| `MESSAGE_WEBHOOK_URL` *(optional)* | Where **back-in-stock alerts and password-reset codes** (email / SMS) are delivered. While it is unset and `NODE_ENV` is not `production`, *Forgot password* runs in **demo mode** and shows the 6-digit code on screen. Each message is POSTed as JSON `{ id, channel: "email"\|"sms", to, subject, body, link, kind }` – point it at your email/SMS provider or a small relay (Zapier/Make, Semaphore, SendGrid, Twilio…). When unset, messages are only kept in the `outbound_messages` collection with status **logged** and visible to the admin |
| `MESSAGE_WEBHOOK_TOKEN` *(optional)* | Sent as `Authorization: Bearer …` to the webhook |
| `PUBLIC_URL` *(optional)* | Public address of the store (e.g. `https://hexoratech.ph`) so alert messages contain a full product link |

> **Transactions:** every order status and inventory change runs in a MongoDB transaction. Atlas clusters (including the free M0) support this out of the box. A self-hosted MongoDB must run as a replica set.

---

## 4. Install, seed, run

```bash
cd mern-app

# 1) install root + server + client dependencies
npm run install:all

# 2) seed Project B products into Atlas (wipes & re-inserts the products collection)
npm run seed
#   → ✅ MongoDB Atlas connected → … / db "janshop"
#   → 🌱 Seeded 46 products into Atlas: { Monitor: 6, GPU: 6, CPU: 6, RAM: 6, Mouse: 6, Keyboard: 8, Headset: 8 }
#   (re-run any time; reviews are never deleted, and ratings are recalculated from them)
#   → 🎟  Upserted 3 claimable coupons: GEAR10, SAVE500, FREESHIP
#   → 📋 Specification sheets loaded for 46 products.
#   → 📦 46 opening-stock ledger rows.
#   → 🔐 Admin created → admin@hexoratech.ph / Hexora@2026  (log in at /admin/login and change it)
#   → ❓ 28 FAQs available (28 added) – run "npm run seed:faqs" to reset them to data/faqs.json
#   (optional: set ADMIN_EMAIL / ADMIN_PASSWORD in server/.env before the first seed to choose your own)

# 3) start API (http://localhost:5000) + React (http://localhost:5173) together
npm run dev
```

Open **http://localhost:5173** for the store and **http://localhost:5173/admin/login** for the admin panel.

**Admin login (created by `npm run seed`):** `admin@hexoratech.ph` / `Hexora@2026`. Change the password under *Admin → My profile* after your first login.

**Password policy (customers and admin).** The only rule is **at least 8 characters**. Uppercase, lowercase, numbers and special characters are **not** required. Any 8+ character password is accepted, including spaces and emoji (length counts characters, not bytes).
- **Same rule everywhere:** customer registration, *My Account → Profile → Change password*, *Forgot password* (step 3) and *Admin → My profile*. The server rejects shorter passwords with `422 "Password must be at least 8 characters."` The server rule is in `server/services/passwordRules.js`, and `client/src/lib/validators.js` is an exact copy of it, so the form and the API always agree.
- **Live strength meter** (`PasswordStrength` in `client/src/components/form/Fields.jsx`): a 3-bar meter that updates as you type. It shows **Weak** (red, 1 bar), **Medium** (amber, 2 bars) or **Strong** (green, 3 bars), plus the required *At least 8 characters* line and optional tip chips (uppercase, lowercase, number, symbol or space, 12+ characters). The tips are suggestions only, never requirements.
- **How strength is scored:** 1 point for each kind of character used (lowercase, uppercase, number, symbol/space), +1 at 12+ characters, +1 at 16+. **Strong** = 5+ points, or all 4 kinds at 10+ characters. **Medium** = 3–4 points. Everything else is **Weak**. Common passwords (`password`, `12345678`, `Password1`…), a single repeated character and simple sequences (`abcdefgh`, `87654321`) are always **Weak**. They are still allowed, but the meter warns about them. Examples: `hexora26` Weak · `Hexora26` Medium · `Hexora@2026` Strong · `mechanical keyboard 2026` Strong.
- **Existing accounts keep working:** passwords are still bcrypt-hashed and nothing is re-hashed or reset. Older passwords created under the previous 5-rule policy log in as before.

**Independent logins per browser tab.** Every tab has its **own** login session. You can be the admin in one tab, Juan in a second tab and another customer in a third tab, all in the same browser at the same time. Logging in, logging out or switching account in one tab never changes another tab.
- **How:** instead of one shared session cookie, the React app keeps the tab's session id in `sessionStorage`, which is separate for each tab and survives a reload of that tab (`client/src/lib/tabSession.js`). It sends the id on every API call as `X-Session-Id` together with `X-Tab-Session: 1`. On the server, `middleware/tabSession.js` hands that id to express-session and returns new, rotated or ended sessions in the `X-Session-Id` response header, so the browser never stores a shared session cookie. Each tab is simply its own document in the `sessions` collection. Signing, the 120-minute rolling lifetime, regenerate-on-login and destroy-on-logout are unchanged.
- **One account per tab:** signing in as the admin in a tab ends a customer login in **that** tab only, and vice versa.
- **New tab = signed out.** Log in there with any account. **Duplicate tab** (which copies `sessionStorage`) is detected through `BroadcastChannel`, and the copy gets its **own** session (`POST /api/session/fork`). It starts as the same account, and after that the two tabs are independent.
- **Closing a tab** ends its login. The session stays in the store until it expires.
- **The same customer in two tabs shares one cart:** a signed-in customer's cart is re-read from `cart_items` on every cart/checkout/session call.
- **Scripts, Postman and curl** (requests without `X-Tab-Session`) keep using the classic cookie, so nothing changes for them.
- **The admin/customer tab guard still applies:** a tab used as a customer can't open `/admin/...` (403 Access denied), and a tab used as the admin can't use customer-only pages. It is enforced on the server through `X-Tab-Role` and `client/src/lib/tabRole.js`.

**Real-time sync between tabs, browsers and users.** Logins are per tab, but **data is shared and live**: when a customer places an order, it appears in every open admin tab (Orders list and counters, Dashboard, Analytics, notification bell) within about half a second, with no refresh. In the other direction, when the store prepares, ships or refunds an order, the customer's *My Purchases* and order page update by themselves.
- **Server:** a global Mongoose plugin (`server/services/liveEvents.js`, imported first in `server.js`) turns every write into a small change event (`orders`, `products`, `refunds`, `live_chat_messages`, …). Writes inside a transaction are announced after it ends. `server/services/liveSocket.js` pushes the event names over a WebSocket at `/api/live` (the `ws` package).
- **Who gets an event:**
  - Admin tabs get everything.
  - Customer tabs get public catalog changes (stock, prices, promos, reviews, FAQs) plus changes to **their own** orders, returns, refunds, cart, coupons, notifications and chat.
  - Guest tabs get catalog changes.
  - The tab that made the change is skipped (`X-Tab-Id`), because it already updated itself.
- **Events carry no data.** A tab that receives one re-loads what it shows through the normal REST API with its own session, so permissions are always enforced by the API.
- **Client:** `client/src/lib/live.js` keeps one socket per tab, re-authenticates it on login/logout, and reconnects with back-off. After a reconnect every page re-syncs once.
  - Pages subscribe with `useLoad(fn, deps, { live: ['orders', …] })` or `useLive(topics, reload)`. These re-loads are quiet: no spinner, and if one fails the current data stays on screen.
  - Hidden tabs wait and re-load when you switch back to them.
  - The live chat and the bells still poll slowly as a fallback.
- **Why WebSockets:** browsers allow only ~6 HTTP/1.1 connections per host, so several tabs each holding a Server-Sent-Events stream would block normal requests. The Vite proxy forwards the socket (`ws: true` in `client/vite.config.js`).
- **More than one API instance:** events are in-memory in one API process. With several instances, feed `publish()` from MongoDB change streams or Redis pub/sub.

Running them separately also works:
```bash
cd server && npm run dev      # Express API on :5000 (node --watch)
cd client && npm run dev      # Vite on :5173, proxies /api → :5000
```

Remove the seeded data: `npm run seed:destroy --prefix server`.

**FAQs:** the questions live in `server/data/faqs.json` and are loaded by `server/seeders/faqSeeder.js`.
- `npm run seed` adds any FAQ that isn't in the database yet and never overwrites ones you edited in *Admin → FAQs*.
- `npm run seed:faqs` **replaces** all FAQs with the list in `faqs.json`. Use it after editing the file, or if the FAQ page is empty.

### Production build (single server)
```bash
npm run build      # builds client/dist
npm start          # Express serves the API *and* client/dist on PORT
```
Set `NODE_ENV=production` and `COOKIE_SECURE=true` when you deploy behind HTTPS.

### Tests
```bash
npm test           # 80 unit tests: cart rules, review eligibility, password length + strength rules, order + return lifecycle,
                   # promo limits, refund state machine, refundable amounts, the out-of-stock / discontinued
                   # catalogue rules and the AI assistant (input limits, relevance threshold, embedding text/hash,
                   # error mapping, rate limiter, Gemini SDK against an offline mock) – no DB or API key required
```

---

## Order lifecycle (marketplace flow)

The customer (**My Purchases**) and the seller (**Admin → Orders**) see the same order record. Each side only gets the actions that are valid for the order's current state, and the server checks every transition again (`server/services/orderLifecycle.js`). An invalid or repeated action returns **409**, and invalid input returns **422**.

```
Pending confirmation → Preparing → Ready to ship → Shipped → In transit → Out for delivery → Delivered → Completed
          ↘ Cancelled (customer while pending · seller before shipment · system when unpaid)
```

**Payment is tracked separately** (`payment_status`): `unpaid → verifying → paid` for GCash, Maya and bank transfer; `cod_pending → paid` (collected on delivery) for COD; `refund_pending → refunded` after a paid order is cancelled.

| Customer tab | Orders shown | Actions |
|---|---|---|
| To Pay | Online-payment orders not yet verified | **Pay now** (store account, deadline countdown, reference no.), **Cancel**. The same Pay now step opens on the checkout page right after *Place order & pay*; *Pay later* leaves the order here |
| To Ship | Paid or COD orders the seller is confirming, preparing or packing | Seller progress; **Cancel** while pending, otherwise **Request cancellation** (the seller approves or declines) |
| To Receive | Shipped, in transit, out for delivery and **delivered** orders, or pick-up orders that are ready | Courier, tracking no., ETA; **Track order** (Shipped → In transit → Out for delivery → Delivered); the timeline shows each update's stage, time, location and note, with no "manual update" labels). **Order received** appears only once the order is *Out for delivery* or *Delivered* (pick-up: *Ready*); a delivered order shows when it will be confirmed automatically |
| To Review | Confirmed (completed) orders with unrated items | **Rate**: stars, text, up to 3 photos. One review per item; the order leaves the tab once every item is rated |
| Returns | Return / refund requests | Submit within 7 days of the receipt confirmation (the order shows *Return or refund until …*; the button is disabled afterwards) (reason, description, 1–4 photos), follow the request (*Request submitted* → *Refunded* / *Replacement sent*, or *Rejected*) |

| Admin section | Seller actions |
|---|---|
| New | Verify or reject a submitted payment · new orders wait here until the admin taps **Start preparing** (blocked when stock is short). There is no Accept/Reject step – **Cancel order** (reason required, any length) is available until shipment |
| Preparing | Checklist: *Inventory verified* → *Packed* → **Ready to ship**; progress notes |
| Ready to ship | **Arrange shipment** (courier, tracking no. – digits only, 4–12, e.g. `784512369014` – details, ETA, entered manually) → **Mark shipped** only at handover. Pick-up orders: **Mark picked up** |
| Shipped | **Add tracking update**: only the next valid stages are offered (an order already *In transit* cannot be set to In transit again), with a location and note |
| Delivered | Delivery date, who confirmed it, review and return status, full history |
| Cancelled | Reason, date, who cancelled, stock restored, refund (process, then complete with a reference) |
| Returns & refunds | **One step:** **Approve & refund** (amount, method and the refund reference, optional *put the returned unit back into stock*) – or **Approve – replacement sent** – or **Reject** (reason required). Filters: Pending · Completed · Rejected · All |

**Inventory:** stock updates automatically the moment an order is placed – it is reserved at checkout, inside the same transaction as the order, with a `stock ≥ qty` guard, so the store never oversells. Confirmation commits that reservation without deducting a second time. A cancellation or expiry releases exactly what was taken, and only once. A returned item that is received in resellable condition goes back into stock once. Bundles use `stock_multiplier` and `stock_product_id`.

**Delivery confirmation and returns**
1. The seller marks the order **Delivered** → it stays in the customer's **To Receive** tab with an **Order received** button.
2. The customer presses **Order received** → status `completed`, `received_at` and `received_by: "customer"` are saved, and the order moves to **To Review**.
3. No confirmation within `AUTO_COMPLETE_DAYS` (3) of `delivered_at` → the server job confirms it (`received_by: "auto"`).
4. **Store pick-up:** when the admin marks the order **Picked up & cash collected** (or **Mark as picked up** for an order already paid online, or confirms the cash later), the order is **completed by the store** at once (`received_by: "store"`). It counts in revenue immediately, opens To Review / returns, and the customer does **not** need to press Order received. A pick-up marked as picked up while the cash is still unconfirmed completes the moment the cash is confirmed.
5. In every case `return_deadline = received_at + RETURN_WINDOW_DAYS` (7). Return / refund requests are accepted until then; a request filed in time keeps being processed after the deadline. Order status and return status are stored separately, and each keeps its own timestamps.

**Background jobs** (`server/services/orderJobs.js`, every 60 s and before the admin order list loads) expire unpaid orders, complete pick-up orders that are already picked up and paid (including ones marked before this rule existed), and auto-confirm delivered orders after `AUTO_COMPLETE_DAYS`.

**Revenue** (dashboard and analytics) only counts orders that are **completed** (received by the customer, or picked up and paid at the store) **and paid** (`paid` or `partially_refunded`), net of completed refunds, dated by the receipt confirmation. Everything else that is not cancelled appears as **Pending revenue**.

**KPI cards and their counters.** The explanations under the cards appear on hover (or keyboard focus), so every card is the same height. *Orders placed* / *Orders today* counts orders created in the period, not counting cancelled ones, and its hover text splits **that same set** into *completed & paid*, *in progress* and *refunded*, so the parts always add up to the number on the card (`placedBreakdown` in `dashboardController.js`). *Revenue* says how many orders were **received & paid in the period**. That count goes by the receipt date, so it can include an order placed before the period started.

**Export CSV** (Sales analytics) downloads one Excel-friendly file for the selected range (`client/src/admin/reportCsv.js`: UTF-8 with BOM, money as plain numbers in PHP). It contains report info and the revenue rule, a **Summary** with the same numbers as the cards (including the completed / in-progress / refunded split of *Orders placed*), a **daily or monthly breakdown** with a TOTAL row that matches the summary, and sections for best sellers, sales by category (with share %), delivery vs pick-up and low-selling products. "Item sales" columns are unit price × quantity, before delivery fees, coupons and refunds.

**Logs:** each order keeps `status_history` (status, time, who) and `activity` (payments, packing, tracking, cancellation requests, refunds and return decisions). Customers see staff entries as "HEXORA TECH". Return requests keep their own decision `history`.

**Notifications:**
- **Customer** (bell in the store header): order placed, payment submitted or verified, confirmed, rejected or cancelled, preparing, shipped, out for delivery, delivered, return updates, refund processed.
- **Admin:** new order, payment to verify, cancellation request, new return, customer replies, low or insufficient stock.

**Design:** the order screens use an orange accent (`accent` tokens in `index.css`, with light and dark values). The rest of the store keeps the blue brand colour.

**Removing old product variations:** products are sold as single items – there are no variations, SKUs or option pickers. If your database still contains variation data (from an earlier seed, or variations added in the admin panel), it is cleaned up **automatically the first time the server starts** (`server/services/variationCleanup.js`). You can also run it by hand:
```bash
npm run remove-variations --prefix server             # clean up now
npm run remove-variations --prefix server -- --dry    # preview only – shows what would change, writes nothing
```
What it does:
- **Products:** removes `variants`/`sku`; the product keeps one price (the lowest active option, or its existing price) and one stock figure = the sum of its active options. Units of *inactive* options are not carried over; they are written off with an `adjustment` row in the stock ledger that names the options.
- **Carts:** lines for different options of the same product are merged into one line per product (quantities added).
- **Orders, returns, restock orders and the stock ledger:** `sku`, `variation` and `attributes` fields are removed. Past orders keep the option in the product name snapshot (e.g. *Corsair Vengeance RGB 32GB DDR5 (64GB (2×32GB) · White)*) so receipts stay accurate. Totals, prices and quantities are never changed.
- Drops the old SKU indexes. It is idempotent – a second run reports *nothing to do*. Re-running `npm run seed` also restores the 46 catalogue products without variations.

**Upgrading an existing database:** when the server starts it converts old orders (`active`, `ready`) and returns (`pending`, `denied`) to the new statuses once. It also creates `payments` / `refunds` records for orders placed before those collections existed (`server/services/orderMigration.js`). Both steps are idempotent, so restarting is safe.

---

## Stock, payments and refunds

Order lines keep a **snapshot** of the product name and price, so later product edits never change past orders.

### How stock changes (one place per job)
| What happens | Where | Ledger row |
|---|---|---|
| Opening stock of a new product | *Add product* form (the only time stock is typed in) | `initial` |
| Customer checks out / order cancelled or expires / return restocked | Automatic | `reserve`, `release`, `return_restock` |
| New units arrive | **Admin → Products** → *Restock* → *Confirm* | `restock` |
| Damaged, lost or missing units | **Admin → Products** → click the stock number → *Write off* (reason required) | `adjustment` (shown as *Write-off*) |

The product **edit** form shows stock read-only, so a stale form can never overwrite the live counter, and `POST /products/:id/stock` only accepts write-offs (negative quantities). Every change writes a row to `stock_movements` in the **same transaction** as the stock update. Clicking a product's stock number opens the **Stock** popup: available / reserved / on hand, the write-off form, the full **stock history**, and the shoppers waiting for a back-in-stock alert. Each admin order also shows its own stock movements.

### Payments (`payments` collection)
- GCash, Maya and bank transfer: the order waits under **To Pay** until the customer submits a reference. The seller then verifies it (*Payment received*) or rejects it, and a rejected customer gets `PAYMENT_RETRY_HOURS` to resubmit.
- **There is no payment gateway.** Payments are checked manually against the store accounts: the customer sends the money, types the reference and presses **Submit payment**; the admin verifies it. Typed references can't start with `SIM-` (reserved for old test records).
- **COD is not marked paid on delivery.** Delivered COD orders appear under *Needs attention → COD to collect* until the admin uses **Confirm COD collected** (you can also tick "COD collected" on the Delivered tracking update).

### Refunds (`refunds` collection)
```
requested → under review → approved → processing → completed
                      ↘ rejected            ↘ failed → (retry) processing
```
- Cancelling a paid order opens an **approved** refund for the amount paid, to the customer's original method. An approved return opens a refund for the returned items. **+ Partial refund** in the admin order drawer creates an approved adjustment (price drops, goodwill).
- The server never lets refunds exceed what was paid. *Complete* needs a transfer reference, and the payment becomes `partially_refunded` / `refunded`.
- Customers see every payment and refund record with its status, method and reference on their order page.

---

## Out-of-stock and discontinued products

The rules live in `server/services/catalogRules.js` (pure functions, unit-tested) and `server/services/stockAlertService.js`.

| Situation | Listings & search | Product page | URL |
| --- | --- | --- | --- |
| **In stock** | Normal order | Add to Cart / Buy Now | 200 |
| **Temporarily out of stock** (stock 0) | Still listed and searchable, but always **after every in-stock item** for any sort (`featured`, price, newest, rating…), on category pages, search, brand filters and the home rows. Cards show *Out of stock*, *Back ~date* and a **Notify me** link | Disabled **Out of Stock** button, the **expected restock date** (if set), a **Notify me when available** form (email or SMS), and a **Similar in-stock alternatives** carousel (same category first, then closest price/brand) | 200 – stays indexable |
| **Discontinued** (older products only – the admin now uses *Deactivate*) | Removed from every collection, search, the home page, carts, checkout, new reviews and admin low-stock alerts | Not rendered | **301** → the chosen replacement product, else the *closest active match* (same category, nearest price, same brand preferred), else the **parent category** (`/category/gpu`). Old slugs (`previous_slugs`) 301 to the current one. Chains of replacements are followed |
| **Inactive** (*Deactivate* in Admin → Products) | Hidden | – | 404 |

**Restock dates.** Set *Expected restock date* in Admin → Products → Edit → Availability. It applies to the whole product. Dates must be in the future; once a date passes it is hidden automatically instead of showing a stale promise.

**Back-in-stock alerts.** `POST /api/products/:id/notify` stores one waiting alert per product and contact. Guests can subscribe; logged-in customers get the email pre-filled and also receive a bell notification. As soon as the item can be ordered again – immediately after an admin edit or stock adjustment, and within a minute for stock released by cancellations, expired payments or return restocks (background job) – each waiting shopper is messaged **once** (alerts are claimed atomically so two servers never double-send). If the product is discontinued instead, waiting shoppers are told so, with a link to the replacement. Admin → Products → *Stock & ledger* lists every alert with its delivery status, and the products table shows how many shoppers are waiting.

**Deactivating a product.** Admin → Products → Edit → Status → **Deactivate** (applies when you save). The products list has no power button any more (only Restock, Edit and Delete). The product is hidden from the storefront but kept in past orders, and you can **Reactivate** it anytime. The admin panel no longer offers *Discontinued*; products that were discontinued earlier are shown as *Inactive* (their old links still redirect), and **Reactivate** puts them back on sale.

**301 redirects.** Express answers `GET /product/:slug` with a real HTTP 301 (production, single server). The Vite dev and preview servers do the same through the `productRedirects()` plugin in `client/vite.config.js`, and the React page also follows the redirect returned by the API for in-app navigation.

---

## Delivery ETA (same-day before 2 PM)

Every order carries a real **estimated delivery** (`order.eta`). It is worked out by one shared module, so the shop, the checkout, the server and the admin always agree: `server/services/deliveryEta.js`. `client/src/lib/deliveryEta.js` is a **byte-identical copy**; the unit tests fail if the two drift. After any edit, run `cp server/services/deliveryEta.js client/src/lib/deliveryEta.js`.

| Ordered (Manila time) | Same-day area* | Rest of Cavite, Metro Manila, Laguna | Batangas, Rizal, Bulacan, Pampanga |
|---|---|---|---|
| before 2:00 PM | **today by 8:00 PM** | tomorrow by 8:00 PM | 2–5 business days |
| 2:00 PM or later | tomorrow by 8:00 PM | in 2 days by 8:00 PM | 2–5 business days (from the next day) |

\* Trece Martires, General Trias, Tanza, Naic, Indang, Amadeo, Dasmariñas.

- **Preferred delivery time** was removed from checkout. Old orders that have one keep it (shown in the admin order drawer) and their ETA still uses it.
- **Store pick-up:** ready 30–60 minutes after the store sees the order (`pickupPrepMinutes`): before 9 AM → ready by 10:00 AM; until 6 PM → within 60 min (rounded up to the quarter hour); later → tomorrow 10:00 AM.
- **When the clock starts:** COD and pick-up count from placing the order. GCash, Maya and bank transfer count from **payment submission**: an unpaid online order shows a live "pay now for same-day…" preview, and `submitPayment` re-times the ETA. If the date changes, it logs an `eta_updated` activity.
- **Where it shows:**
  - product page: personal countdown to 2 PM for the default address;
  - checkout: countdown plus "Estimated delivery" in the summary;
  - success message and order-placed notification;
  - My Orders and order detail;
  - admin order list chip (green for same-day, red when overdue) and the detail row;
  - the admin "Mark shipped" form defaults its ETA to the promised date.
- Once the courier ETA is set at shipping, it takes over.
- Orders placed before this feature have `eta: null` and simply show nothing.
- The browser countdown uses the server clock: `GET /api/checkout` returns `serverTime`, so a wrong PC clock can't show a false same-day promise.
- To change the rules (cut-off, cities, days), edit `ETA_RULES` at the top of `deliveryEta.js` and copy it to the client. Also update the wording in `client/src/config/policies.js`.
- Tests: `cd server && npm test` (pinned clocks: 13:59 vs 14:00, zones, slots, weekends, pick-up).

## Restocking (Admin → Products)

Restocking is part of the Products page; there is no separate Restocking page (`/admin/restocking` redirects to Products filtered to *Needs restock*).

- **Find what needs stock:** the *Low stock* / *Out of stock* cards, or the **Stock → Needs restock** filter (stock at or below `LOW_STOCK_ALERT`).
- **Restock:** click **Restock** on the product row (blue when the product is low or out) → a small box shows the product, current stock and units sold in the last 30 days, with the quantity pre-filled with the suggestion (about 30 days of sales plus a safety buffer; change it if needed) and an optional note → **Confirm**. The units are added immediately in a transaction, a `restock` row is written to the stock ledger and waiting back-in-stock alerts are sent. Each confirmation carries a one-time key, so a double click or a retried request adds the units only once.
- **History and write-offs:** click the stock number in the list to see every stock change (restocks included, with who did it and the note) and to write off damaged or missing units.
- Inactive products can be restocked too. Products that share another product's stock can't (restock the product that holds the stock instead).

## Promo codes: claiming, using and Max uses

1. The admin creates a code (*Admin → Promo codes*). Active codes appear on the home page (up to 3 that the customer hasn't claimed yet).
2. The customer **claims** it (once per account), applies it **on the checkout page** (Order summary → Coupon; `GET /api/checkout` lists `claimedCoupons`, applying uses `POST /api/cart-ajax` `select_promo` / `remove_promo`), and it is **used** when the order is placed (once per account).
3. **Max uses** (optional) is the total number of orders that can use the code across *all* customers. Blank means unlimited.
   - Every redemption and every claim that is still usable holds one slot. When all slots are held, the code disappears from the home page and further claims get "fully claimed". A claim that expires unused (see *Claimed validity*) frees its slot.
   - Checkout takes the slot atomically inside the order transaction, so two customers can never get the last one.
   - If an order that used a code is **cancelled**, the code is given back: the slot is freed and the customer's coupon becomes usable again if it has not expired. This is logged on the order.
   - **Fully redeemed → inactive automatically.** When the last use is redeemed, the code is switched off (`is_active: false`, `auto_inactive: true`) and shows *Inactive · fully redeemed*. If a use is given back (cancelled order), or the admin raises *Max uses* and saves, it switches on again. A code the admin paused by hand stays paused.
   - If a code becomes unusable after it was applied (expired, paused or limit lowered), checkout stops with a message, removes the coupon and reloads the checkout page instead of charging a different total.
4. The admin table's **Usage** column shows "*N claimed · N used*", a progress bar of used ÷ Max uses, and what is left: "*2 of 3 still claimable*", "*Limit of 1 reached · all used*", "*Limit of 5 reached · 2 claimed, not used yet*" or "*No usage limit*", plus *Fully claimed* / *Fully redeemed* badges.

---

## Addresses: Region → Province → City

- `client/src/config/locations.js` holds all **18 regions** of the Philippines (PSA PSGC, July 2025: NCR, CAR, Regions I–XIII, MIMAROPA, the **Negros Island Region** and **BARMM**), their **83 provinces + Metro Manila**, and **1,634 cities / municipalities**. Recent changes are included: Davao de Oro, Maguindanao del Norte / del Sur, Negros Occidental / Oriental + Siquijor under NIR, and Sulu under Region IX.
- Highly urbanised / independent cities are listed under the province they are in (Cebu City → Cebu, Davao City → Davao del Sur, Cotabato City → Maguindanao del Norte, Isabela City → Basilan), so every address is Region → Province → City.
- Registration, *My Account → Addresses* and checkout use one component, `AddressSelect` (`components/form/Fields.jsx`): choosing a region filters the provinces, choosing a province filters the cities.
- The region is saved on addresses (`customer_addresses.region`) and orders (`orders.delivery_region`). Addresses saved before this change have no region; the forms fill it in from the province (`regionOf`).
- Province and city names used by the delivery-zone rules are unchanged (`Cavite` → `Trece Martires`, `General Trias`, `Dasmariñas` …; `Metro Manila`; `Laguna`), so delivery ETAs and saved addresses keep working.

---

## AI Shopping Assistant (Gemini RAG + Atlas Vector Search)

The **"Chat with us"** button (bottom-right, **on the home page only**) opens the HEXORA AI assistant. It is not shown on any other page (products, cart, checkout, account, FAQ, admin…). Leaving the home page closes the panel, but the conversation is kept for that tab and is there again when you come back to the home page. The human **Live chat** (Contact page, My Account) is separate and still available everywhere it was before. It recommends products **from the live catalogue only**, answers store questions from the system's own facts and FAQs, and answers general tech questions briefly. **Talk to a person** in the assistant hands over to the existing live chat. It works by *Retrieval-Augmented Generation (RAG)*:

```
shopper question ──► gemini-embedding-001 (3072-dim query vector)
                 ──► MongoDB Atlas $vectorSearch on products.embedding  (index "vector_index", 50 candidates → top 4)
                 ──► relevance threshold (AI_MIN_SCORE) ──► reload those products from MongoDB (current price + stock, active only)
                 ──► Gemini chat model (default gemini-3.5-flash-lite) answers using ONLY those products (+ the last few chat turns)
                     and returns JSON { reply, product_ids }
                 ──► { reply, products }  →  chat bubble + cards for the products it recommended (DB records, ids checked
                     against the retrieved set – an invented id is ignored; "we don't sell that" → no cards)
```

### How it fits the existing project

| Piece | File | Notes |
|---|---|---|
| Gemini client + settings | `server/config/ai.js` | Official `@google/genai` SDK. Key read from `GEMINI_API_KEY` on the server only. Timeouts, retry with backoff on 429/5xx, error → friendly message mapping (no keys/URLs/stack traces reach the browser). |
| Product embeddings | `server/services/productEmbeddings.js` | Embeds **name, brand, category, description, specs** (not price/stock). Stores `embedding` (3072 numbers), `embedding_hash` (SHA-256 of the text + model + dims) and `embedded_at`. All three are `select: false` and stripped from `toJSON`, so vectors never appear in API responses. |
| Auto re-embedding | `server/models/Product.js` (hooks at the bottom) | `save`, `insertMany`, `findOneAndUpdate`/`findByIdAndUpdate`, `updateOne`/`updateMany`/`replaceOne`. Queued **after** the write succeeds, debounced and batched in the background. A price or stock change doesn't touch searchable fields. If the text hasn't really changed (same hash), Gemini isn't called. If Gemini fails, the product write is unaffected and the previous vector is kept. |
| Vector search | `server/services/vectorSearch.js` | Atlas `$vectorSearch` (filter `is_active: true`). It falls back to exact in-app cosine similarity when `$vectorSearch` isn't available (see "Local MongoDB" below). |
| RAG + prompt | `server/services/shoppingAssistant.js` | Input validation, the HEXORA system prompt (recommend only retrieved inventory, state stock, short comparisons, no invented products, never claim an order/cart action, treat descriptions & history as untrusted), product-card payload. **Chat model:** `GEMINI_CHAT_MODEL`, default `gemini-3.5-flash-lite`. `gemini-2.5-flash` is deprecated and closed to new API keys. If a model is retired or not enabled for your key (404), or Google reports it overloaded (503 "high demand"), the next one in `CHAT_MODEL_FALLBACKS` is tried automatically: `gemini-3.5-flash-lite` → `gemini-3.6-flash` → `gemini-3.1-flash-lite`, all with a free tier. The log says which one is used. **If the chat model fails** after products were found, it lists only the products that plainly match the question by keyword, never unrelated items. Otherwise the shopper gets a friendly "try again". The technical reason is logged as `AI assistant: chat model failed – …`. |
| Endpoint | `POST /api/chat/ask` → `server/controllers/assistantController.js` | Separate from the live-support `GET/POST /api/chat`. Rate-limited per session **and** IP (`server/middleware/rateLimit.js`, default 8/min and 60/hour). Body capped at 24 KB, message ≤ 500 chars, history ≤ 12 turns × 1,500 chars. Guests and admin tabs may use it; it is read-only. |
| Batch script | `server/scripts/embedProducts.js` | `npm run embed` / `npm run embed:reindex`. |
| Relevance check | `server/scripts/searchProducts.js` | `npm run ai:search -- "question"` prints the top matches with scores. |
| Health check | `server/scripts/aiCheck.js` | `npm run ai:check` tests the key, SDK, embedding model, every chat model, the stored embeddings, the Atlas index and one full chat answer, with timings, and prints the exact error for anything that fails. |
| Store knowledge | `server/services/storeKnowledge.js` | Every question also gets the store facts, a "How the website works" summary generated from the code's own settings (fees, cut-offs, return window, payment rules), the FAQs from Admin → FAQs and a compact list of every active product (id, name, brand, category, price, stock). This lets the assistant answer delivery, payment and policy questions and "do you have …?" accurately. It is rebuilt in the background every 30 s and preloaded at start-up. |
| Chat UI | `client/src/components/ChatWidget.jsx` (mounted in `App.jsx`) | Reuses `AddToCartButton` → `SessionContext.addToCart` → `/api/cart/add` (server-side stock check, out-of-stock disabled), `peso()`, `imgSrc()`, `stockInfo()` and product links `/product/:slug`. A safe mini Markdown renderer (`client/src/lib/miniMarkdown.jsx`) builds React nodes only, with no HTML injection. Theme colours are `.hx-ai` variables in `index.css` and follow the existing light/dark toggle. |

**UI behaviour.**
- **Layout:** a 380 × 560 panel on desktop and a full-screen drawer below 640 px.
- **One launcher:** the store's "Chat with us" pill opens the assistant, and the old separate AI button is gone. "Talk to a person" closes it and opens the live-chat slide-over (`ChatContext`), which the Support and Contact pages still open directly. The panel (400×600) sits in the corner, and its height is capped so it never runs under the 72 px header.
- **Inside the widget:**
  - three starter questions;
  - Enter to send (Shift+Enter for a new line);
  - a typing indicator, a "Try again" button on errors, and auto-scroll to each new answer;
  - **Clear**, **Minimize** (collapses to a small bar) and **Close** (Esc) buttons.
- **Conversation:** kept for the browser tab (`sessionStorage`), so moving between pages doesn't lose it.
- **Admin pages:** the widget is hidden inside `/admin`. In an admin tab, product cards show *View product* instead of *Add to Cart*, because that tab can't use the cart.

### Setup – step by step

**1. Dependencies.** `@google/genai` is already in `server/package.json`, and the client needs nothing new.
```bash
npm run install:all          # or: npm install --prefix server
```

**2. Gemini API key.** Open <https://aistudio.google.com/apikey>, click **Create API key**, then copy it into **`server/.env`**:
```env
GEMINI_API_KEY=AIza...your-key...
```
Keep it only in `server/.env`. That file is git-ignored and is not part of the zip. Never put the key in `client/` or in a `VITE_*` variable, because anything in the client is sent to every visitor. The other AI settings are optional and documented in `server/.env.example`.

**3. Embed the products** (needs `MONGODB_URI` + `GEMINI_API_KEY`):
```bash
cd server
npm run embed                # only products without an up-to-date embedding (safe to re-run)
#  🧠 Model gemini-embedding-001 · 3072 dimensions · batch 20
#  📦 46 products · 46 to embed · 0 already up to date (skipped)
#     [ 43%] 20/46  ✓ 20
#     [ 87%] 40/46  ✓ 20
#     [100%] 46/46  ✓ 6
#  ──────── Embedding summary ────────
#     Products: 46 · Embedded: 46 · Skipped: 0 · Failed: 0
npm run embed:reindex        # re-embed everything (e.g. after changing GEMINI_EMBED_DIMENSIONS)
node scripts/embedProducts.js --dry-run --batch=50   # preview / custom batch size
```
After that, new and edited products are embedded automatically. `npm run seed` re-inserts the products without vectors, so run `npm run embed` again after seeding.

**4. Create the Atlas Vector Search index.**
1. Sign in at <https://cloud.mongodb.com> and open the project that holds your cluster.
2. Click your cluster's name, then open the **Atlas Search** tab. Newer UIs call it **Search & Vector Search**, or you'll find it in the left menu under *Data Services → Search*.
3. Click **Create Search Index**.
4. Under *Search Type*, choose **Vector Search**. Under *Configuration Method*, choose **JSON Editor**. Then click **Next**.
5. Set **Index Name** to `vector_index`, exactly that.
6. Under **Database and Collection**, pick the database from your `MONGODB_URI` (e.g. `janshop`), then the **`products`** collection.
7. Replace the editor contents with this JSON:
   ```json
   {
     "fields": [
       { "type": "vector", "path": "embedding", "numDimensions": 3072, "similarity": "cosine" },
       { "type": "filter", "path": "is_active" }
     ]
   }
   ```
   The `filter` field lets Atlas skip deactivated products during the search. If you create the index without it, the app still works: it searches unfiltered and drops inactive products afterwards.
8. Click **Next**, then **Create Search Index**.
9. Wait until the status changes from *Pending/Building* to **Active (READY)**. That usually takes under a minute for 46 products. The free M0 tier supports Vector Search.

**5. Start the app** with `npm run dev`, open <http://localhost:5173>, and click the ✦ button at the bottom right.

### Local MongoDB vs Atlas

`$vectorSearch` is an **Atlas-only** aggregation stage. A normal local or self-managed `mongod` (Community Server) rejects it with error code 6047401: *"$vectorSearch stage is only allowed on MongoDB Atlas"*. Your options:
- **Atlas, recommended.** This project already requires an Atlas `mongodb+srv://` URI, so steps 1–5 above are all you need.
- **Built-in fallback.** When `$vectorSearch` is unavailable, or the index is missing or still building, the server logs `AI product search: … → using the built-in cosine similarity fallback` once and computes exact cosine similarity in Node over the stored vectors. That is fine for a catalogue of hundreds of products, and the automated tests use it. Set `VECTOR_SEARCH_MODE=atlas` to *disable* the fallback in production, or `local` to always use it.
- **Atlas Local (Docker), for offline development with real `$vectorSearch`.** Run `docker run -p 27017:27017 mongodb/mongodb-atlas-local`, or use `atlas deployments setup --type local` from the Atlas CLI, then create the same index there. This project's `connectDB` only accepts a non-Atlas URI with `ALLOW_LOCAL_MONGO=1`, which is meant for testing.

### Beginner checklist

1. **Files added:**
   - `server/config/ai.js`
   - `server/services/productEmbeddings.js`, `vectorSearch.js` and `shoppingAssistant.js`
   - `server/controllers/assistantController.js`
   - `server/middleware/rateLimit.js`
   - `server/scripts/embedProducts.js` and `searchProducts.js`
   - `server/test/shoppingAssistant.test.js` and `mockGemini.js`
   - `client/src/components/ChatWidget.jsx` and `client/src/lib/miniMarkdown.jsx`

   **Files changed:** `Product.js` (embedding fields + hooks), `routes/api.js` (`POST /chat/ask`), `app.js` (24 KB body limit for that route), `errorHandler.js` (413 text), `seed.js` (hint), `package.json` scripts, `client/src/App.jsx` (mounts the widget), `lib/api.js` (`AssistantAPI`) and `index.css` (`.hx-ai` palette).
2. **Install dependencies:** `npm run install:all`. This installs `@google/genai` on the server; no new client packages are needed.
3. **Set the environment:** put `GEMINI_API_KEY=…` in `server/.env`, next to your existing `MONGODB_URI`, and restart the server after editing.
4. **Know the commands:**
   - `npm run dev` runs the app;
   - `npm run ai:check` tests every part of the assistant and shows the exact error;
   - `npm test --prefix server` runs the unit tests;
   - `npm run embed`, `npm run embed:reindex`, `npm run ai:check` and `npm run ai:search -- "…"` work from the project folder **or** from `server/`.
5. **Run the embed script:** `cd server && npm run embed`. The summary should end with `Failed: 0`.
6. **Create the Atlas index:** follow step 4 above (`vector_index`, `products`, path `embedding`, 3072, cosine) and wait for **READY**.
7. **Verify the embeddings are stored:** in Atlas, open *Browse Collections → products* and filter with `{ "embedding.0": { "$exists": true } }`. All products should match, and opening one shows `embedding` as an array of 3072 numbers. Running `npm run embed` again should report `0 to embed · 46 already up to date`.
8. **Test end-to-end:**
   - Open the store, click ✦ and try *"Best GPU for 1440p gaming?"*. The answer should list GPUs with current prices and stock, plus cards that link to the product pages.
   - Click **Add to Cart** on a card. The cart badge goes up. An out-of-stock card's button is disabled.
   - From a terminal:
     ```bash
     curl -s -X POST http://localhost:5000/api/chat/ask -H "Content-Type: application/json" -d "{\"message\":\"Recommend a mechanical keyboard.\",\"history\":[]}"
     ```
9. **Verify vector relevance:** run `npm run ai:search -- "best GPU for 1440p gaming"`.
   - It should say `Search engine: Atlas $vectorSearch (index "vector_index")`, list graphics cards first, and mark ✅ on the ones that pass the threshold.
   - If good matches are missing, lower `AI_MIN_SCORE` (e.g. `0.65`).
   - If unrelated items get through, raise it.
10. **Common errors** – see the table below.

| Symptom | Cause / fix |
|---|---|
| `Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@google/genai'` | The new dependency isn't installed in your copy yet. Run `npm install` **inside the `server` folder** (or `npm run install:all` from the project root), then run `npm run embed` again. Needs Node.js 22+. Until you install it, the store still runs and only the assistant shows *"not installed correctly"*. |
| Every answer starts with *"I'm having trouble writing a full answer…"* (older version) or *"I can't write a full answer right now"* | The chat model call is failing. Run `npm run ai:check` (step 3 shows the error). The usual cause is the deprecated `gemini-2.5-flash`. Remove `GEMINI_CHAT_MODEL` from `.env` (the default `gemini-3.5-flash-lite` is used) or set a model that step 3 marks ✅. |
| `[web] http proxy error: /api/chat/ask … ECONNREFUSED` | The website (Vite) was up but the API on port 5000 wasn't listening yet. The API connects to Atlas and runs its start-up checks before it listens, which takes a few seconds, and `node --watch` restarts it whenever a server file changes. Wait for `🚀 API ready` in the `[api]` lines. The chat now retries by itself, and Vite prints one short `⏳ API not reachable` line instead of the stack trace. If it never becomes ready, the `[api]` lines above show why (for example a MongoDB error). |
| Slow answers | Every answer prints a timing line in the `[api]` log: `🤖 AI assistant answered in 2.1 s – question embedding 0.4 s · product search 0.3 s · gemini-3.5-flash-lite 1.4 s`. A slow model time usually means Google is busy: the assistant then switches to the next model at once, with no retry on an overloaded one. A slow product search points to the Atlas connection. `npm run ai:check` step 6 times a full answer. The first question after a restart is a little slower while the store overview loads. |
| The AI states a wrong store policy | It answers store questions from the generated "How the website works" facts (`server/services/storeKnowledge.js`, built from `config/settings.js` and `deliveryEta.js`) and from **Admin → FAQs**. Correct the FAQ in the admin panel, or run `npm run seed:faqs` to reload `server/data/faqs.json`. That replaces all FAQs, including your own edits. |
| `npm run ai:check` shows ⚠️ for some chat models | Normal, as long as step 3 ends with *"The assistant will answer with …"*. `503 … high demand` means Google is temporarily overloaded, and the assistant then uses the next model. `404 … no longer available to new users` means Google closed that model to new keys, and it is skipped. You only have a problem if **no** model answers. |
| Chat says *"The AI assistant is offline right now"* | `GEMINI_API_KEY` is missing in `server/.env`, or the server wasn't restarted after you added it. |
| *"…is not configured correctly"*; the server log shows 400 `API key not valid` or 403 | Wrong or revoked key, or the Generative Language API isn't enabled for that key's project. Create a new key in AI Studio. |
| *"…is busy right now"* (HTTP 503, `Retry-After: 60`); the log shows 429 `RESOURCE_EXHAUSTED` | Gemini free-tier rate or daily quota reached. Wait, or enable billing. `npm run embed` pauses between batches; add `--pause=2000 --batch=10` if embedding hits the limit. |
| *"You're sending questions a bit fast"* (429) | The app's own limiter. Tune `AI_RATE_PER_MIN` / `AI_RATE_PER_HOUR`. |
| Server log: `$vectorSearch is not supported by this MongoDB deployment` | You aren't on Atlas. The fallback is used (see "Local MongoDB vs Atlas"). |
| Server log: `Atlas index "vector_index" returned no results although products have embeddings` | The index is missing, still building, misnamed, or on the wrong database/collection. Check step 4. Until it's fixed, the fallback answers. |
| Atlas error mentioning `numDimensions` / vector length | The index's `numDimensions` must equal `GEMINI_EMBED_DIMENSIONS` (3072). If you change either one, update the index and run `npm run embed:reindex`. |
| `npm error Missing script: "ai:search"` (or `ai:check`) | Your root `package.json` is older than these shortcuts. Run the command inside `server/` (`cd server`), or update the root `package.json`. |
| Every question gets "couldn't find a suitable match" | No embeddings yet (`npm run embed`), or `AI_MIN_SCORE` is too high. Check with `npm run ai:search`. |
| Newly added or edited product isn't recommended | It's embedded about 1 s after saving. If Gemini was unavailable at that moment, the log shows `Could not embed product(s) …`; run `npm run embed` to catch up. |

---

## 5. API reference

### Products (Project B data)
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/products` | All active products. Optional query: `search` (name/brand/category), `category`, `brand`, `filter=available\|best_seller`, `sort=featured\|price_asc\|price_desc\|newest\|name\|rating`, `limit` |
| GET | `/api/products/:id` | Numeric Project B id (e.g. `19`) **or** slug (`nvidia-geforce-rtx-5090`). Includes `related` (in stock first), plus `alternatives` (≤10 in-stock items) when it is out of stock. For a discontinued product or an old slug it returns `{ redirect: { status: 301, url, type: "product"\|"category", reason }, discontinued }`; an inactive product is 404 |
| POST | `/api/products/:id/notify` | `{ channel: "email"\|"sms", contact }` – back-in-stock alert (per product). 201 created · 200 already subscribed · 409 it is in stock · 404 unavailable/discontinued · 422 invalid contact · 429 more than 10 sign-ups in 10 minutes |
| GET | `/product/:slug` | (Express page route) 301 to the replacement or category for discontinued products and old slugs |
| GET | `/api/products/category/:cat` | Case-insensitive: `cpu`, `GPU`, `monitor`, `ram`, `keyboard`, `mouse`, `headset` |
| GET | `/api/categories` | Categories with product counts |
| GET | `/api/brands?category=` | Brands with product counts `[{ name, count }]`, optionally within one category |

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
| POST | `/api/session/fork` | Duplicated tab → `{ sid }`: its own copy of the session (per-tab logins) |
| WS | `/api/live` | Real-time sync: send `{ type: 'auth', sid, tab }`, receive `{ type: 'change', topics: [...] }` |
| GET | `/api/checkout?sel[]=19&sel[]=25` | 🔒 Selected items summary (stores `selected_cart`), saved addresses (`defaultRegion` …), applied `promo` and `claimedCoupons` |
| POST | `/api/checkout` | 🔒 Places the order (transaction), decrements stock, uses the coupon, keeps unselected items in the cart. Address fields: `address`, `region`, `province`, `city`, `zip` (stored as `delivery_region` …) |
| GET | `/api/orders`, `/api/orders/:orderNumber` | 🔒 Own orders only. Each includes `tab`, `actions`, `shipment`, `tracking_events`, `payment_deadline`, `payment_accounts`, `reviewed_product_ids`, `returns` |
| POST | `/api/orders/:orderNumber/pay` | 🔒 `{ reference }` → payment `verifying` (the seller verifies it) |
| POST | `/api/orders/:orderNumber/cancel` | 🔒 `{ reason }`. Cancels directly while pending, otherwise files a cancellation request |
| POST | `/api/orders/:orderNumber/receive` | 🔒 "Order received" (out for delivery, delivered or ready for pick-up; 409 while shipped / in transit) → `completed`, records `received_at` and `return_deadline` |
| POST | `/api/orders/:orderNumber/reviews` | 🔒 `{ product_id, rating, review, photos[≤3] }`, once per item |
| GET | `/api/notifications?limit=` | 🔒 `{ unread, notifications }` · POST `/api/notifications/:id/read` · POST `/api/notifications/read-all` |
| POST | `/api/coupons/claim` | 🔒 `{ promotion_id }` |
| GET | `/api/home` | Featured products (≤12) + claimable coupons (≤3) |

### Reviews & ratings (ported from JanShop)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/products/:id/reviews` | `{ average, count, breakdown{5..1}, reviews[], viewer{ isLoggedIn, eligibility } }`, newest first. `eligibility` = `login \| eligible \| not_received \| not_purchased \| reviewed` |
| POST | `/api/products/:id/reviews` | 🔒 `{ rating: 1–5, review }`. 201 on success · 403 not eligible · 409 already reviewed · 422 invalid |

**Rules:** a logged-in customer can review an item once the order is **confirmed received** (the customer's **Order received**, or the automatic confirmation 3 days after delivery), once per product per order. Reviews accept up to 3 photos and update the product's `rating_avg` / `rating_count`. The store **starts with no reviews**.

**Customer flow:** My Purchases → **To Review** → **Rate** each item (or use the product page's review form). The order leaves To Review once every item is rated.

### Customer account & support (🔒 = logged-in customer)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/account/overview` | 🔒 My Purchases counters (`to_pay`, `to_ship`, `to_receive`, `to_review`, `completed`, `cancelled`, `returns`), current order, support summary |
| GET/PUT | `/api/account/profile` | 🔒 Name, email, mobile |
| POST | `/api/account/password` | 🔒 `{ current_password, new_password, confirm_password }` |
| POST/DELETE | `/api/account/avatar` | 🔒 `{ image: dataURL }` (JPG/PNG/WebP, max 3 MB) |
| GET | `/api/account/coupons` | 🔒 Claimed coupons with their expiry |
| POST | `/api/auth/forgot` | `{ login: email or 09XXXXXXXXX }`. Always answers with the same generic message. Sends a 6-digit code + a reset link (`/reset-password?token=…`) by email, plus SMS when a mobile number was entered. Codes expire in 15 min, are single-use, lock after 5 wrong tries, max 3 requests per 15 min; only SHA-256 hashes are stored. Demo mode adds `demo_code` |
| POST | `/api/auth/reset/verify` | `{ login, code }` or `{ token }` |
| POST | `/api/auth/reset` | New password (same rule as registration: 8+ characters, must differ from the current one). Signs out every session and emails a "password changed" notice |
| GET/POST/PUT/DELETE | `/api/addresses[/:id]`, POST `/api/addresses/:id/default` | 🔒 Address book |
| GET | `/api/faqs` | Public FAQ list (managed in the admin panel) |
| GET/POST | `/api/feedback/options`, `/api/feedback` | Store feedback (guests allowed) |
| POST | `/api/chat/ask` | **AI Shopping Assistant** (public, rate-limited). `{ message (≤500 chars), history: [{ role: 'user'\|'assistant', content }] (≤12) }` → `{ reply, products: [{ id, name, brand, category, price, stock, in_stock, image_url, slug, url }] }`. Products are live DB records. Errors: 422 invalid input, 413 body > 24 KB, 429 too many questions, 503/504 AI unavailable (friendly `message`, `Retry-After` on quota) |
| GET/POST | `/api/chat` | Live chat. POST `{ message, attachments: [{ data: dataURL, name }] }` – up to 3 files (JPG, PNG, WebP, GIF, PDF, TXT; 5 MB each, file type checked by content); a message may be files only. Photos are shrunk in the browser before upload. The first message gets an automatic reply; staff answer (with attachments too) from *Admin → Live Chat* |
| GET | `/api/returns/eligible` | 🔒 `{ windowDays, reasons, conditions, orders }` (confirmed orders whose `return_deadline` has not passed) |
| GET/POST | `/api/returns` | 🔒 Requests with `history`, `admin_note`, `instructions`, `info_request`. POST `{ order_number, product_id, quantity, request_type: refund\|return\|replacement, reason_category, reason (≥15 chars), product_condition, photos[1–4] }` |
| POST | `/api/returns/:id/ship` | 🔒 `{ courier, tracking_number }` once the request is approved and the item must come back |
| POST | `/api/returns/:id/respond` | 🔒 `{ message, photos[] }` answers the seller's "request info" |

> Support tickets and the request-history page were removed. Customers use **Live chat** (with attachments) and **Feedback**; returns live in My Purchases → Returns.

### Admin API (`/api/admin`, admin session required except login)
| Area | Endpoints |
|---|---|
| Auth & profile | POST `/login` `{ email, password }` · POST `/logout` · GET `/me` · PUT `/profile` · POST/DELETE `/profile/avatar` |
| Overview | GET `/dashboard` · GET `/reports?from=&to=` (revenue series, best sellers, category sales, delivery vs pick-up, low sellers) |
| Products | GET/POST `/products` (list filters `?stock=attention\|available\|low\|out&status=active\|inactive`; inactive includes older discontinued products) · PUT/DELETE `/products/:id` · POST `/products/:id/toggle` (deactivate / reactivate; reactivating an older discontinued product puts it back on sale) (a new product needs an `image` data URL) · GET `/products/:id/stock` (levels + ledger) · POST `/products/:id/stock` `{ quantity (negative = write-off; positive → 422, use Restocking), note }` · PUT ignores `stock` (opening stock is set on create only) · availability fields on create/update: `restock_date` (`YYYY-MM-DD` or null), `discontinued` (bool), `replacement` (`"auto"` \| `"category"` \| product id), `discontinued_reason`, `previous_slugs` · list filter `status=discontinued` · GET `/products/:id/replacement` (suggested closest match) |
| Restocking | GET `/restocks/monitor?level=attention\|out\|low\|all&search=&product_id=` (product_id = the Restock box on the Products page; on hand, held, sold in 30 days, days left, suggested quantity) · POST `/restocks/quick` `{ product_id, qty (1–10000), note?, key? }` (adds stock immediately, writes a `restock` ledger row, sends back-in-stock alerts; the same `key` twice adds once → 201 `{ message, restock, stock }`) · GET `/restocks?search=&status=` (history with a summary) · POST `/restocks/:id/receive` `{ lines: [{ product_id, qty }], note? }` and POST `/restocks/:id/cancel` `{ reason }` (only for open supplier orders from the previous version) |
| Restock alerts | GET `/stock-alerts?product_id=&status=waiting\|notified\|closed` → `{ alerts, counts, transport }` · POST `/stock-alerts/run` (send now instead of waiting for the next minute) |
| Orders | GET `/orders?section=new\|preparing\|ready\|shipping\|delivered\|cancelled&payment=&method=&flag=cancel_request&search=&page=` → `{ orders (with stock check), counts, flags }` · GET `/orders/:id` · POST `/orders/:id/:action`: `confirm`, `cancel {reason}`, `payment {decision: verify\|reject, note}`, `preparation {inventory_verified, packed, note}`, `ready`, `shipment {courier, tracking_number, details, estimated_delivery}`, `ship {shipped_at}`, `tracking {stage, location, note, at, cod_collected}`, `cod {reference}`, `cancel-request {decision: approve\|decline, note}`, `refund {action: create\|review\|approve\|reject\|process\|complete\|fail, refund_id, amount, reason, reference}` · GET `/refunds?status=open\|<status>&search=` |
| Customers | GET `/customers` · GET `/customers/:id` · POST `/customers/:id/toggle` |
| Promo codes | GET/POST `/promotions` · PUT/DELETE `/promotions/:id` |
| Reviews | GET `/reviews?rating=&replied=yes\|no&search=` · PUT `/reviews/:id` (reply) · DELETE `/reviews/:id` |
| Notifications | GET `/notifications?filter=unread\|order\|return\|chat\|feedback` · POST `/notifications/:id/read` · POST `/notifications/read-all` · DELETE `/notifications/:id` |
| Returns | GET `/returns?status=open\|done\|rejected\|<status>&search=` · POST `/returns/:id/:action`: **`resolve {reference, amount?, method?, restock?, note?}`** (refund/return: approve + refund paid + completed in one step; replacement: approved & sent) · `reject {note}`. Older step actions (`review`, `approve`, `receive`, `refund_start`, `refund_complete`, `complete`) still work for requests created before |
| Live chat | GET `/live-chat` · GET/POST/DELETE `/live-chat/:key` |
| Feedback | GET `/feedback?rating=&subject=&search=` · DELETE `/feedback/:id` |
| FAQs | GET/POST `/faqs` · PUT/DELETE `/faqs/:id` |

### Specifications
Every product has a `specs` array of `{ label, value }` rows (e.g. *Boost clock → 2.41 GHz*). The 46 catalogue products get theirs from `server/data/product_specs.json` when you run `npm run seed`. Admins can edit the sheet in **Admin → Products → Edit**, one `Name: Value` per line. The product page shows it as the *Specifications* table, between the brand and warranty rows.

GPU sheets list the chip's reference values (CUDA cores or stream processors, memory, bus, power) because partner cards vary in clocks, size and outputs. Monitor, RAM, mouse, keyboard and headset sheets name the exact model or part number.

### Brands
Every product has an explicit `brand` field (for the 30 originals it is set in `seed.js`, for the additions it is in `catalog_additions.json`). Brands power the home "Brands we carry" strip, the brand filter on `/products?brand=…`, the "Shop by brand" chips on category pages, and search.

---

## 6. Front-end routes

`/` · `/products` · `/category/:cat` (`monitor`, `gpu`, `cpu`, `ram`, `keyboard`, `mouse`, `headset`; the old `/cpu.php` URLs redirect here) · `/product/:slug` (`#reviews` jumps to reviews) · `/products?brand=Redragon&sort=rating` · `/cart` · `/checkout` · `/login` · `/register` · `/forgot-password` · `/reset-password?token=` · `/orders` · `/orders/:orderNumber` · `/about` · `/faq` · `/contact` · `/privacy` · `/terms`

**My account:** `/account` (overview) · `/account/orders` (**My Purchases**, `?tab=to_pay|to_ship|to_receive|to_review|cancelled|returns`) · `/orders/:orderNumber` (order detail + tracking) · `/account/addresses` · `/account/coupons` · `/account/support` (`?section=chat|feedback`; old `?section=returns` links open My Purchases → Returns) · `/account/profile`

**Admin sidebar** (`client/src/admin/AdminSidebar.jsx`, styles under *Admin sidebar* in `index.css`):
- On desktop it is a 72px icon rail.
- Hovering (or tabbing into it) expands it to 256px over the page.
- The pin button in its top-right corner keeps it open and pushes the page over. The pin is remembered in `localStorage`.
- Below 1024px the same component opens as a drawer from the menu button.
- Colours come from the theme tokens. The active-item accent is `--hx-sidebar-accent`, which defaults to the brand colour.

**Admin panel** (loaded on demand, separate from the store bundle): `/admin/login` · `/admin/dashboard` · `/admin/analytics` · `/admin/products` · `/admin/orders` · `/admin/customers` · `/admin/promotions` · `/admin/returns` (opened from the Orders page and the Dashboard, no longer in the Customer service menu) · `/admin/live-chat` · `/admin/reviews` · `/admin/feedback` · `/admin/faqs` · `/admin/notifications` · `/admin/profile`

---

## 7. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `MONGODB_URI is missing or still contains placeholders` | Edit `server/.env` (section 3.5). |
| `MongooseServerSelectionError` / timeout | Your IP isn't whitelisted (3.3), or you're on a network that blocks port 27017. |
| `bad auth : authentication failed` | Wrong DB user or password, or special characters not URL-encoded. |
| Cart empties on every request | The tab's session id isn't reaching the API: use the Vite proxy (`/api`) rather than calling `http://localhost:5000` directly from the browser, and make sure `sessionStorage` isn't blocked. |
| A new tab asks me to log in | By design: every tab has its own login (see *Independent logins per browser tab*). Use *Duplicate tab* to start a tab as the same account. |
| Pages don't update live | The `/api/live` WebSocket can't connect. Restart `npm run dev` after updating (the Vite proxy needs `ws: true`), run `npm install` in `server` (the `ws` package), and if you use a reverse proxy, let it forward WebSocket upgrades on `/api/live`. |
| Windows: `An Application Control policy has blocked this file … rollup.win32-x64-msvc.node` (`ERR_DLOPEN_FAILED`) | Windows **Smart App Control** (or a school/work security policy) blocks unsigned native `.node` binaries. The client now uses **WebAssembly builds** of Rollup, esbuild and LightningCSS (`overrides` in `client/package.json`), and Tailwind falls back to `@tailwindcss/oxide-wasm32-wasi`, so no native binary is needed. If you installed before this fix, delete `client/node_modules` **and** `client/package-lock.json`, then run `npm install --prefix client` again. The line `ExperimentalWarning: WASI is an experimental feature` is harmless. |
| Windows: `error:1C8000BA:Provider routines::entropy source strength too weak` (`ERR_OSSL_ENTROPY_SOURCE_STRENGTH_TOO_WEAK`) at `esbuild\wasm_exec.js`, then `failed to load config` | On some Windows setups a freshly started Node process can't seed OpenSSL's random generator, and esbuild's WebAssembly build needs random bytes immediately. `client/scripts/vite.cjs` (used by `npm run dev/build/preview`) preloads `client/scripts/random-fallback.cjs` into Vite and esbuild. If `crypto.getRandomValues()` throws this error, it fills **bundler hash seeds** with `Math.random()`. The Express server never loads it, so sessions and passwords keep using secure randomness. Always start the client with `npm run dev`, not `npx vite`. Using Node **24 LTS** instead of Node 26 is another way around it. |
| Checkout fails with `Transaction numbers are only allowed on a replica set member or mongos` | Checkout saves the order, stock and coupon in one **transaction**, which needs a replica set. **Atlas clusters (including the free M0) are replica sets**, so this only happens if you point `MONGODB_URI` at a plain local `mongod`. Use Atlas, or start your local server as a single-node replica set (`mongod --replSet rs0`, then `rs.initiate()`). |
| `MONGODB_URI must be a mongodb+srv:// Atlas URI` | The app expects Atlas. `ALLOW_LOCAL_MONGO=1` skips this check, but it is meant **only for automated testing** against a local replica set. Don't set it in normal use. |
| Can't log in to `/admin` | Run `npm run seed` once to create the admin account (`admin@hexoratech.ph` / `Hexora@2026`). Re-running the seed never overwrites an admin password you changed. |
| Subtotal shows ₱0.00 in the cart | This is expected (Project A behaviour): tick items or **Select All**; only selected items are totalled and checked out. |
