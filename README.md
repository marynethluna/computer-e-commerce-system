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
│   ├── config/                ← db.js (Atlas connection), settings.js (delivery fee rules)
│   ├── models/                ← Product, CartItem, User, CustomerAddress, Promotion, ClaimedCoupon, Order, Review
│   ├── services/
│   │   ├── cartService.js     ← 1:1 port of CartController.php + CartHelper.php
│   │   ├── mongoRepo.js       ← Mongoose queries used by the cart (Eloquent equivalents)
│   │   └── reviewService.js   ← review eligibility / validation / rating summary (port of JanShop's rules)
│   ├── controllers/           ← product, cart, auth, checkout, coupon, order, review, home, session
│   ├── middleware/            ← customerAuth (Laravel 'customer.auth'), error handler
│   ├── routes/api.js          ← all /api routes
│   ├── data/janshop_products.json   ← the 30 original Project B products (unchanged)
│   ├── data/catalog_additions.json  ← 8 keyboards + 8 headsets (ids 43–58) with explicit brands
│   ├── data/product_specs.json      ← manufacturer spec sheets for all 46 products (shown on the product page)
│   └── test/                  ← node:test unit tests for the cart + review logic (no DB needed)
│
└── client/                    ← React 19 + Vite 6 + Tailwind CSS v4 (@tailwindcss/vite)
    ├── vite.config.js         ← proxies /api → Express (same-origin session cookie)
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
FREE_DELIVERY_KEYWORD=Paragon Village

# Order lifecycle (all optional – these are the defaults)
PAYMENT_DEADLINE_HOURS=24
AUTO_COMPLETE_DAYS=7
RETURN_WINDOW_DAYS=7
LOW_STOCK_ALERT=5
STORE_ACCOUNT_NAME=HEXORA TECH
STORE_GCASH=09123654789
STORE_MAYA=09123654789
STORE_BANK_NAME=BDO Unibank
STORE_BANK_ACCOUNT=0012 3456 7890
PAYMENT_RETRY_HOURS=12
PAYMENT_SIMULATION=true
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
| `DELIVERY_FEE` / `FREE_DELIVERY_KEYWORD` | Project A's ₱50 fee and the free-delivery zone (default "Paragon Village", the store's subdivision) |
| `CLIENT_ORIGIN` | Only needed if you serve the React app from a different origin without the proxy |
| `ORDER_PREFIX` *(optional)* | Order number prefix (default `JS`, e.g. `JS-0427`) |
| `PAYMENT_DEADLINE_HOURS` | How long an unpaid GCash / Maya / bank-transfer order waits under **To Pay** before it is cancelled automatically (default 24) |
| `AUTO_COMPLETE_DAYS` | Days after delivery before an unconfirmed order completes on its own (default 7) |
| `RETURN_WINDOW_DAYS` | Return / refund period after delivery (default 7) |
| `LOW_STOCK_ALERT` | Admin gets a *Low stock* notification when an order leaves a product at or below this level (default 5) |
| `STORE_ACCOUNT_NAME`, `STORE_GCASH`, `STORE_MAYA`, `STORE_BANK_NAME`, `STORE_BANK_ACCOUNT` | Account details shown in the customer's **Pay now** dialog |
| `PAYMENT_RETRY_HOURS` | After the seller rejects a payment reference, the customer gets this many hours to resubmit (default 12) |
| `PAYMENT_SIMULATION` | `true` (default) shows a **Simulate payment** button so you can test the GCash / Maya / bank flow without real money. Simulated records are labelled SIMULATED everywhere. Set it to `false` for a live store |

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
#   → 🧩 16 variations on 5 products; 57 opening-stock ledger rows.
#   → 🔐 Admin created → admin@hexoratech.ph / Hexora@2026  (log in at /admin/login and change it)
#   → ❓ 28 FAQs available (28 added) – run "npm run seed:faqs" to reset them to data/faqs.json
#   (optional: set ADMIN_EMAIL / ADMIN_PASSWORD in server/.env before the first seed to choose your own)

