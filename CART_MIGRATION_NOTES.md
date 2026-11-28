# Cart Migration Notes — Project A (Laravel) → MERN

This document explains how the shopping cart of **Project A (`luntiang-hapag-laravel`)** was analysed and how it was re-implemented in **Express + Mongoose + React**, behaviour for behaviour.

---

## 1. What Project A's cart actually is

Findings from `composer.json`, `routes/web.php`, `app/Http/Controllers/CartController.php`, `app/Helpers/CartHelper.php`, `app/Models/CartItem.php`, `AuthController.php`, `CheckoutController.php` and `resources/views/cart/index.blade.php`:

| Question | Answer |
| --- | --- |
| Cart package (e.g. `darryldecode/cart`)? | **None.** `composer.json` has no cart package; the cart is hand-written in `CartController`. |
| Session-based or DB-backed? | **Session-based, with a DB mirror for logged-in users.** The Laravel session is the source of truth. The `cart_items` table (`CartItem` model) is only a persistence copy written by `CartHelper::syncToDb()` and read on login. |
| Auth required? | **Not for the cart.** Add/view/update/remove are public (guest carts live in the session). **Checkout requires login** (`customer.auth` middleware, which checks `session()->has('user_id')`). Auth is plain **session auth**: no Sanctum, no JWT. |
| Data structure | `session('cart') = [ ['id' => int, 'qty' => int], … ]`; only ids and quantities. Name, price and image are always re-read from the `products` table. |

### Session keys used by Project A
| Key | Content |
| --- | --- |
| `cart` | `[{id, qty}]` |
| `selected_cart` | ids ticked for checkout |
| `applied_promo` | promo code chosen in the cart |
| `user_id`, `first_name`, `last_name`, `email` | logged-in customer |
| `customer_login_redirect` | where to go after login (`/cart` when "Login to Checkout" was clicked) |
| `recent_searches` | last 5 product searches |

### Endpoints (routes/web.php)
`GET /cart` · `GET /cart/clear` · `POST /cart/add` · `POST /cart-ajax` (actions `add`, `update`, `remove`, `clear`, `select_promo`, `remove_promo`) · legacy `GET|POST /cart-actions.php`, `POST /cart-actions-ajax.php` · `GET|POST /checkout` (customer.auth) · `POST /coupons/claim` (customer.auth).

### State flow in Project A
```
Product card  ──fetch POST /cart-ajax {action:'add'}──▶ session.cart (capped by stock) ──▶ syncToDb if logged in
                                                    ◀── {success, message:'Added to cart', count}
                                                        → toast + navbar badge = count of unique ids
/cart page    ──GET /cart──▶ CartController@index  → items + selected subtotal/fee/discount/total
              checkboxes → client-side recalc()    (same formula as the server)
              +/−  → POST /cart-ajax {update}       ← {qty (clamped), line_total "1,234.00"}
              Remove → {remove} (also drops the id from selected_cart)
              Apply Coupon → {select_promo}         ← {promo:{code,discount_type,discount_value,is_free_delivery}}
              Proceed to Checkout → GET /checkout?sel[]=…  → session.selected_cart = sel
/checkout     POST → order + stock decrement + coupon used → remove ONLY the selected items from cart
Login         CartHelper::mergeGuestCart: DB cart + guest cart (qty summed) → session → syncToDb
Logout        session flush (guest cart gone; the DB copy persists for the next login)
```

---

## 2. The MERN translation (decision: express-session + Mongoose mirror)

Project A is session-based, so the MERN version uses **`express-session`** with a **MongoDB Atlas session store (`connect-mongo`, collection `sessions`)**. A Mongoose **`CartItem`** model keeps the logged-in user's DB mirror, exactly like Laravel's `cart_items` table. No JWT was introduced, because Project A doesn't use tokens.