# 3) start API (http://localhost:5000) + React (http://localhost:5173) together
npm run dev
```

Open **http://localhost:5173** for the store and **http://localhost:5173/admin/login** for the admin panel.

**Admin login (created by `npm run seed`):** `admin@hexoratech.ph` / `Hexora@2026`. Change the password under *Admin → My profile* after your first login.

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
npm test           # 52 unit tests: cart rules (incl. variations), review eligibility, password rules, order + return lifecycle,
                   # promo limits, refund state machine and refundable amounts (no DB required)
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
| To Pay | Online-payment orders not yet verified | **Pay now** (store account, deadline countdown, reference no.), **Cancel** |
| To Ship | Paid or COD orders the seller is confirming, preparing or packing | Seller progress; **Cancel** while pending, otherwise **Request cancellation** (the seller approves or declines) |
| To Receive | Shipped orders, or pick-up orders that are ready | Courier, tracking no., ETA; **Track order** (Shipped → In transit → Out for delivery → Delivered); **Order received** |
| To Review | Delivered orders with unrated items | **Rate**: stars, text, up to 3 photos. One review per item; the order leaves the tab once every item is rated |
| Returns | Return / refund requests | Submit within the return period (reason, description, 1–4 photos), follow the 10 statuses, reply to the seller, enter the return tracking no. |

| Admin section | Seller actions |
|---|---|
| New | Verify or reject a submitted payment · **Confirm** (blocked when stock is short) · **Reject** with a reason |
| Preparing | Checklist: *Inventory verified* → *Packed* → **Ready to ship**; progress notes |
| Ready to ship | **Arrange shipment** (courier, tracking no., details, ETA, entered manually) → **Mark shipped** only at handover. Pick-up orders: **Mark picked up** |
| Shipped | Manual tracking updates: In transit / Out for delivery / Delivered, with a location and note |
| Delivered | Delivery date, who confirmed it, review and return status, full history |
| Cancelled | Reason, date, who cancelled, stock restored, refund (process, then complete with a reference) |
| Returns & refunds | Start review · Request info · Approve (item must come back, or refund only) · Reject (reason required) · Confirm item received (optional restock) · Process refund → Complete refund (reference required) · Close |

**Inventory:** stock is reserved at checkout with a `stock ≥ qty` guard (per variation SKU when the product has variations), so the store never oversells. Confirmation commits that reservation without deducting a second time. A cancellation or expiry releases exactly what was taken, and only once. A returned item that is received in resellable condition goes back into stock once. Bundles use `stock_multiplier` and `stock_product_id`.

**Background jobs** (`server/services/orderJobs.js`, every 60 s and before the admin order list loads) expire unpaid orders and complete delivered orders after `AUTO_COMPLETE_DAYS`.

**Logs:** each order keeps `status_history` (status, time, who) and `activity` (payments, packing, tracking, cancellation requests, refunds and return decisions). Customers see staff entries as "HEXORA TECH". Return requests keep their own decision `history`.

**Notifications:**
- **Customer** (bell in the store header): order placed, payment submitted or verified, confirmed, rejected or cancelled, preparing, shipped, out for delivery, delivered, return updates, refund processed.
- **Admin:** new order, payment to verify, cancellation request, new return, customer replies, low or insufficient stock.

**Design:** the order screens use an orange accent (`accent` tokens in `index.css`, with light and dark values). The rest of the store keeps the blue brand colour.

**Upgrading an existing database:** when the server starts it converts old orders (`active`, `ready`) and returns (`pending`, `denied`) to the new statuses once. It also creates `payments` / `refunds` records for orders placed before those collections existed (`server/services/orderMigration.js`). Both steps are idempotent, so restarting is safe.

---

## Variations, stock ledger, payments and refunds

### Product variations
- A product can have **variations** (for example capacity × colour, or switch type), each with its own **SKU, price, stock and optional image**. Admin → Products → Edit → *Has variations*. The product price shown in listings is the lowest active variation, and the product stock is the sum of its variations.
- The storefront shows a picker on the product page. Sold-out combinations are disabled, and *Add to cart* / *Buy now* stay locked until a full combination is chosen. Each variation is its own cart line, order line, return line and stock bucket.
- Order lines keep a **snapshot** of the name, variation, SKU and price, so later product edits never change past orders.

### Stock ledger
Every stock change writes a row to `stock_movements` in the **same transaction** as the stock update: opening stock, reservation at checkout, release on cancel/expiry, restock from a return, and manual adjustments. Admin → Products → 📦 opens **Stock**: available / reserved / on hand per variation, a form to **receive or remove** stock (reason required), and the ledger (filterable by variation). Each admin order also shows its own stock movements.

### Payments (`payments` collection)
- GCash, Maya and bank transfer: the order waits under **To Pay** until the customer submits a reference. The seller then verifies it (*Payment received*) or rejects it, and a rejected customer gets `PAYMENT_RETRY_HOURS` to resubmit.
- **There is no payment gateway.** Payments are checked manually against the store accounts. With `PAYMENT_SIMULATION=true`, the Pay now dialog has a *Simulate payment* button that creates a `SIM-…` reference marked **SIMULATED** for the customer and the admin. Typed references can't start with `SIM-`.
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

## Promo codes: claiming, using and Max uses

1. The admin creates a code (*Admin → Promo codes*). Active codes appear on the home page (up to 3 that the customer hasn't claimed yet).
2. The customer **claims** it (once per account), applies it in the cart, and it is **used** when the order is placed (once per account).
3. **Max uses** (optional) is the total number of orders that can use the code across *all* customers. Blank means unlimited.
   - Every redemption and every claim that is still usable holds one slot. When all slots are held, the code disappears from the home page and further claims get "fully claimed". A claim that expires unused (see *Claimed validity*) frees its slot.
   - Checkout takes the slot atomically inside the order transaction, so two customers can never get the last one.
   - If an order that used a code is **cancelled**, the code is given back: the slot is freed and the customer's coupon becomes usable again if it has not expired. This is logged on the order.
   - If a code becomes unusable after it was applied (expired, paused or limit lowered), checkout stops with a message and returns the customer to the cart instead of charging a different total.
4. The admin table shows **Claimed / used** with "*N of M left*", plus *Fully claimed* / *Fully redeemed* badges.

---

## 5. API reference

### Products (Project B data)
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/products` | All active products. Optional query: `search` (name/brand/category), `category`, `brand`, `filter=available\|best_seller`, `sort=featured\|price_asc\|price_desc\|newest\|name\|rating`, `limit` |
| GET | `/api/products/:id` | Numeric Project B id (e.g. `19`) **or** slug (`nvidia-geforce-rtx-5090`). Includes `related` |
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
| GET | `/api/checkout?sel[]=19&sel[]=25` | 🔒 Selected items summary (stores `selected_cart`) |
| POST | `/api/checkout` | 🔒 Places the order (transaction), decrements stock, uses the coupon, keeps unselected items in the cart |
| GET | `/api/orders`, `/api/orders/:orderNumber` | 🔒 Own orders only. Each includes `tab`, `actions`, `shipment`, `tracking_events`, `payment_deadline`, `payment_accounts`, `reviewed_product_ids`, `returns` |
| POST | `/api/orders/:orderNumber/pay` | 🔒 `{ reference }` → payment `verifying` (the seller verifies it) |
| POST | `/api/orders/:orderNumber/cancel` | 🔒 `{ reason }`. Cancels directly while pending, otherwise files a cancellation request |
| POST | `/api/orders/:orderNumber/receive` | 🔒 "Order received" (shipped, out for delivery, delivered or ready for pick-up) → `completed` |
| POST | `/api/orders/:orderNumber/reviews` | 🔒 `{ product_id, rating, review, photos[≤3] }`, once per item |
| GET | `/api/notifications?limit=` | 🔒 `{ unread, notifications }` · POST `/api/notifications/:id/read` · POST `/api/notifications/read-all` |
| POST | `/api/coupons/claim` | 🔒 `{ promotion_id }` |
| GET | `/api/home` | Featured products (≤12) + claimable coupons (≤3) |