| Laravel | MERN |
| --- | --- |
| `$request->session()` (file/DB driver) | `req.session` via `express-session` + `connect-mongo` (Atlas) |
| Session cookie, `SESSION_LIFETIME=120`, http-only, `same_site=lax` | Cookie `luntiang_session`, `SESSION_LIFETIME=120`, `httpOnly`, `sameSite:'lax'`, `rolling` |
| `CartController` methods | `server/services/cartService.js` (`buildCartIndex`, `addToCart`, `cartAjax`, `clearCart`, `purchasableUnits`) |
| `CartHelper` | `cartService.mergeGuestCart` + `mongoRepo.syncToDb / loadFromDb` |
| `CartItem` (user_id, product_id, quantity) | `server/models/CartItem.js`: same fields, unique `(user_id, product_id)` |
| `Promotion`, `ClaimedCoupon`, `CustomerAddress`, `Order(+Item)`, `User` | Mongoose models with the same field names |
| `customer.auth` middleware | `server/middleware/customerAuth.js` (checks `req.session.user_id`) |
| `$request->session()->regenerate()` | `helpers/session.js → regenerateKeep()`: new session id, data preserved |
| `\DB::beginTransaction()` in checkout | `mongoose.connection.transaction()` (Atlas clusters are replica sets) |
| Blade `cart/index` + inline JS | `client/src/pages/Cart.jsx` (React state, same `recalc()` formula) |

**Session keys are identical** (`cart`, `selected_cart`, `applied_promo`, `user_id`, `first_name`, `last_name`, `email`, `customer_login_redirect`, `recent_searches`) and **the cart row shape is identical** (`{id, qty}`). To make that possible, the `Product` model keeps Project B's integer primary key as `_id` (e.g. RTX 5090 = `19`) instead of an ObjectId.

### Endpoint mapping
| Laravel | Express | Response (identical keys) |
| --- | --- | --- |
| `GET /cart` (view data) | `GET /api/cart` | `cartItems, selectedSubtotal, deliveryFee, discount, total, isFreeDeliveryZone, isLoggedIn, promo, claimedCoupons, selectedCount, allSelected` (+ `baseDeliveryFee`) |
| `POST /cart-ajax {add}` | `POST /api/cart-ajax` | `{success:true, message:'Added to cart', count}` · `{success:false, message:'Product not available' \| 'Product is out of stock'}` |
| `{update}` | same | `{success:true, qty, line_total:'131,997.00'}` (PHP `number_format` reproduced) |
| `{remove}` / `{clear}` / `{remove_promo}` | same | `{success:true}` |
| `{select_promo}` | same | `{success:true, promo:{…}}` · `{success:false, message:'Invalid, unclaimed, expired, or already used coupon'}` |
| unknown action | same | `{success:false, message:'Invalid action'}` |
| `POST /cart/add` (redirects) | `POST /api/cart/add` | JSON `{success, message, redirect:'/checkout' \| '/cart' \| null, count}`; React performs the redirect |
| `GET /cart/clear` (redirect) | `GET /api/cart/clear` | `{success:true, redirect:'/cart'}` |
| `/cart-actions.php`, `/cart-actions-ajax.php` | `/api/cart-actions.php`, `/api/cart-actions-ajax.php` | aliases |
| `GET /checkout?sel[]=` | `GET /api/checkout?sel[]=` | Express `query parser: 'extended'` parses `sel[]` like PHP |

---

## 3. Business rules ported verbatim

1. **Add**: product must exist **and** be `is_active`. `qty = max(1, qty)`; an existing row is incremented, otherwise a row is appended. **The quantity is capped at `purchasableUnits`.**
2. **`purchasableUnits`** = available stock, optionally `min()`'d with a source product (`stock_product_id`), then integer-divided by `stock_multiplier` when > 1. Project A's `plants_available` → Project B's **`stock`**.
3. **Update** clamps to `[1, max(1, purchasableUnits)]`. **Remove** also removes the id from `selected_cart`. **Clear** empties the cart and forgets `selected_cart` + `applied_promo`.
4. **Index totals use only selected items** (`selected_cart`). New items are **not** auto-selected (same as Project A); the user ticks them or uses *Select All*.
5. **Delivery fee** = `0` if the customer's *default address* contains **"Nostalji"**; otherwise **₱50** when ≥1 item is selected, else `0`. A promo with `is_free_delivery` sets it to 0. (Both values are configurable: `DELIVERY_FEE`, `FREE_DELIVERY_KEYWORD`.)
6. **Discount**: `percentage` → `subtotal × value / 100`; `fixed` → `value`. **Total** = `max(0, subtotal + delivery − discount)`.
7. **Promo validity** (`validClaimedPromo`): user is logged in, promo exists and is active, not past `expires_at`, the user has claimed it, the claim is unused and not expired. Invalid promos are silently forgotten from the session.
8. **Empty cart** on index → forget `applied_promo` and `selected_cart`.
9. **Badge count** = number of **unique** product ids (`count(array_unique(array_column($cart,'id')))`).
10. **Every mutation while logged in calls `syncToDb`**: delete the user's rows, then insert one row per product (updateOrCreate semantics, last write wins).
11. **Login** → `mergeGuestCart`: load the DB cart, add the guest rows (sum qty on duplicates), save to the session, sync back, regenerate the session id, then redirect to `customer_login_redirect` or `/products`.
12. **Logout** → session destroyed (the guest cart is cleared; the DB mirror survives for the next login).
13. **Checkout**: requires login; `sel[]` (or the stored `selected_cart`) decides which items are bought. Pickup or a "Nostalji" address = free delivery. Payment validation is the same (`cod`, `gcash`/`maya` need an 11-digit number, `bank_transfer` 6–30 digits). The order is written in a transaction, stock is decremented (multiplier + source product), the coupon is marked used (`used_count++`, `used_at`), and **only the purchased items are removed from the cart**.

All of the above are covered by `server/test/cartService.test.js` (run `npm test`), using real Project B products (e.g. RTX 5090 stock 5 → cap at 5; Ryzen 9 9950X3D × 3 → `line_total "131,997.00"`).

---

## 4. Front-end flow (React)

* **`SessionContext`** replaces what the Blade layout read from `session()` (user name, cart badge) via `GET /api/session`.
* **`AddToCartButton`** reproduces Project A's button states (`🛒 Add to Cart` → `🛒 Adding...` → `✓ Added!` for 1.2 s) and calls `POST /api/cart-ajax {action:'add'}`.
* **Add to Cart toast (from Project B)**: janshop showed a Bootstrap toast "Product successfully added to cart!" (top-right, 2500 ms, close button) after a `?success=1` redirect. It's now `ToastContext`: a React-state toast triggered by the successful API response, styled with Project A's Tailwind toast colours (`bg-mint text-brand border-mint-border`, slide-in). Errors (`Product is out of stock`) use the red variant.
* **`Cart.jsx`** mirrors `cart/index.blade.php`: Select All, per-item checkbox, ± qty, Remove, Clear Cart, Order Summary, Apply Coupon list, Login-to-Checkout for guests, and the identical `recalc()` formula. `window.confirm()` prompts became a Tailwind confirm modal.
* **Buy Now** on the product page posts `POST /api/cart/add {redirect:'checkout'}`, which sets `selected_cart=[id]`, exactly like Project A.

---

## 5. Intentional, documented differences

| Difference | Reason |
| --- | --- |
| Responses are JSON with a `redirect` hint instead of HTTP 302 redirects / flash sessions | SPA architecture; React performs the navigation and shows the flash banner. |
| `stock` replaces `plants_available` | Project B's schema (the product data source). |
| `user_id` is a Mongo ObjectId string | MongoDB users; product ids stay integers. |
| Checkout's "N cups" regex multiplier for lettuce bundles dropped | Lettuce-specific; `stock_multiplier` support is kept. |
| Admin-email login block omitted | Project A's admin portal is out of scope for this storefront. |
| Order number prefix `JS-####` (configurable `ORDER_PREFIX`) instead of `LH-####` | Store branding. |
| Laravel CSRF token not used | Same-origin JSON API with a `SameSite=Lax` session cookie; add `csurf`-style protection if you expose cross-origin form posts. |