### Reviews & ratings (ported from JanShop)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/products/:id/reviews` | `{ average, count, breakdown{5..1}, reviews[], viewer{ isLoggedIn, eligibility } }`, newest first. `eligibility` = `login \| eligible \| not_received \| not_purchased \| reviewed` |
| POST | `/api/products/:id/reviews` | 🔒 `{ rating: 1–5, review }`. 201 on success · 403 not eligible · 409 already reviewed · 422 invalid |

**Rules:** a logged-in customer can review an item once it is **Delivered** (marked by the seller's tracking update or the customer's **Order received**), once per product per order. Reviews accept up to 3 photos and update the product's `rating_avg` / `rating_count`. The store **starts with no reviews**.

**Customer flow:** My Purchases → **To Review** → **Rate** each item (or use the product page's review form). The order leaves To Review once every item is rated.

### Customer account & support (🔒 = logged-in customer)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/account/overview` | 🔒 My Purchases counters (`to_pay`, `to_ship`, `to_receive`, `to_review`, `completed`, `cancelled`, `returns`), current order, support summary |
| GET/PUT | `/api/account/profile` | 🔒 Name, email, mobile |
| POST | `/api/account/password` | 🔒 `{ current_password, new_password, confirm_password }` |
| POST/DELETE | `/api/account/avatar` | 🔒 `{ image: dataURL }` (JPG/PNG/WebP, max 3 MB) |
| GET | `/api/account/coupons` | 🔒 Claimed coupons with their expiry |
| GET/POST/PUT/DELETE | `/api/addresses[/:id]`, POST `/api/addresses/:id/default` | 🔒 Address book |
| GET | `/api/faqs` | Public FAQ list (managed in the admin panel) |
| GET/POST | `/api/feedback/options`, `/api/feedback` | Store feedback (guests allowed) |
| GET/POST | `/api/chat` | Live chat. The first message gets an automatic reply; staff answer from *Admin → Live Chat* |
| GET | `/api/tickets/options` | Ticket categories and priorities |
| GET/POST | `/api/tickets`, GET `/api/tickets/:id` | 🔒 Support tickets (optional `attachment` data URL) |
| POST | `/api/tickets/:id/reply`, `/close`, `/reopen` | 🔒 |
| GET | `/api/returns/eligible` | 🔒 `{ windowDays, reasons, conditions, orders }` (delivered orders inside the return window) |
| GET/POST | `/api/returns` | 🔒 Requests with `history`, `admin_note`, `instructions`, `info_request`. POST `{ order_number, product_id, quantity, request_type: refund\|return\|replacement, reason_category, reason (≥15 chars), product_condition, photos[1–4] }` |
| POST | `/api/returns/:id/ship` | 🔒 `{ courier, tracking_number }` once the request is approved and the item must come back |
| POST | `/api/returns/:id/respond` | 🔒 `{ message, photos[] }` answers the seller's "request info" |
| GET | `/api/support/history` | 🔒 Tickets, returns and feedback in one timeline |

### Admin API (`/api/admin`, admin session required except login)
| Area | Endpoints |
|---|---|
| Auth & profile | POST `/login` `{ email, password }` · POST `/logout` · GET `/me` · PUT `/profile` · POST/DELETE `/profile/avatar` |
| Overview | GET `/dashboard` · GET `/reports?from=&to=` (revenue series, best sellers, category sales, delivery vs pick-up, low sellers) |
| Products | GET/POST `/products` · PUT/DELETE `/products/:id` · POST `/products/:id/toggle` (a new product needs an `image` data URL; `variants: [{sku, options, price, stock, image?, is_active}]`) · GET `/products/:id/stock` (levels + ledger) · POST `/products/:id/stock` `{ sku, quantity (+ receive / − remove), note }` |
| Orders | GET `/orders?section=new\|preparing\|ready\|shipping\|delivered\|cancelled&payment=&method=&flag=cancel_request&search=&page=` → `{ orders (with stock check), counts, flags }` · GET `/orders/:id` · POST `/orders/:id/:action`: `confirm`, `cancel {reason}`, `payment {decision: verify\|reject, note}`, `preparation {inventory_verified, packed, note}`, `ready`, `shipment {courier, tracking_number, details, estimated_delivery}`, `ship {shipped_at}`, `tracking {stage, location, note, at, cod_collected}`, `cod {reference}`, `cancel-request {decision: approve\|decline, note}`, `refund {action: create\|review\|approve\|reject\|process\|complete\|fail, refund_id, amount, reason, reference}` · GET `/refunds?status=open\|<status>&search=` |
| Customers | GET `/customers` · GET `/customers/:id` · POST `/customers/:id/toggle` |
| Promo codes | GET/POST `/promotions` · PUT/DELETE `/promotions/:id` |
| Reviews | GET `/reviews?rating=&replied=yes\|no&search=` · PUT `/reviews/:id` (reply) · DELETE `/reviews/:id` |
| Notifications | GET `/notifications?filter=unread\|order\|ticket\|return\|chat\|feedback` · POST `/notifications/:id/read` · POST `/notifications/read-all` · DELETE `/notifications/:id` |
| Tickets | GET `/tickets` · GET `/tickets/:id` · POST `/tickets/:id/reply` `{ message, status? }` · PUT `/tickets/:id/status` |
| Returns | GET `/returns?status=open\|<status>&search=` · POST `/returns/:id/:action`: `review`, `request_info {note}`, `approve {require_return, instructions, note}`, `reject {note}`, `receive {restock, note}`, `refund_start {amount, method}`, `refund_complete {reference}`, `complete {note}` |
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

`/` · `/products` · `/category/:cat` (`monitor`, `gpu`, `cpu`, `ram`, `keyboard`, `mouse`, `headset`; the old `/cpu.php` URLs redirect here) · `/product/:slug` (`#reviews` jumps to reviews) · `/products?brand=Redragon&sort=rating` · `/cart` · `/checkout` · `/login` · `/register` · `/orders` · `/orders/:orderNumber` · `/about` · `/faq` · `/contact` · `/privacy` · `/terms`

**My account:** `/account` (overview) · `/account/orders` (**My Purchases**, `?tab=to_pay|to_ship|to_receive|to_review|returns`) · `/orders/:orderNumber` (order detail + tracking) · `/account/addresses` · `/account/coupons` · `/account/support` (`?section=chat|feedback|history`; old `?section=returns` links open My Purchases → Returns) · `/account/profile`

**Admin sidebar** (`client/src/admin/AdminSidebar.jsx`, styles under *Admin sidebar* in `index.css`):
- On desktop it is a 72px icon rail.
- Hovering (or tabbing into it) expands it to 256px over the page.
- The pin button in its top-right corner keeps it open and pushes the page over. The pin is remembered in `localStorage`.
- Below 1024px the same component opens as a drawer from the menu button.
- Colours come from the theme tokens. The active-item accent is `--hx-sidebar-accent`, which defaults to the brand colour.

**Admin panel** (loaded on demand, separate from the store bundle): `/admin/login` · `/admin/dashboard` · `/admin/analytics` · `/admin/products` · `/admin/orders` · `/admin/customers` · `/admin/promotions` · `/admin/tickets` · `/admin/returns` · `/admin/live-chat` · `/admin/reviews` · `/admin/feedback` · `/admin/faqs` · `/admin/notifications` · `/admin/profile`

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
| Checkout fails with `Transaction numbers are only allowed on a replica set member or mongos` | Checkout saves the order, stock and coupon in one **transaction**, which needs a replica set. **Atlas clusters (including the free M0) are replica sets**, so this only happens if you point `MONGODB_URI` at a plain local `mongod`. Use Atlas, or start your local server as a single-node replica set (`mongod --replSet rs0`, then `rs.initiate()`). |
| `MONGODB_URI must be a mongodb+srv:// Atlas URI` | The app expects Atlas. `ALLOW_LOCAL_MONGO=1` skips this check, but it is meant **only for automated testing** against a local replica set. Don't set it in normal use. |
| Can't log in to `/admin` | Run `npm run seed` once to create the admin account (`admin@hexoratech.ph` / `Hexora@2026`). Re-running the seed never overwrites an admin password you changed. |
| Subtotal shows ₱0.00 in the cart | This is expected (Project A behaviour): tick items or **Select All**; only selected items are totalled and checked out. |
